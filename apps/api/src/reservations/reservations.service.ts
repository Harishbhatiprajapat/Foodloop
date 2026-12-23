import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes, randomInt } from 'crypto';
import { desc, eq, sql } from 'drizzle-orm';
import {
  auditLogs,
  calculateDistance,
  donors,
  findAvailableVolunteersNearLocation,
  foodListings,
  ngos,
  notifications,
  parseGeoPoint,
  pickupEvents,
  pickups,
  reservations,
} from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { JobsService } from '../jobs/jobs.service';
import { EventsGateway } from '../notifications/events.gateway';
import { CreateReservationDto } from './dto/create-reservation.dto';

@Injectable()
export class ReservationsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
    private readonly jobsService: JobsService,
  ) {}

  private hashOtp(otp: string): string {
    const salt = randomBytes(8).toString('hex');
    const digest = createHash('sha256').update(`${salt}:${otp}`).digest('hex');
    return `sha256:${salt}:${digest}`;
  }

  async findAll(actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const baseQuery = db
      .select({
        id: reservations.id,
        listingId: reservations.listingId,
        ngoId: reservations.ngoId,
        ngoName: ngos.organizationName,
        listingTitle: foodListings.title,
        donorId: donors.id,
        donorName: donors.businessName,
        reservedQuantity: reservations.reservedQuantity,
        notes: reservations.notes,
        status: reservations.status,
        reservedAt: reservations.reservedAt,
        expiresAt: reservations.expiresAt,
        cancelledAt: reservations.cancelledAt,
        updatedAt: reservations.updatedAt,
      })
      .from(reservations)
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .innerJoin(ngos, eq(reservations.ngoId, ngos.id));

    if (actor.role === 'NGO') {
      return baseQuery.where(eq(ngos.userId, actor.id)).orderBy(desc(reservations.reservedAt));
    }
    if (actor.role === 'DONOR') {
      return baseQuery.where(eq(donors.userId, actor.id)).orderBy(desc(reservations.reservedAt));
    }

    return baseQuery.orderBy(desc(reservations.reservedAt));
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const [row] = await this.databaseService.client
      .select({
        reservation: reservations,
        ngoUserId: ngos.userId,
        ngoName: ngos.organizationName,
        donorUserId: donors.userId,
        donorName: donors.businessName,
        listingTitle: foodListings.title,
        pickupAddress: foodListings.pickupAddress,
      })
      .from(reservations)
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
      .where(eq(reservations.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Reservation with ID "${id}" not found`);
    }

    if (
      actor.role !== 'ADMIN' &&
      actor.role !== 'VOLUNTEER' &&
      row.ngoUserId !== actor.id &&
      row.donorUserId !== actor.id
    ) {
      throw new ForbiddenException('You are not authorized to view this reservation');
    }

    return {
      ...row.reservation,
      ngoName: row.ngoName,
      donorName: row.donorName,
      listingTitle: row.listingTitle,
      pickupAddress: row.pickupAddress,
    };
  }

  /**
   * Reserve full or partial quantity inside a PostgreSQL transaction using
   * row-level locking (`SELECT ... FOR UPDATE`) to prevent concurrent double-booking.
   */
  async create(actor: AuthenticatedUser, dto: CreateReservationDto) {
    const db = this.databaseService.client;

    const [ngo] = await (actor.role === 'ADMIN' && dto.ngoId
      ? db.select().from(ngos).where(eq(ngos.id, dto.ngoId)).limit(1)
      : db.select().from(ngos).where(eq(ngos.userId, actor.id)).limit(1));

    if (!ngo) {
      throw new BadRequestException('NGO organization profile must exist before making reservations');
    }

    if (actor.role !== 'ADMIN' && ngo.verificationStatus !== 'VERIFIED') {
      throw new ForbiddenException(
        'NGO organization must be verified by an administrator before claiming food listings',
      );
    }

    const pickupOtp = String(randomInt(100000, 999999));
    const deliveryOtp = String(randomInt(100000, 999999));
    const shouldAutoAssign = dto.autoAssignVolunteer !== false;

    const result = await db.transaction(async (tx) => {
      // Acquire exclusive row lock on the food listing until transaction completes
      const lockedRes = await tx.execute(sql`
        SELECT 
          fl.id,
          fl.donor_id,
          fl.title,
          fl.quantity,
          fl.remaining_quantity,
          fl.storage_requirement,
          fl.storage_instructions,
          fl.pickup_address,
          ST_AsText(fl.location) as location_wkt,
          fl.expiry_at,
          fl.status,
          d.user_id as donor_user_id,
          d.business_name as donor_name,
          ST_AsText(d.location) as donor_location_wkt
        FROM food_listings fl
        INNER JOIN donors d ON fl.donor_id = d.id
        WHERE fl.id = ${dto.listingId}
        FOR UPDATE OF fl;
      `);

      const lockedRow = lockedRes.rows?.[0] as any;
      if (!lockedRow) {
        throw new NotFoundException(`Food listing with ID "${dto.listingId}" not found`);
      }

      if (!['AVAILABLE', 'RESERVED'].includes(lockedRow.status)) {
        throw new ConflictException(
          `Food listing is not available for reservation (status=${lockedRow.status})`,
        );
      }

      const expiryAt = new Date(lockedRow.expiry_at);
      if (expiryAt <= new Date()) {
        throw new ConflictException('Food listing has already expired');
      }

      const remaining = parseFloat(lockedRow.remaining_quantity);
      if (remaining < dto.requestedPortions) {
        throw new ConflictException(
          `Insufficient remaining quantity: requested ${dto.requestedPortions}, available ${remaining}`,
        );
      }

      const newRemaining = Math.round((remaining - dto.requestedPortions) * 1000) / 1000;
      const newStatus = newRemaining <= 0 ? 'RESERVED' : 'AVAILABLE';

      await tx
        .update(foodListings)
        .set({
          remainingQuantity: newRemaining,
          status: newStatus,
          updatedAt: new Date(),
        })
        .where(eq(foodListings.id, dto.listingId));

      const [createdReservation] = await tx
        .insert(reservations)
        .values({
          listingId: dto.listingId,
          ngoId: ngo.id,
          reservedQuantity: dto.requestedPortions,
          notes: dto.notes?.trim(),
          status: 'CONFIRMED',
          expiresAt: expiryAt,
        })
        .returning();

      let assignedVolunteer: {
        id: string;
        userId: string;
        name: string;
        vehicleType: string;
        distanceMeters: number;
      } | null = null;
      let createdPickup: typeof pickups.$inferSelect | null = null;

      if (shouldAutoAssign) {
        const listingPoint = lockedRow.location_wkt
          ? parseGeoPoint(lockedRow.location_wkt)
          : lockedRow.donor_location_wkt
            ? parseGeoPoint(lockedRow.donor_location_wkt)
            : null;

        const requiresThermal = ['HOT_HOLDING', 'REFRIGERATED', 'FROZEN'].includes(
          lockedRow.storage_requirement,
        );

        let distanceKm = 0;
        if (listingPoint && ngo.location) {
          const meters = await calculateDistance(listingPoint, ngo.location, tx as any);
          distanceKm = Math.round((meters / 1000) * 100) / 100;
        }
        const durationMin = Math.max(10, Math.round(distanceKm * 4 + 8));
        const etaAt = new Date(Date.now() + durationMin * 60 * 1000);

        if (listingPoint && (listingPoint.latitude !== 0 || listingPoint.longitude !== 0)) {
          const volRes = await findAvailableVolunteersNearLocation(
            listingPoint,
            25000,
            requiresThermal,
            tx as any,
          );
          const candidate = (volRes.rows?.[0] as any) || null;
          if (candidate) {
            assignedVolunteer = {
              id: candidate.id,
              userId: candidate.user_id,
              name: candidate.name,
              vehicleType: candidate.vehicle_type,
              distanceMeters: parseFloat(candidate.distance_meters ?? 0),
            };
          }
        }

        const now = new Date();
        const [insertedPickup] = await tx
          .insert(pickups)
          .values({
            reservationId: createdReservation.id,
            volunteerId: assignedVolunteer?.id ?? null,
            pickupOtpHash: this.hashOtp(pickupOtp),
            deliveryOtpHash: this.hashOtp(deliveryOtp),
            pickupStatus: assignedVolunteer ? 'EN_ROUTE' : 'SCHEDULED',
            estimatedDistanceKm: distanceKm,
            estimatedDurationMin: durationMin,
            etaAt,
            assignedAt: assignedVolunteer ? now : null,
          })
          .returning();
        createdPickup = insertedPickup;

        if (assignedVolunteer) {
          await tx
            .update(reservations)
            .set({ status: 'ASSIGNED_TO_VOLUNTEER', updatedAt: now })
            .where(eq(reservations.id, createdReservation.id));
          createdReservation.status = 'ASSIGNED_TO_VOLUNTEER';

          if (newRemaining <= 0) {
            await tx
              .update(foodListings)
              .set({ status: 'PICKUP_ASSIGNED', updatedAt: now })
              .where(eq(foodListings.id, dto.listingId));
          }
        }

        await tx.insert(pickupEvents).values({
          pickupId: insertedPickup.id,
          eventType: assignedVolunteer ? 'VOLUNTEER_ASSIGNED' : 'SCHEDULED',
          notes: assignedVolunteer
            ? `Auto-assigned courier ${assignedVolunteer.name} (${assignedVolunteer.vehicleType}, ${Math.round((assignedVolunteer.distanceMeters / 1000) * 10) / 10} km away)`
            : 'Pickup scheduled awaiting volunteer dispatch',
        });
      }

      const notificationsToInsert: Array<typeof notifications.$inferInsert> = [
        {
          userId: lockedRow.donor_user_id,
          title: assignedVolunteer
            ? 'Food Reserved & Volunteer Assigned'
            : 'Surplus Batch Claimed',
          message: assignedVolunteer
            ? `${ngo.organizationName} reserved ${dto.requestedPortions} portions of "${lockedRow.title}". Courier ${assignedVolunteer.name} is assigned. Donor Pickup OTP: ${pickupOtp}`
            : `${ngo.organizationName} reserved ${dto.requestedPortions} portions of "${lockedRow.title}".`,
          notificationType: 'RESERVATION_CONFIRMED',
          actionUrl: createdPickup ? `/track/${createdPickup.id}` : '/donor/listings',
          metadata: {
            listingId: dto.listingId,
            reservationId: createdReservation.id,
            pickupId: createdPickup?.id ?? null,
            pickupOtp: createdPickup ? pickupOtp : null,
          },
        },
        {
          userId: ngo.userId,
          title: assignedVolunteer
            ? 'Reservation Confirmed & Courier Assigned'
            : 'Reservation Confirmed',
          message: assignedVolunteer
            ? `Your claim for ${dto.requestedPortions} portions of "${lockedRow.title}" is assigned to ${assignedVolunteer.name}. Delivery OTP: ${deliveryOtp}`
            : `Your claim for ${dto.requestedPortions} portions of "${lockedRow.title}" is confirmed.`,
          notificationType: 'RESERVATION_CONFIRMED',
          actionUrl: createdPickup ? `/track/${createdPickup.id}` : '/ngo/reservations',
          metadata: {
            listingId: dto.listingId,
            reservationId: createdReservation.id,
            pickupId: createdPickup?.id ?? null,
            deliveryOtp: createdPickup ? deliveryOtp : null,
          },
        },
      ];

      if (assignedVolunteer && createdPickup) {
        notificationsToInsert.push({
          userId: assignedVolunteer.userId,
          title: 'New Pickup Assignment',
          message: `Collect "${lockedRow.title}" (${dto.requestedPortions} portions, ${lockedRow.storage_requirement}) from ${lockedRow.donor_name} (${lockedRow.pickup_address}) and deliver to ${ngo.organizationName} (${ngo.address}). ${lockedRow.storage_instructions || ''}`.trim(),
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${createdPickup.id}`,
          metadata: {
            pickupId: createdPickup.id,
            reservationId: createdReservation.id,
            donorAddress: lockedRow.pickup_address,
            ngoAddress: ngo.address,
            storageRequirement: lockedRow.storage_requirement,
          },
        });
      }

      const insertedNotifs = await tx
        .insert(notifications)
        .values(notificationsToInsert)
        .returning();

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'RESERVATION_CREATED',
        entityType: 'reservations',
        entityId: createdReservation.id,
        metadata: {
          listingId: dto.listingId,
          ngoId: ngo.id,
          reservedQuantity: dto.requestedPortions,
          remainingAfter: newRemaining,
          autoAssignedVolunteerId: assignedVolunteer?.id ?? null,
          pickupId: createdPickup?.id ?? null,
        },
      });

      const sanitizedPickup = createdPickup
        ? (() => {
            const { pickupOtpHash: _p, deliveryOtpHash: _d, ...safe } = createdPickup;
            return safe;
          })()
        : null;

      return {
        reservation: createdReservation,
        pickup: sanitizedPickup,
        assignedVolunteer,
        donorUserId: lockedRow.donor_user_id as string,
        ngoUserId: ngo.userId,
        insertedNotifs,
        remainingAfter: newRemaining,
        listingStatus: assignedVolunteer && newRemaining <= 0 ? 'PICKUP_ASSIGNED' : newStatus,
      };
    });

    for (const notif of result.insertedNotifs) {
      this.eventsGateway.emitUserNotification(notif.userId, notif);
    }

    this.eventsGateway.emitListingReserved({
      listingId: dto.listingId,
      reservationId: result.reservation.id,
      reservedQuantity: dto.requestedPortions,
      remainingQuantity: result.remainingAfter,
      status: result.listingStatus,
    });
    this.eventsGateway.emitListingUpdated({
      id: dto.listingId,
      remainingQuantity: result.remainingAfter,
      status: result.listingStatus,
    });
    this.eventsGateway.emitReservationUpdated(result.reservation);

    if (result.pickup) {
      const targetUsers = [
        result.donorUserId,
        result.ngoUserId,
        result.assignedVolunteer?.userId ?? '',
      ].filter(Boolean);
      this.eventsGateway.emitPickupAssigned(
        result.pickup.id,
        {
          pickup: result.pickup,
          volunteer: result.assignedVolunteer,
        },
        targetUsers,
      );
      if (result.assignedVolunteer) {
        await this.jobsService.schedulePickupReminderJob(result.pickup.id);
      }
    }

    return {
      ...result.reservation,
      ...(result.pickup ? { pickup: result.pickup } : {}),
    };
  }

  async cancel(id: string, actor: AuthenticatedUser, reason?: string) {
    const db = this.databaseService.client;

    const cancelled = await db.transaction(async (tx) => {
      const lockedRes = await tx.execute(sql`
        SELECT 
          r.id,
          r.listing_id,
          r.ngo_id,
          r.reserved_quantity,
          r.status,
          r.notes,
          n.user_id as ngo_user_id,
          d.user_id as donor_user_id,
          fl.quantity as listing_total_quantity,
          fl.remaining_quantity as listing_remaining_quantity,
          fl.expiry_at as listing_expiry_at,
          fl.status as listing_status
        FROM reservations r
        INNER JOIN ngos n ON r.ngo_id = n.id
        INNER JOIN food_listings fl ON r.listing_id = fl.id
        INNER JOIN donors d ON fl.donor_id = d.id
        WHERE r.id = ${id}
        FOR UPDATE OF r, fl;
      `);

      const row = lockedRes.rows?.[0] as any;
      if (!row) {
        throw new NotFoundException(`Reservation with ID "${id}" not found`);
      }

      if (
        actor.role !== 'ADMIN' &&
        row.ngo_user_id !== actor.id &&
        row.donor_user_id !== actor.id
      ) {
        throw new ForbiddenException('You are not authorized to cancel this reservation');
      }

      if (['PICKED_UP', 'COMPLETED', 'CANCELLED'].includes(row.status)) {
        throw new ConflictException(`Reservation cannot be cancelled from status "${row.status}"`);
      }

      const [existingPickup] = await tx
        .select({
          id: pickups.id,
          pickupVerifiedAt: pickups.pickupVerifiedAt,
          volunteerId: pickups.volunteerId,
        })
        .from(pickups)
        .where(eq(pickups.reservationId, id))
        .limit(1);

      if (existingPickup?.pickupVerifiedAt) {
        throw new ConflictException('Cannot cancel a reservation after courier pickup has been verified');
      }

      let assignedVolunteerUserId: string | null = null;
      if (existingPickup?.volunteerId) {
        const volUserRes = await tx.execute(sql`
          SELECT user_id FROM volunteers WHERE id = ${existingPickup.volunteerId} LIMIT 1;
        `);
        assignedVolunteerUserId = (volUserRes.rows?.[0] as any)?.user_id ?? null;
      }

      if (existingPickup) {
        await tx.delete(pickups).where(eq(pickups.id, existingPickup.id));
      }

      let cancelNotification: typeof notifications.$inferSelect | null = null;
      if (assignedVolunteerUserId) {
        const [n] = await tx
          .insert(notifications)
          .values({
            userId: assignedVolunteerUserId,
            title: 'Pickup Assignment Cancelled',
            message: `Reservation ${id.slice(0, 8)} was cancelled${reason ? `: ${reason}` : '.'}`,
            notificationType: 'VERIFICATION_UPDATE',
            actionUrl: '/volunteer/tasks',
          })
          .returning();
        cancelNotification = n;
      }

      const now = new Date();
      const [updatedReservation] = await tx
        .update(reservations)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          updatedAt: now,
          ...(reason ? { notes: `${row.notes ? `${row.notes} | ` : ''}Cancelled: ${reason}` } : {}),
        })
        .where(eq(reservations.id, id))
        .returning();

      const restoredRemaining = Math.min(
        parseFloat(row.listing_total_quantity),
        parseFloat(row.listing_remaining_quantity) + parseFloat(row.reserved_quantity),
      );
      const isExpired = new Date(row.listing_expiry_at) <= now;
      const restoredListingStatus = isExpired
        ? 'EXPIRED'
        : row.listing_status === 'CANCELLED'
          ? 'CANCELLED'
          : 'AVAILABLE';

      await tx
        .update(foodListings)
        .set({
          remainingQuantity: restoredRemaining,
          status: restoredListingStatus,
          updatedAt: now,
        })
        .where(eq(foodListings.id, row.listing_id));

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'RESERVATION_CANCELLED',
        entityType: 'reservations',
        entityId: id,
        metadata: {
          listingId: row.listing_id,
          restoredQuantity: parseFloat(row.reserved_quantity),
          reason: reason ?? null,
        },
      });

      return {
        reservation: updatedReservation,
        listingId: row.listing_id as string,
        restoredRemaining,
        restoredListingStatus,
        cancelNotification,
        cancelledPickupId: existingPickup?.id ?? null,
      };
    });

    if (cancelled.cancelNotification) {
      this.eventsGateway.emitUserNotification(
        cancelled.cancelNotification.userId,
        cancelled.cancelNotification,
      );
    }
    if (cancelled.cancelledPickupId) {
      await this.jobsService.cancelPickupReminderJob(cancelled.cancelledPickupId);
    }
    this.eventsGateway.emitListingUpdated({
      id: cancelled.listingId,
      remainingQuantity: cancelled.restoredRemaining,
      status: cancelled.restoredListingStatus,
    });
    this.eventsGateway.emitReservationUpdated(cancelled.reservation);

    return cancelled.reservation;
  }
}
