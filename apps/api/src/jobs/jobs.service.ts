import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import {
  donors,
  findNgosWithinRadius,
  foodListings,
  ngos,
  notifications,
  pickups,
  reservations,
  volunteers,
} from '@foodloop/database';
import { DatabaseService } from '../database/database.service';
import { EventsGateway } from '../notifications/events.gateway';

export const LISTING_LIFECYCLE_QUEUE = 'food-listings-lifecycle';
export const PICKUP_REMINDER_QUEUE = 'pickup-reminders';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private redisConnection: IORedis | null = null;
  private workerConnections: IORedis[] = [];
  private listingQueue: Queue | null = null;
  private pickupQueue: Queue | null = null;
  private listingWorker: Worker | null = null;
  private pickupWorker: Worker | null = null;
  private redisReady = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async onModuleInit() {
    const host = this.configService.get<string>('app.redisHost', 'localhost');
    const port = this.configService.get<number>('app.redisPort', 6379);

    try {
      this.redisConnection = new IORedis({
        host,
        port,
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
        lazyConnect: true,
        retryStrategy: (times) => Math.min(times * 500, 5000),
      });

      this.redisConnection.on('error', (err) => {
        if (this.redisReady) {
          this.logger.warn(`Redis connection error: ${err.message}`);
        }
        this.redisReady = false;
      });

      this.redisConnection.on('ready', () => {
        this.redisReady = true;
      });

      await Promise.race([
        this.redisConnection.connect(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Redis connect timeout')), 2500),
        ),
      ]);

      this.redisReady = true;

      const defaultJobOptions = {
        attempts: 3,
        backoff: {
          type: 'exponential' as const,
          delay: 2000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      };

      this.listingQueue = new Queue(LISTING_LIFECYCLE_QUEUE, {
        connection: this.redisConnection as any,
        defaultJobOptions,
      });

      this.pickupQueue = new Queue(PICKUP_REMINDER_QUEUE, {
        connection: this.redisConnection as any,
        defaultJobOptions,
      });

      const listingWorkerConnection = this.redisConnection.duplicate({
        maxRetriesPerRequest: null,
      });
      const pickupWorkerConnection = this.redisConnection.duplicate({
        maxRetriesPerRequest: null,
      });
      this.workerConnections = [listingWorkerConnection, pickupWorkerConnection];

      this.listingWorker = new Worker(
        LISTING_LIFECYCLE_QUEUE,
        async (job) => this.processListingJob(job),
        {
          connection: listingWorkerConnection as any,
          concurrency: 5,
        },
      );

      this.pickupWorker = new Worker(
        PICKUP_REMINDER_QUEUE,
        async (job) => this.processPickupJob(job),
        {
          connection: pickupWorkerConnection as any,
          concurrency: 5,
        },
      );

      this.listingWorker.on('failed', (job, err) => {
        this.logger.warn(`Listing job ${job?.name} (${job?.id}) failed: ${err.message}`);
      });
      this.pickupWorker.on('failed', (job, err) => {
        this.logger.warn(`Pickup job ${job?.name} (${job?.id}) failed: ${err.message}`);
      });

      this.logger.log(`BullMQ queues initialized on Redis ${host}:${port}`);
    } catch (err: any) {
      this.redisReady = false;
      this.logger.warn(
        `Redis unavailable at ${host}:${port} (${err.message}); background jobs will use direct execution fallback.`,
      );
      if (this.redisConnection) {
        try {
          this.redisConnection.disconnect();
        } catch {
          // ignore
        }
        this.redisConnection = null;
      }
    }
  }

  async onModuleDestroy() {
    await Promise.allSettled([
      this.listingWorker?.close(true),
      this.pickupWorker?.close(true),
      this.listingQueue?.close(),
      this.pickupQueue?.close(),
    ]);

    const connections = [
      ...this.workerConnections,
      ...(this.redisConnection ? [this.redisConnection] : []),
    ];
    this.workerConnections = [];
    this.redisConnection = null;

    await Promise.allSettled(
      connections.map(async (conn) => {
        try {
          await conn.quit();
        } catch {
          conn.disconnect();
        }
      }),
    );
  }

  private async enqueueUnique(
    queue: Queue | null,
    name: string,
    data: Record<string, any>,
    jobId: string,
    delayMs: number = 0,
  ) {
    if (!queue || !this.redisReady) return false;
    try {
      const existing = await queue.getJob(jobId);
      if (existing) {
        const state = await existing.getState();
        if (['waiting', 'delayed', 'active'].includes(state)) {
          return true;
        }
        await existing.remove().catch(() => undefined);
      }

      await queue.add(name, data, {
        jobId,
        delay: Math.max(0, delayMs),
      });
      return true;
    } catch (err: any) {
      this.logger.warn(`Failed to enqueue job ${jobId}: ${err.message}`);
      return false;
    }
  }

  async scheduleListingLifecycleJobs(listing: {
    id: string;
    title: string;
    expiryAt: Date | string;
    location?: { latitude: number; longitude: number } | null;
  }) {
    const expiryMs = new Date(listing.expiryAt).getTime();
    const now = Date.now();
    const msUntilExpiry = Math.max(0, expiryMs - now);
    const msUntilUrgent = Math.max(0, expiryMs - 2 * 60 * 60 * 1000 - now);
    const msUntilWarning = Math.max(0, expiryMs - 45 * 60 * 1000 - now);

    const enqueuedNotify = await this.enqueueUnique(
      this.listingQueue,
      'notify-nearby-ngos',
      { listingId: listing.id },
      `nearby-notify__${listing.id}`,
      0,
    );

    // Fallback when Redis is not reachable
    if (!enqueuedNotify) {
      await this.executeNotifyNearbyNgos(listing.id).catch((err) =>
        this.logger.warn(`Fallback nearby NGO notify failed: ${err.message}`),
      );
    }

    await this.enqueueUnique(
      this.listingQueue,
      'mark-urgent',
      { listingId: listing.id },
      `mark-urgent__${listing.id}`,
      msUntilUrgent,
    );

    if (msUntilWarning > 0) {
      await this.enqueueUnique(
        this.listingQueue,
        'expiry-warning',
        { listingId: listing.id },
        `expiry-warn__${listing.id}`,
        msUntilWarning,
      );
    }

    await this.enqueueUnique(
      this.listingQueue,
      'auto-expire',
      { listingId: listing.id },
      `auto-expire__${listing.id}`,
      msUntilExpiry,
    );
  }

  async schedulePickupReminderJob(pickupId: string, delayMs: number = 15 * 60 * 1000) {
    await this.enqueueUnique(
      this.pickupQueue,
      'pickup-reminder',
      { pickupId },
      `pickup-reminder__${pickupId}`,
      delayMs,
    );
  }

  async cancelPickupReminderJob(pickupId: string) {
    if (!this.pickupQueue || !this.redisReady) return;
    try {
      const job = await this.pickupQueue.getJob(`pickup-reminder__${pickupId}`);
      if (job) await job.remove().catch(() => undefined);
    } catch {
      // ignore cleanup failures
    }
  }

  async cancelListingLifecycleJobs(listingId: string) {
    if (!this.listingQueue || !this.redisReady) return;
    const jobIds = [
      `nearby-notify__${listingId}`,
      `mark-urgent__${listingId}`,
      `expiry-warn__${listingId}`,
      `auto-expire__${listingId}`,
    ];
    await Promise.allSettled(
      jobIds.map(async (jobId) => {
        const job = await this.listingQueue?.getJob(jobId);
        if (job) await job.remove().catch(() => undefined);
      }),
    );
  }

  async rescheduleListingLifecycleJobs(listing: {
    id: string;
    title: string;
    expiryAt: Date | string;
    location?: { latitude: number; longitude: number } | null;
  }) {
    await this.cancelListingLifecycleJobs(listing.id);
    await this.scheduleListingLifecycleJobs(listing);
  }

  private async processListingJob(job: Job) {
    const listingId = job.data?.listingId as string;
    if (!listingId) return;

    switch (job.name) {
      case 'notify-nearby-ngos':
        await this.executeNotifyNearbyNgos(listingId);
        break;
      case 'mark-urgent':
        await this.executeMarkUrgent(listingId);
        break;
      case 'expiry-warning':
        await this.executeExpiryWarning(listingId);
        break;
      case 'auto-expire':
        await this.executeAutoExpire(listingId);
        break;
      default:
        this.logger.warn(`Unknown listing lifecycle job: ${job.name}`);
    }
  }

  private async processPickupJob(job: Job) {
    if (job.name !== 'pickup-reminder') return;
    const pickupId = job.data?.pickupId as string;
    if (!pickupId) return;

    const db = this.databaseService.client;
    const [row] = await db
      .select({
        pickup: pickups,
        listingTitle: foodListings.title,
        pickupAddress: foodListings.pickupAddress,
        volunteerUserId: volunteers.userId,
      })
      .from(pickups)
      .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .where(and(eq(pickups.id, pickupId), isNull(pickups.pickupVerifiedAt)))
      .limit(1);

    if (!row || !row.volunteerUserId || row.pickup.pickupStatus === 'COMPLETED') {
      return;
    }

    const [created] = await db
      .insert(notifications)
      .values({
        userId: row.volunteerUserId,
        title: 'Pickup Reminder',
        message: `Reminder: collect "${row.listingTitle}" from ${row.pickupAddress}.`,
        notificationType: 'PICKUP_DISPATCHED',
        actionUrl: `/track/${pickupId}`,
        metadata: { pickupId },
      })
      .returning();

    this.eventsGateway.emitUserNotification(row.volunteerUserId, created);
  }

  async executeNotifyNearbyNgos(listingId: string) {
    const db = this.databaseService.client;
    const [listing] = await db
      .select({
        id: foodListings.id,
        title: foodListings.title,
        quantity: foodListings.remainingQuantity,
        quantityUnit: foodListings.quantityUnit,
        location: foodListings.location,
        status: foodListings.status,
        donorName: donors.businessName,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(foodListings.id, listingId))
      .limit(1);

    if (!listing || listing.status !== 'AVAILABLE' || !listing.location) {
      return;
    }

    const nearbyRes = await findNgosWithinRadius(listing.location, 15000, db);
    const nearbyRows = (nearbyRes.rows ?? []) as Array<{ id: string; distance_meters: string }>;
    if (nearbyRows.length === 0) return;

    const ngoIds = nearbyRows.map((n) => n.id);
    const ngoUsers = await db
      .select({ id: ngos.id, userId: ngos.userId })
      .from(ngos)
      .where(inArray(ngos.id, ngoIds));

    if (ngoUsers.length === 0) return;

    const distByNgo = new Map(nearbyRows.map((n) => [n.id, parseFloat(n.distance_meters)]));
    const inserted = await db
      .insert(notifications)
      .values(
        ngoUsers.map((ngo) => {
          const km = Math.round(((distByNgo.get(ngo.id) ?? 0) / 1000) * 10) / 10;
          return {
            userId: ngo.userId,
            title: 'Nearby Surplus Food Available',
            message: `${listing.donorName} published ${listing.quantity} ${listing.quantityUnit.toLowerCase()} of "${listing.title}" (${km} km away).`,
            notificationType: 'LISTING_AVAILABLE',
            actionUrl: `/ngo/discover/${listing.id}`,
            metadata: { listingId: listing.id, distanceKm: km },
          };
        }),
      )
      .returning();

    for (const notif of inserted) {
      this.eventsGateway.emitUserNotification(notif.userId, notif);
    }
  }

  private async executeMarkUrgent(listingId: string) {
    const db = this.databaseService.client;
    const [updated] = await db
      .update(foodListings)
      .set({ isUrgent: true, updatedAt: new Date() })
      .where(and(eq(foodListings.id, listingId), eq(foodListings.status, 'AVAILABLE')))
      .returning();

    if (updated) {
      this.eventsGateway.emitListingUpdated({
        id: updated.id,
        isUrgent: true,
        status: updated.status,
      });
    }
  }

  private async executeExpiryWarning(listingId: string) {
    const db = this.databaseService.client;
    const [row] = await db
      .select({
        listing: foodListings,
        donorUserId: donors.userId,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(foodListings.id, listingId))
      .limit(1);

    if (!row || row.listing.status !== 'AVAILABLE' || row.listing.remainingQuantity <= 0) {
      return;
    }

    const [notif] = await db
      .insert(notifications)
      .values({
        userId: row.donorUserId,
        title: 'Urgent: Surplus Expiring Soon',
        message: `"${row.listing.title}" (${row.listing.remainingQuantity} ${row.listing.quantityUnit.toLowerCase()} left) expires in ~45 minutes.`,
        notificationType: 'URGENT_EXPIRY_ALERT',
        actionUrl: '/donor/listings',
        metadata: { listingId },
      })
      .returning();

    this.eventsGateway.emitUserNotification(row.donorUserId, notif);
  }

  private async executeAutoExpire(listingId: string) {
    const db = this.databaseService.client;
    const now = new Date();

    const [updated] = await db
      .update(foodListings)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(
        and(
          eq(foodListings.id, listingId),
          inArray(foodListings.status, ['AVAILABLE', 'RESERVED']),
        ),
      )
      .returning();

    if (updated) {
      this.eventsGateway.emitListingExpired({
        id: updated.id,
        status: 'EXPIRED',
        expiredAt: now.toISOString(),
      });
    }
  }
}
