import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  auditLogs,
  donors,
  foodListings,
  ngos,
  notifications,
  pickupEvents,
  pickups,
  refreshTokens,
  users,
  volunteers,
} from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { EventsGateway } from '../notifications/events.gateway';
import {
  AdminUpdateListingStatusDto,
  SuspendUserDto,
  VerifyOrganizationDto,
} from './dto/verify-organization.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async listUsers(role?: string, limit = 50, offset = 0) {
    const db = this.databaseService.client;
    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
        emailVerified: users.emailVerified,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(role ? eq(users.role, role as any) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(Math.min(limit, 100))
      .offset(Math.max(offset, 0));

    return rows;
  }

  async setUserActiveStatus(id: string, dto: SuspendUserDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select({ id: users.id, email: users.email, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`User "${id}" not found`);
    }

    const updated = await db.transaction(async (tx) => {
      const [u] = await tx
        .update(users)
        .set({ isActive: dto.isActive, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          isActive: users.isActive,
        });

      if (!dto.isActive) {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.userId, id), isNull(refreshTokens.revokedAt)));
      }

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: dto.isActive ? 'USER_REACTIVATED' : 'USER_SUSPENDED',
        entityType: 'users',
        entityId: id,
        metadata: { reason: dto.reason ?? null },
      });

      return u;
    });

    return updated;
  }

  async getVerificationQueue(status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'ALL' = 'PENDING') {
    const db = this.databaseService.client;
    const filterByStatus = status !== 'ALL';

    const [donorRows, ngoRows] = await Promise.all([
      db
        .select({
          id: donors.id,
          userId: donors.userId,
          orgName: donors.businessName,
          businessType: donors.businessType,
          license: donors.fssaiLicenseNumber,
          description: donors.description,
          address: donors.address,
          documents: donors.verificationDocumentUrls,
          status: donors.verificationStatus,
          createdAt: donors.createdAt,
        })
        .from(donors)
        .where(filterByStatus ? eq(donors.verificationStatus, status) : undefined)
        .orderBy(desc(donors.createdAt)),
      db
        .select({
          id: ngos.id,
          userId: ngos.userId,
          orgName: ngos.organizationName,
          license: ngos.registrationNumber,
          darpanId: ngos.darpanId,
          description: ngos.description,
          serviceRadiusKm: ngos.serviceRadiusKm,
          beneficiaryCount: ngos.ngoCapacityMealsPerDay,
          foodRequirements: ngos.foodRequirements,
          address: ngos.address,
          documents: ngos.verificationDocumentUrls,
          status: ngos.verificationStatus,
          createdAt: ngos.createdAt,
        })
        .from(ngos)
        .where(filterByStatus ? eq(ngos.verificationStatus, status) : undefined)
        .orderBy(desc(ngos.createdAt)),
    ]);

    return [
      ...donorRows.map((d) => ({ ...d, type: 'COMMERCIAL_DONOR' })),
      ...ngoRows.map((n) => ({ ...n, type: 'NGO_SHELTER' })),
    ];
  }

  async verifyDonor(id: string, dto: VerifyOrganizationDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;
    const [existing] = await db.select().from(donors).where(eq(donors.id, id)).limit(1);
    if (!existing) {
      throw new NotFoundException(`Donor "${id}" not found`);
    }

    const nextStatus = dto.approved ? 'VERIFIED' : 'REJECTED';
    const updated = await db.transaction(async (tx) => {
      const [d] = await tx
        .update(donors)
        .set({ verificationStatus: nextStatus, updatedAt: new Date() })
        .where(eq(donors.id, id))
        .returning();

      const [notif] = await tx
        .insert(notifications)
        .values({
          userId: existing.userId,
          title: `Donor Verification ${nextStatus}`,
          message: dto.auditNotes,
          notificationType: 'VERIFICATION_UPDATE',
          actionUrl: '/donor/dashboard',
        })
        .returning();

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: `DONOR_${nextStatus}`,
        entityType: 'donors',
        entityId: id,
        metadata: { auditNotes: dto.auditNotes },
      });

      return { donor: d, notif };
    });

    this.eventsGateway.emitUserNotification(updated.notif.userId, updated.notif);
    return updated.donor;
  }

  async verifyNgo(id: string, dto: VerifyOrganizationDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;
    const [existing] = await db.select().from(ngos).where(eq(ngos.id, id)).limit(1);
    if (!existing) {
      throw new NotFoundException(`NGO "${id}" not found`);
    }

    const nextStatus = dto.approved ? 'VERIFIED' : 'REJECTED';
    const updated = await db.transaction(async (tx) => {
      const [n] = await tx
        .update(ngos)
        .set({ verificationStatus: nextStatus, updatedAt: new Date() })
        .where(eq(ngos.id, id))
        .returning();

      const [notif] = await tx
        .insert(notifications)
        .values({
          userId: existing.userId,
          title: `NGO Verification ${nextStatus}`,
          message: dto.auditNotes,
          notificationType: 'VERIFICATION_UPDATE',
          actionUrl: '/ngo/dashboard',
        })
        .returning();

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: `NGO_${nextStatus}`,
        entityType: 'ngos',
        entityId: id,
        metadata: { auditNotes: dto.auditNotes },
      });

      return { ngo: n, notif };
    });

    this.eventsGateway.emitUserNotification(updated.notif.userId, updated.notif);
    return updated.ngo;
  }

  async processVerification(id: string, dto: VerifyOrganizationDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;
    const [donorMatch] = await db.select({ id: donors.id }).from(donors).where(eq(donors.id, id)).limit(1);
    if (donorMatch) {
      return this.verifyDonor(id, dto, actor);
    }
    const [ngoMatch] = await db.select({ id: ngos.id }).from(ngos).where(eq(ngos.id, id)).limit(1);
    if (ngoMatch) {
      return this.verifyNgo(id, dto, actor);
    }
    throw new NotFoundException(`Verification entity "${id}" not found`);
  }

  async listListings(limit = 50, offset = 0, status?: string) {
    return this.databaseService.client
      .select({
        id: foodListings.id,
        title: foodListings.title,
        foodCategory: foodListings.foodCategory,
        quantity: foodListings.quantity,
        remainingQuantity: foodListings.remainingQuantity,
        quantityUnit: foodListings.quantityUnit,
        storageRequirement: foodListings.storageRequirement,
        initialTemperatureCelsius: foodListings.initialTemperatureCelsius,
        status: foodListings.status,
        expiryAt: foodListings.expiryAt,
        donorName: donors.businessName,
        createdAt: foodListings.createdAt,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(status ? eq(foodListings.status, status as any) : undefined)
      .orderBy(desc(foodListings.createdAt))
      .limit(Math.min(limit, 100))
      .offset(Math.max(offset, 0));
  }

  async updateListingStatus(
    id: string,
    dto: AdminUpdateListingStatusDto,
    actor: AuthenticatedUser,
  ) {
    const db = this.databaseService.client;
    const [existing] = await db.select().from(foodListings).where(eq(foodListings.id, id)).limit(1);
    if (!existing) {
      throw new NotFoundException(`Food listing "${id}" not found`);
    }

    const updated = await db.transaction(async (tx) => {
      const [u] = await tx
        .update(foodListings)
        .set({
          status: dto.status,
          ...(dto.status === 'CANCELLED' ? { remainingQuantity: 0 } : {}),
          updatedAt: new Date(),
        })
        .where(eq(foodListings.id, id))
        .returning();

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'ADMIN_LISTING_STATUS_UPDATED',
        entityType: 'food_listings',
        entityId: id,
        metadata: { previousStatus: existing.status, newStatus: dto.status, reason: dto.reason ?? null },
      });

      return u;
    });

    return updated;
  }

  async getAuditLogs(limit = 50, offset = 0) {
    return this.databaseService.client
      .select({
        id: auditLogs.id,
        userId: auditLogs.userId,
        userEmail: users.email,
        userRole: users.role,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        ipAddress: auditLogs.ipAddress,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.min(limit, 100))
      .offset(Math.max(offset, 0));
  }

  async getSystemHealthTelemetry() {
    const db = this.databaseService.client;

    const [countsRes, tempRes] = await Promise.all([
      db.execute(sql`
        SELECT
          (SELECT COUNT(*)::int FROM ${users}) AS total_users,
          (SELECT COUNT(*)::int FROM ${donors} WHERE verification_status = 'VERIFIED') AS verified_donors,
          (SELECT COUNT(*)::int FROM ${ngos} WHERE verification_status = 'VERIFIED') AS verified_ngos,
          (SELECT COUNT(*)::int FROM ${volunteers} WHERE is_available = true) AS available_volunteers,
          (SELECT COUNT(*)::int FROM ${foodListings} WHERE status = 'AVAILABLE') AS active_listings,
          (SELECT COUNT(*)::int FROM ${pickups} WHERE pickup_status IN ('SCHEDULED', 'EN_ROUTE', 'IN_INSPECTION')) AS active_transits
      `),
      db.execute(sql`
        SELECT ROUND(AVG(temperature_celsius)::numeric, 2) AS avg_temp
        FROM ${pickupEvents}
        WHERE temperature_celsius IS NOT NULL;
      `),
    ]);

    const c = (countsRes.rows?.[0] || {}) as any;
    const t = (tempRes.rows?.[0] || {}) as any;

    return {
      status: 'HEALTHY',
      totalUsers: c.total_users ?? 0,
      verifiedDonors: c.verified_donors ?? 0,
      verifiedNgos: c.verified_ngos ?? 0,
      availableVolunteers: c.available_volunteers ?? 0,
      activeListings: c.active_listings ?? 0,
      activeTransitCorridors: c.active_transits ?? 0,
      avgColdChainTemperatureCelsius: t.avg_temp ? parseFloat(t.avg_temp) : null,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
