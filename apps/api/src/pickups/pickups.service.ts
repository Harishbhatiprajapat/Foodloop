import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomInt, randomBytes, timingSafeEqual } from 'crypto';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import {
  auditLogs,
  calculateDistance,
  donors,
  foodListings,
  impactRecords,
  ngos,
  notifications,
  pickupEvents,
  pickups,
  reservations,
  users,
  volunteers,
} from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { JobsService } from '../jobs/jobs.service';
import { EventsGateway } from '../notifications/events.gateway';
import {
  AssignVolunteerDto,
  CreatePickupDto,
  RecordPickupEventDto,
  RecordTemperatureDto,
  UpdatePickupStatusDto,
  VerifyPickupDto,
} from './dto/verify-pickup.dto';

export type PickupWorkflowStage =
  | 'RESERVATION_CONFIRMED'
  | 'VOLUNTEER_ASSIGNED'
  | 'REACHED_DONOR'
  | 'PICKUP_VERIFIED'
  | 'IN_TRANSIT'
  | 'REACHED_NGO'
  | 'DELIVERY_VERIFIED'
  | 'ORDER_COMPLETED';

@Injectable()
export class PickupsService {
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

  private verifyOtpHash(plainOtp: string, storedHash: string | null): boolean {
    if (!storedHash) return false;
    if (storedHash.startsWith('sha256:')) {
      const parts = storedHash.split(':');
      if (parts.length !== 3) return false;
      const [, salt, expectedHex] = parts;
      const actualHex = createHash('sha256').update(`${salt}:${plainOtp}`).digest('hex');
      const a = Buffer.from(actualHex, 'hex');
      const b = Buffer.from(expectedHex, 'hex');
      return a.length === b.length && timingSafeEqual(a, b);
    }
    const direct = createHash('sha256').update(plainOtp).digest('hex');
    const a = Buffer.from(direct, 'hex');
    const b = Buffer.from(storedHash, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private sanitizePickupRow(row: typeof pickups.$inferSelect) {
    const { pickupOtpHash: _p, deliveryOtpHash: _d, ...safe } = row;
    return safe;
  }

  private getThermalRuleLabel(storageRequirement: string): string {
    switch (storageRequirement) {
      case 'HOT_HOLDING':
        return '>= 57°C';
      case 'REFRIGERATED':
        return '0°C to 5°C';
      case 'FROZEN':
        return '<= -15°C';
      case 'ROOM_TEMPERATURE':
      default:
        return '5°C to 35°C';
    }
  }

  private computeWorkflowStage(
    pickup: typeof pickups.$inferSelect,
    events: Array<{ eventType: string }>,
  ): PickupWorkflowStage {
    if (pickup.pickupStatus === 'COMPLETED' && pickup.deliveryVerifiedAt) {
      return 'ORDER_COMPLETED';
    }
    if (pickup.deliveryVerifiedAt) {
      return 'DELIVERY_VERIFIED';
    }
    const types = new Set(events.map((e) => e.eventType));
    if (types.has('REACHED_NGO') || (pickup.pickupVerifiedAt && pickup.pickupStatus === 'IN_INSPECTION')) {
      return 'REACHED_NGO';
    }
    if (pickup.pickupVerifiedAt && (types.has('IN_TRANSIT') || types.has('TRANSIT_GPS') || pickup.pickupStatus === 'EN_ROUTE')) {
      return 'IN_TRANSIT';
    }
    if (pickup.pickupVerifiedAt) {
      return 'PICKUP_VERIFIED';
    }
    if (types.has('REACHED_DONOR') || pickup.pickupStatus === 'IN_INSPECTION') {
      return 'REACHED_DONOR';
    }
    if (pickup.volunteerId) {
      return 'VOLUNTEER_ASSIGNED';
    }
    return 'RESERVATION_CONFIRMED';
  }

  async findAll(actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const rows = await db
      .select({
        id: pickups.id,
        reservationId: pickups.reservationId,
        volunteerId: pickups.volunteerId,
        pickupVerifiedAt: pickups.pickupVerifiedAt,
        deliveryVerifiedAt: pickups.deliveryVerifiedAt,
        pickupStatus: pickups.pickupStatus,
        estimatedDistanceKm: pickups.estimatedDistanceKm,
        estimatedDurationMin: pickups.estimatedDurationMin,
        etaAt: pickups.etaAt,
        currentLat: pickups.currentLat,
        currentLng: pickups.currentLng,
        rejectionReason: pickups.rejectionReason,
        assignedAt: pickups.assignedAt,
        completedAt: pickups.completedAt,
        updatedAt: pickups.updatedAt,
        listingId: foodListings.id,
        listingTitle: foodListings.title,
        donorName: donors.businessName,
        donorUserId: donors.userId,
        ngoName: ngos.organizationName,
        ngoUserId: ngos.userId,
        volunteerUserId: volunteers.userId,
      })
      .from(pickups)
      .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .orderBy(desc(pickups.updatedAt));

    if (actor.role === 'DONOR') {
      return rows.filter((r) => r.donorUserId === actor.id);
    }
    if (actor.role === 'NGO') {
      return rows.filter((r) => r.ngoUserId === actor.id);
    }
    if (actor.role === 'VOLUNTEER') {
      return rows.filter((r) => r.volunteerUserId === actor.id || r.volunteerId === null);
    }
    return rows;
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [row] = await db
      .select({
        pickup: pickups,
        listingId: foodListings.id,
        listingTitle: foodListings.title,
        listingLocation: foodListings.location,
        storageRequirement: foodListings.storageRequirement,
        initialTemperatureCelsius: foodListings.initialTemperatureCelsius,
        storageInstructions: foodListings.storageInstructions,
        reservedQuantity: reservations.reservedQuantity,
        quantityUnit: foodListings.quantityUnit,
        donorAddress: foodListings.pickupAddress,
        donorLocation: donors.location,
        donorName: donors.businessName,
        donorUserId: donors.userId,
        ngoAddress: ngos.address,
        ngoLocation: ngos.location,
        ngoName: ngos.organizationName,
        ngoUserId: ngos.userId,
        volunteerUserId: volunteers.userId,
        volunteerVehicleType: volunteers.vehicleType,
        volunteerThermalCapable: volunteers.thermalTransportCapable,
        volunteerLocation: volunteers.currentLocation,
        volunteerLastLocationUpdatedAt: volunteers.lastLocationUpdatedAt,
        volunteerName: users.name,
        volunteerPhone: users.phone,
      })
      .from(pickups)
      .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .leftJoin(users, eq(volunteers.userId, users.id))
      .where(eq(pickups.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Pickup record with ID "${id}" not found`);
    }

    if (
      actor.role !== 'ADMIN' &&
      row.donorUserId !== actor.id &&
      row.ngoUserId !== actor.id &&
      row.volunteerUserId !== actor.id &&
      !(actor.role === 'VOLUNTEER' && row.pickup.volunteerId === null)
    ) {
      throw new ForbiddenException('You are not authorized to access this pickup');
    }

    const events = await db
      .select()
      .from(pickupEvents)
      .where(eq(pickupEvents.pickupId, id))
      .orderBy(desc(pickupEvents.createdAt));

    return {
      ...this.sanitizePickupRow(row.pickup),
      workflowStage: this.computeWorkflowStage(row.pickup, events),
      listingId: row.listingId,
      listingTitle: row.listingTitle,
      listingLocation: row.listingLocation,
      storageRequirement: row.storageRequirement,
      initialTemperatureCelsius: row.initialTemperatureCelsius,
      storageInstructions: row.storageInstructions,
      reservedQuantity: row.reservedQuantity,
      quantityUnit: row.quantityUnit,
      donorName: row.donorName,
      donorAddress: row.donorAddress,
      donorLocation: row.donorLocation || row.listingLocation,
      ngoName: row.ngoName,
      ngoAddress: row.ngoAddress,
      ngoLocation: row.ngoLocation,
      volunteerName: row.volunteerName,
      volunteerPhone: row.volunteerPhone,
      volunteerVehicleType: row.volunteerVehicleType,
      volunteerThermalCapable: row.volunteerThermalCapable,
      volunteerLocation: row.volunteerLocation,
      volunteerLastLocationUpdatedAt: row.volunteerLastLocationUpdatedAt,
      events,
    };
  }

  async create(actor: AuthenticatedUser, dto: CreatePickupDto) {
    const db = this.databaseService.client;

    const pickupOtp = String(randomInt(100000, 999999));
    const deliveryOtp = String(randomInt(100000, 999999));

    const created = await db.transaction(async (tx) => {
      const [resRow] = await tx
        .select({
          reservation: reservations,
          listing: foodListings,
          donor: donors,
          ngo: ngos,
        })
        .from(reservations)
        .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
        .where(eq(reservations.id, dto.reservationId))
        .limit(1);

      if (!resRow) {
        throw new NotFoundException(`Reservation "${dto.reservationId}" not found`);
      }

      if (
        actor.role !== 'ADMIN' &&
        actor.role !== 'VOLUNTEER' &&
        resRow.ngo.userId !== actor.id &&
        resRow.donor.userId !== actor.id
      ) {
        throw new ForbiddenException('Not authorized to create pickup for this reservation');
      }

      if (resRow.reservation.status === 'CANCELLED' || resRow.reservation.status === 'COMPLETED') {
        throw new ConflictException(
          `Cannot schedule pickup for reservation in status "${resRow.reservation.status}"`,
        );
      }

      const [existingPickup] = await tx
        .select({ id: pickups.id })
        .from(pickups)
        .where(eq(pickups.reservationId, dto.reservationId))
        .limit(1);

      if (existingPickup) {
        throw new ConflictException('A pickup already exists for this reservation');
      }

      let distanceKm = 0;
      if (resRow.donor.location && resRow.ngo.location) {
        const meters = await calculateDistance(resRow.donor.location, resRow.ngo.location, tx as any);
        distanceKm = Math.round((meters / 1000) * 100) / 100;
      }

      const durationMin = Math.max(10, Math.round(distanceKm * 4 + 8));
      const etaAt = new Date(Date.now() + durationMin * 60 * 1000);

      let assignedVolunteerId: string | null = null;
      if (dto.volunteerId) {
        const [vol] = await tx
          .select()
          .from(volunteers)
          .where(eq(volunteers.id, dto.volunteerId))
          .limit(1);
        if (!vol) {
          throw new NotFoundException(`Volunteer "${dto.volunteerId}" not found`);
        }
        assignedVolunteerId = vol.id;
      }

      const [inserted] = await tx
        .insert(pickups)
        .values({
          reservationId: dto.reservationId,
          volunteerId: assignedVolunteerId,
          pickupOtpHash: this.hashOtp(pickupOtp),
          deliveryOtpHash: this.hashOtp(deliveryOtp),
          pickupStatus: assignedVolunteerId ? 'EN_ROUTE' : 'SCHEDULED',
          estimatedDistanceKm: distanceKm,
          estimatedDurationMin: durationMin,
          etaAt,
          assignedAt: assignedVolunteerId ? new Date() : null,
        })
        .returning();

      if (assignedVolunteerId) {
        await tx
          .update(reservations)
          .set({ status: 'ASSIGNED_TO_VOLUNTEER', updatedAt: new Date() })
          .where(eq(reservations.id, dto.reservationId));
      }

      await tx.insert(pickupEvents).values({
        pickupId: inserted.id,
        eventType: assignedVolunteerId ? 'DISPATCHED' : 'SCHEDULED',
        notes: assignedVolunteerId
          ? `Pickup scheduled and assigned to volunteer (${distanceKm} km)`
          : `Pickup scheduled awaiting volunteer dispatch (${distanceKm} km)`,
      });

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'PICKUP_CREATED',
        entityType: 'pickups',
        entityId: inserted.id,
        metadata: { reservationId: dto.reservationId, estimatedDistanceKm: distanceKm },
      });

      return {
        pickup: inserted,
        donorUserId: resRow.donor.userId,
        ngoUserId: resRow.ngo.userId,
      };
    });

    const responsePayload = {
      ...this.sanitizePickupRow(created.pickup),
      // Expose OTPs only to authorized party on creation (donor handoff vs NGO drop-off)
      ...(actor.id === created.donorUserId || actor.role === 'ADMIN' ? { pickupOtp } : {}),
      ...(actor.id === created.ngoUserId || actor.role === 'ADMIN' ? { deliveryOtp } : {}),
    };

    this.eventsGateway.emitPickupStatusChanged(created.pickup.id, {
      pickupId: created.pickup.id,
      status: created.pickup.pickupStatus,
    });

    return responsePayload;
  }

  async assignVolunteer(id: string, dto: AssignVolunteerDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const updated = await db.transaction(async (tx) => {
      const [pickupRow] = await tx
        .select({
          pickup: pickups,
          reservation: reservations,
          listing: foodListings,
          donorUserId: donors.userId,
          ngoUserId: ngos.userId,
        })
        .from(pickups)
        .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
        .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
        .where(eq(pickups.id, id))
        .limit(1);

      if (!pickupRow) {
        throw new NotFoundException(`Pickup "${id}" not found`);
      }

      if (pickupRow.pickup.pickupStatus === 'COMPLETED') {
        throw new ConflictException('Completed pickup cannot be reassigned');
      }

      let targetVolunteer;
      if (dto.volunteerId) {
        [targetVolunteer] = await tx
          .select()
          .from(volunteers)
          .where(eq(volunteers.id, dto.volunteerId))
          .limit(1);
      } else if (actor.role === 'VOLUNTEER') {
        [targetVolunteer] = await tx
          .select()
          .from(volunteers)
          .where(eq(volunteers.userId, actor.id))
          .limit(1);
      }

      if (!targetVolunteer) {
        throw new BadRequestException('Valid volunteerId or authenticated volunteer profile required');
      }

      if (actor.role === 'VOLUNTEER' && targetVolunteer.userId !== actor.id) {
        throw new ForbiddenException('Volunteers can only assign pickup tasks to themselves');
      }

      if (!targetVolunteer.isAvailable) {
        throw new ConflictException('Selected volunteer is currently unavailable');
      }

      const requiresThermal = ['HOT_HOLDING', 'REFRIGERATED', 'FROZEN'].includes(
        pickupRow.listing.storageRequirement,
      );
      if (requiresThermal && !targetVolunteer.thermalTransportCapable) {
        throw new BadRequestException(
          `Thermal transport equipment is required for ${pickupRow.listing.storageRequirement} listings`,
        );
      }

      const previousVolunteerId = pickupRow.pickup.volunteerId;
      let previousVolunteerUserId: string | null = null;
      if (previousVolunteerId && previousVolunteerId !== targetVolunteer.id) {
        const [prevVol] = await tx
          .select({ userId: volunteers.userId })
          .from(volunteers)
          .where(eq(volunteers.id, previousVolunteerId))
          .limit(1);
        previousVolunteerUserId = prevVol?.userId ?? null;
      }

      const now = new Date();
      const [updatedPickup] = await tx
        .update(pickups)
        .set({
          volunteerId: targetVolunteer.id,
          pickupStatus: 'EN_ROUTE',
          assignedAt: now,
          updatedAt: now,
        })
        .where(eq(pickups.id, id))
        .returning();

      await tx
        .update(reservations)
        .set({ status: 'ASSIGNED_TO_VOLUNTEER', updatedAt: now })
        .where(eq(reservations.id, pickupRow.reservation.id));

      if (pickupRow.listing.remainingQuantity <= 0) {
        await tx
          .update(foodListings)
          .set({ status: 'PICKUP_ASSIGNED', updatedAt: now })
          .where(eq(foodListings.id, pickupRow.listing.id));
      }

      await tx.insert(pickupEvents).values({
        pickupId: id,
        eventType: 'VOLUNTEER_ASSIGNED',
        notes: `Assigned volunteer ${targetVolunteer.id} (${targetVolunteer.vehicleType})`,
      });

      const notifsToInsert: Array<typeof notifications.$inferInsert> = [
        {
          userId: pickupRow.donorUserId,
          title: 'Volunteer En Route for Pickup',
          message: `A courier has been dispatched to collect "${pickupRow.listing.title}".`,
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${id}`,
        },
        {
          userId: pickupRow.ngoUserId,
          title: 'Courier Assigned to Your Reservation',
          message: `A courier is heading to pick up "${pickupRow.listing.title}".`,
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${id}`,
        },
        {
          userId: targetVolunteer.userId,
          title: 'New Pickup Assignment',
          message: `Collect "${pickupRow.listing.title}" (${pickupRow.listing.storageRequirement}) from ${pickupRow.listing.pickupAddress}. ${pickupRow.listing.storageInstructions || ''}`.trim(),
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${id}`,
          metadata: {
            pickupId: id,
            storageRequirement: pickupRow.listing.storageRequirement,
            pickupAddress: pickupRow.listing.pickupAddress,
          },
        },
      ];

      if (previousVolunteerUserId) {
        notifsToInsert.push({
          userId: previousVolunteerUserId,
          title: 'Pickup Assignment Cancelled',
          message: `Pickup for "${pickupRow.listing.title}" was reassigned to another courier.`,
          notificationType: 'VERIFICATION_UPDATE',
          actionUrl: '/volunteer/tasks',
          metadata: { pickupId: id },
        });
      }

      const insertedNotifs = await tx.insert(notifications).values(notifsToInsert).returning();

      return {
        updatedPickup,
        insertedNotifs,
        targetUserIds: [pickupRow.donorUserId, pickupRow.ngoUserId, targetVolunteer.userId],
      };
    });

    for (const n of updated.insertedNotifs) {
      this.eventsGateway.emitUserNotification(n.userId, n);
    }

    const sanitized = {
      ...this.sanitizePickupRow(updated.updatedPickup),
      workflowStage: 'VOLUNTEER_ASSIGNED' as PickupWorkflowStage,
    };
    this.eventsGateway.emitPickupAssigned(id, { pickup: sanitized }, updated.targetUserIds);
    this.eventsGateway.emitPickupStatusChanged(id, sanitized, updated.targetUserIds);
    await this.jobsService.schedulePickupReminderJob(id);
    return sanitized;
  }

  async verifyPickup(id: string, dto: VerifyPickupDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [preCheck] = await db
      .select({
        pickup: pickups,
        listing: foodListings,
      })
      .from(pickups)
      .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .where(eq(pickups.id, id))
      .limit(1);

    if (preCheck && !preCheck.pickup.pickupVerifiedAt) {
      const tempOk = this.evaluateThermalCompliance(
        preCheck.listing.storageRequirement,
        dto.temperatureCelsius,
      );
      if (!tempOk) {
        await db.insert(pickupEvents).values({
          pickupId: id,
          eventType: 'TEMPERATURE_VALIDATION_FAILED',
          latitude: dto.latitude,
          longitude: dto.longitude,
          temperatureCelsius: dto.temperatureCelsius,
          notes: `Rejected pickup handoff: measured ${dto.temperatureCelsius}°C violates ${preCheck.listing.storageRequirement} requirement (${this.getThermalRuleLabel(preCheck.listing.storageRequirement)})`,
        });
        throw new BadRequestException(
          `Food temperature ${dto.temperatureCelsius}°C does not meet ${preCheck.listing.storageRequirement} safety threshold (${this.getThermalRuleLabel(preCheck.listing.storageRequirement)}).`,
        );
      }
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          pickup: pickups,
          reservation: reservations,
          listing: foodListings,
          ngoName: ngos.organizationName,
          ngoAddress: ngos.address,
          volunteerUserId: volunteers.userId,
          donorUserId: donors.userId,
          ngoUserId: ngos.userId,
        })
        .from(pickups)
        .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
        .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
        .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
        .where(eq(pickups.id, id))
        .limit(1);

      if (!row) {
        throw new NotFoundException(`Pickup record with ID "${id}" not found`);
      }

      if (
        actor.role !== 'ADMIN' &&
        row.volunteerUserId !== actor.id &&
        row.donorUserId !== actor.id
      ) {
        throw new ForbiddenException('Not authorized to verify this pickup handoff');
      }

      if (row.pickup.pickupVerifiedAt) {
        throw new ConflictException('Pickup handoff has already been verified');
      }

      if (!this.verifyOtpHash(dto.otp, row.pickup.pickupOtpHash)) {
        throw new BadRequestException('Invalid 6-digit pickup OTP');
      }

      const now = new Date();
      const [updatedPickup] = await tx
        .update(pickups)
        .set({
          pickupVerifiedAt: now,
          pickupStatus: 'EN_ROUTE',
          ...(dto.latitude !== undefined ? { currentLat: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { currentLng: dto.longitude } : {}),
          updatedAt: now,
        })
        .where(eq(pickups.id, id))
        .returning();

      await tx
        .update(reservations)
        .set({ status: 'PICKED_UP', updatedAt: now })
        .where(eq(reservations.id, row.reservation.id));

      if (row.listing.remainingQuantity <= 0) {
        await tx
          .update(foodListings)
          .set({ status: 'PICKED_UP', updatedAt: now })
          .where(eq(foodListings.id, row.listing.id));
      }

      await tx.insert(pickupEvents).values({
        pickupId: id,
        eventType: 'PICKED_UP',
        latitude: dto.latitude,
        longitude: dto.longitude,
        temperatureCelsius: dto.temperatureCelsius,
        notes: dto.notes ?? `Pickup OTP verified at ${dto.temperatureCelsius}°C`,
      });

      const notifsPayload: Array<typeof notifications.$inferInsert> = [
        {
          userId: row.donorUserId,
          title: 'Food Collected by Courier',
          message: `Pickup OTP verified for "${row.listing.title}" at ${dto.temperatureCelsius}°C. Batch is now in transit.`,
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${id}`,
        },
        {
          userId: row.ngoUserId,
          title: 'Food Collected & In Transit',
          message: `Courier collected "${row.listing.title}" at ${dto.temperatureCelsius}°C and is en route to your shelter.`,
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${id}`,
        },
      ];

      if (row.volunteerUserId) {
        notifsPayload.push({
          userId: row.volunteerUserId,
          title: 'Delivery Instructions Confirmed',
          message: `Deliver "${row.listing.title}" (${row.listing.storageRequirement}) to ${row.ngoName} at ${row.ngoAddress}. ${row.listing.storageInstructions || 'Verify NGO delivery OTP on arrival.'}`.trim(),
          notificationType: 'PICKUP_DISPATCHED',
          actionUrl: `/track/${id}`,
          metadata: {
            pickupId: id,
            ngoName: row.ngoName,
            ngoAddress: row.ngoAddress,
            storageRequirement: row.listing.storageRequirement,
          },
        });
      }

      const insertedNotifs = await tx.insert(notifications).values(notifsPayload).returning();

      return {
        updatedPickup,
        insertedNotifs,
        targetUserIds: [
          row.donorUserId,
          row.ngoUserId,
          ...(row.volunteerUserId ? [row.volunteerUserId] : []),
        ],
      };
    });

    for (const n of updated.insertedNotifs) {
      this.eventsGateway.emitUserNotification(n.userId, n);
    }

    await this.jobsService.cancelPickupReminderJob(id);

    const sanitized = {
      ...this.sanitizePickupRow(updated.updatedPickup),
      workflowStage: 'PICKUP_VERIFIED' as PickupWorkflowStage,
    };
    this.eventsGateway.emitPickupStatusChanged(id, sanitized, updated.targetUserIds);
    return sanitized;
  }

  async verifyDelivery(id: string, dto: VerifyPickupDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          pickup: pickups,
          reservation: reservations,
          listing: foodListings,
          donor: donors,
          ngo: ngos,
          volunteerUserId: volunteers.userId,
        })
        .from(pickups)
        .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
        .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
        .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
        .where(eq(pickups.id, id))
        .limit(1);

      if (!row) {
        throw new NotFoundException(`Pickup record with ID "${id}" not found`);
      }

      if (
        actor.role !== 'ADMIN' &&
        row.volunteerUserId !== actor.id &&
        row.ngo.userId !== actor.id
      ) {
        throw new ForbiddenException('Not authorized to verify this delivery drop-off');
      }

      if (!row.pickup.pickupVerifiedAt) {
        throw new ConflictException('Pickup must be verified at donor before delivery verification');
      }

      if (row.pickup.deliveryVerifiedAt || row.pickup.pickupStatus === 'COMPLETED') {
        throw new ConflictException('Delivery has already been completed');
      }

      if (!this.verifyOtpHash(dto.otp, row.pickup.deliveryOtpHash)) {
        throw new BadRequestException('Invalid 6-digit delivery OTP');
      }

      const now = new Date();
      const [updatedPickup] = await tx
        .update(pickups)
        .set({
          deliveryVerifiedAt: now,
          completedAt: now,
          pickupStatus: 'COMPLETED',
          ...(dto.latitude !== undefined ? { currentLat: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { currentLng: dto.longitude } : {}),
          updatedAt: now,
        })
        .where(eq(pickups.id, id))
        .returning();

      await tx
        .update(reservations)
        .set({ status: 'COMPLETED', updatedAt: now })
        .where(eq(reservations.id, row.reservation.id));

      if (row.listing.remainingQuantity <= 0) {
        const otherActive = await tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(
            and(
              eq(reservations.listingId, row.listing.id),
              ne(reservations.id, row.reservation.id),
              ne(reservations.status, 'COMPLETED'),
              ne(reservations.status, 'CANCELLED'),
            ),
          )
          .limit(1);

        if (otherActive.length === 0) {
          await tx
            .update(foodListings)
            .set({ status: 'DELIVERED', updatedAt: now })
            .where(eq(foodListings.id, row.listing.id));
        }
      }

      await tx.insert(pickupEvents).values({
        pickupId: id,
        eventType: 'DELIVERED',
        latitude: dto.latitude,
        longitude: dto.longitude,
        temperatureCelsius: dto.temperatureCelsius,
        notes: dto.notes ?? `Delivery OTP verified at ${dto.temperatureCelsius}°C`,
      });

      // Automatically compute & store environmental impact record
      const portions = Math.round(row.reservation.reservedQuantity);
      const weightKg = Math.round(row.reservation.reservedQuantity * 0.45 * 100) / 100;
      const co2AvoidedKg = Math.round(weightKg * 2.5 * 100) / 100;
      const waterSavedLiters = Math.round(weightKg * 1200);

      await tx
        .insert(impactRecords)
        .values({
          listingId: row.listing.id,
          reservationId: row.reservation.id,
          mealsSaved: portions,
          foodWeightKg: weightKg,
          estimatedCo2AvoidedKg: co2AvoidedKg,
          waterSavedLiters,
          calculationMethod: 'IPCC_FOOD_WASTE_V2',
        })
        .onConflictDoNothing();

      // Increment rescue counters
      await tx
        .update(donors)
        .set({ totalRescues: sql`${donors.totalRescues} + 1`, updatedAt: now })
        .where(eq(donors.id, row.donor.id));
      await tx
        .update(ngos)
        .set({ totalRescues: sql`${ngos.totalRescues} + 1`, updatedAt: now })
        .where(eq(ngos.id, row.ngo.id));
      if (row.pickup.volunteerId) {
        await tx
          .update(volunteers)
          .set({ totalRescues: sql`${volunteers.totalRescues} + 1`, updatedAt: now })
          .where(eq(volunteers.id, row.pickup.volunteerId));
      }

      const insertedNotifs = await tx
        .insert(notifications)
        .values([
          {
            userId: row.donor.userId,
            title: 'Food Rescue Delivered Successfully',
            message: `${portions} portions of "${row.listing.title}" arrived safely at ${row.ngo.organizationName} (${co2AvoidedKg} kg CO2e saved).`,
            notificationType: 'DELIVERY_COMPLETED',
            actionUrl: '/donor/history',
          },
          {
            userId: row.ngo.userId,
            title: 'Delivery Verified & Completed',
            message: `${portions} portions of "${row.listing.title}" from ${row.donor.businessName} have been delivered and logged.`,
            notificationType: 'DELIVERY_COMPLETED',
            actionUrl: '/ngo/pickups',
          },
          ...(row.volunteerUserId
            ? [
                {
                  userId: row.volunteerUserId,
                  title: 'Rescue Delivery Completed!',
                  message: `You successfully delivered ${portions} portions of "${row.listing.title}" (${co2AvoidedKg} kg CO2e offset).`,
                  notificationType: 'DELIVERY_COMPLETED',
                  actionUrl: '/volunteer/history',
                },
              ]
            : []),
        ])
        .returning();

      return {
        updatedPickup,
        insertedNotifs,
        targetUserIds: [
          row.donor.userId,
          row.ngo.userId,
          ...(row.volunteerUserId ? [row.volunteerUserId] : []),
        ],
      };
    });

    for (const n of updated.insertedNotifs) {
      this.eventsGateway.emitUserNotification(n.userId, n);
    }

    const sanitized = {
      ...this.sanitizePickupRow(updated.updatedPickup),
      workflowStage: 'ORDER_COMPLETED' as PickupWorkflowStage,
    };
    this.eventsGateway.emitPickupStatusChanged(id, sanitized, updated.targetUserIds);
    return sanitized;
  }

  async updateStatus(id: string, dto: UpdatePickupStatusDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [row] = await db
      .select({
        pickup: pickups,
        volunteerUserId: volunteers.userId,
      })
      .from(pickups)
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .where(eq(pickups.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Pickup "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && row.volunteerUserId !== actor.id) {
      throw new ForbiddenException('Only assigned volunteer or ADMIN can update pickup status');
    }

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [u] = await tx
        .update(pickups)
        .set({
          pickupStatus: dto.status,
          ...(dto.latitude !== undefined ? { currentLat: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { currentLng: dto.longitude } : {}),
          ...(dto.rejectionReason !== undefined ? { rejectionReason: dto.rejectionReason } : {}),
          ...(dto.status === 'COMPLETED' ? { completedAt: now } : {}),
          updatedAt: now,
        })
        .where(eq(pickups.id, id))
        .returning();

      await tx.insert(pickupEvents).values({
        pickupId: id,
        eventType: `STATUS_${dto.status}`,
        latitude: dto.latitude,
        longitude: dto.longitude,
        notes: dto.rejectionReason ?? `Status updated to ${dto.status}`,
      });

      return u;
    });

    const sanitized = this.sanitizePickupRow(updated);
    this.eventsGateway.emitPickupStatusChanged(id, sanitized);
    return sanitized;
  }

  async recordEvent(id: string, dto: RecordPickupEventDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [row] = await db
      .select({
        pickup: pickups,
        volunteerUserId: volunteers.userId,
      })
      .from(pickups)
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .where(eq(pickups.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Pickup "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && row.volunteerUserId !== actor.id) {
      throw new ForbiddenException('Only assigned volunteer or ADMIN can record pickup events');
    }

    const eventType = dto.eventType.trim().toUpperCase();
    const now = new Date();
    const nextPickupStatus =
      eventType === 'REACHED_DONOR' || eventType === 'REACHED_NGO'
        ? 'IN_INSPECTION'
        : eventType === 'IN_TRANSIT'
          ? 'EN_ROUTE'
          : row.pickup.pickupStatus;

    const createdEvent = await db.transaction(async (tx) => {
      const [ev] = await tx
        .insert(pickupEvents)
        .values({
          pickupId: id,
          eventType,
          latitude: dto.latitude,
          longitude: dto.longitude,
          temperatureCelsius: dto.temperatureCelsius,
          notes: dto.notes?.trim(),
        })
        .returning();

      await tx
        .update(pickups)
        .set({
          pickupStatus: nextPickupStatus,
          ...(dto.latitude !== undefined && dto.longitude !== undefined
            ? { currentLat: dto.latitude, currentLng: dto.longitude }
            : {}),
          updatedAt: now,
        })
        .where(eq(pickups.id, id));

      if (dto.latitude !== undefined && dto.longitude !== undefined && row.pickup.volunteerId) {
        await tx
          .update(volunteers)
          .set({
            currentLocation: { latitude: dto.latitude, longitude: dto.longitude },
            lastLocationUpdatedAt: now,
            updatedAt: now,
          })
          .where(eq(volunteers.id, row.pickup.volunteerId));
      }

      return ev;
    });

    if (dto.latitude !== undefined && dto.longitude !== undefined) {
      this.eventsGateway.emitVolunteerLocationUpdated(id, {
        pickupId: id,
        latitude: dto.latitude,
        longitude: dto.longitude,
        updatedAt: now.toISOString(),
      });
    }

    const allEvents = await db
      .select({ eventType: pickupEvents.eventType })
      .from(pickupEvents)
      .where(eq(pickupEvents.pickupId, id));

    const workflowStage = this.computeWorkflowStage(
      { ...row.pickup, pickupStatus: nextPickupStatus },
      allEvents,
    );

    this.eventsGateway.emitPickupStatusChanged(id, {
      pickupId: id,
      pickupStatus: nextPickupStatus,
      workflowStage,
      latestEvent: createdEvent,
    });

    return {
      ...createdEvent,
      pickupStatus: nextPickupStatus,
      workflowStage,
    };
  }

  private evaluateThermalCompliance(storageRequirement: string, tempC: number): boolean {
    switch (storageRequirement) {
      case 'HOT_HOLDING':
        return tempC >= 57;
      case 'REFRIGERATED':
        return tempC >= 0 && tempC <= 5;
      case 'FROZEN':
        return tempC <= -15;
      case 'ROOM_TEMPERATURE':
      default:
        return tempC >= 5 && tempC <= 35;
    }
  }

  async recordTemperature(id: string, dto: RecordTemperatureDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [row] = await db
      .select({
        pickup: pickups,
        listing: foodListings,
        donorUserId: donors.userId,
        ngoUserId: ngos.userId,
        volunteerUserId: volunteers.userId,
      })
      .from(pickups)
      .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .where(eq(pickups.id, id))
      .limit(1);

    if (!row) {
      throw new NotFoundException(`Pickup "${id}" not found`);
    }

    if (
      actor.role !== 'ADMIN' &&
      row.volunteerUserId !== actor.id &&
      row.ngoUserId !== actor.id &&
      row.donorUserId !== actor.id
    ) {
      throw new ForbiddenException('Not authorized to record temperature for this pickup');
    }

    const compliant = this.evaluateThermalCompliance(
      row.listing.storageRequirement,
      dto.temperatureCelsius,
    );
    const stage = dto.stage ?? 'DELIVERY';
    const eventType = `${stage}_TEMPERATURE_LOG`;

    const createdEvent = await db.transaction(async (tx) => {
      const [ev] = await tx
        .insert(pickupEvents)
        .values({
          pickupId: id,
          eventType,
          latitude: dto.latitude,
          longitude: dto.longitude,
          temperatureCelsius: dto.temperatureCelsius,
          notes:
            dto.notes?.trim() ||
            `${stage} temperature ${dto.temperatureCelsius}°C (${compliant ? 'COMPLIANT' : 'OUT_OF_RANGE'} for ${row.listing.storageRequirement})`,
        })
        .returning();

      if (dto.latitude !== undefined && dto.longitude !== undefined) {
        await tx
          .update(pickups)
          .set({
            currentLat: dto.latitude,
            currentLng: dto.longitude,
            updatedAt: new Date(),
          })
          .where(eq(pickups.id, id));
      }

      return ev;
    });

    this.eventsGateway.emitPickupStatusChanged(id, {
      pickupId: id,
      latestEvent: createdEvent,
      temperatureCompliant: compliant,
    });

    return {
      ...createdEvent,
      storageRequirement: row.listing.storageRequirement,
      temperatureCompliant: compliant,
    };
  }
}
