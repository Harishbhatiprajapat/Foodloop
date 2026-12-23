import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, or } from 'drizzle-orm';
import { auditLogs, donors, findDonorsWithinRadius, notifications, users } from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { EventsGateway } from '../notifications/events.gateway';
import { CreateDonorProfileDto, UpdateDonorProfileDto } from './dto/create-donor-profile.dto';

@Injectable()
export class DonorsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async findAll(query?: { latitude?: number; longitude?: number; radiusKm?: number }) {
    const db = this.databaseService.client;

    if (query?.latitude !== undefined && query?.longitude !== undefined) {
      const radiusMeters = (query.radiusKm ?? 10) * 1000;
      const result = await findDonorsWithinRadius(
        { latitude: query.latitude, longitude: query.longitude },
        radiusMeters,
        db,
      );
      return result.rows ?? [];
    }

    const rows = await db
      .select({
        id: donors.id,
        userId: donors.userId,
        businessName: donors.businessName,
        businessType: donors.businessType,
        description: donors.description,
        address: donors.address,
        location: donors.location,
        fssaiLicenseNumber: donors.fssaiLicenseNumber,
        averageRating: donors.averageRating,
        totalRescues: donors.totalRescues,
        verificationStatus: donors.verificationStatus,
        createdAt: donors.createdAt,
        updatedAt: donors.updatedAt,
        contactName: users.name,
        contactPhone: users.phone,
      })
      .from(donors)
      .innerJoin(users, eq(donors.userId, users.id))
      .orderBy(desc(donors.createdAt));

    return rows;
  }

  async findOne(id: string, actor?: AuthenticatedUser) {
    const [donor] = await this.databaseService.client
      .select({
        id: donors.id,
        userId: donors.userId,
        businessName: donors.businessName,
        businessType: donors.businessType,
        description: donors.description,
        address: donors.address,
        location: donors.location,
        fssaiLicenseNumber: donors.fssaiLicenseNumber,
        averageRating: donors.averageRating,
        totalRescues: donors.totalRescues,
        verificationDocumentUrls: donors.verificationDocumentUrls,
        verificationStatus: donors.verificationStatus,
        createdAt: donors.createdAt,
        updatedAt: donors.updatedAt,
        contactName: users.name,
        contactEmail: users.email,
        contactPhone: users.phone,
      })
      .from(donors)
      .innerJoin(users, eq(donors.userId, users.id))
      .where(or(eq(donors.id, id), eq(donors.userId, id)))
      .limit(1);

    if (!donor) {
      throw new NotFoundException(`Donor profile with ID "${id}" not found`);
    }

    const canViewPrivateDocs =
      actor?.role === 'ADMIN' || (Boolean(actor?.id) && actor?.id === donor.userId);

    return {
      ...donor,
      verificationDocumentUrls: canViewPrivateDocs ? donor.verificationDocumentUrls : [],
    };
  }

  async create(userId: string, dto: CreateDonorProfileDto) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select({ id: donors.id })
      .from(donors)
      .where(eq(donors.userId, userId))
      .limit(1);

    if (existing) {
      throw new ConflictException('Donor profile already exists for this user');
    }

    const [created] = await db
      .insert(donors)
      .values({
        userId,
        businessName: dto.organizationName.trim(),
        businessType: dto.category,
        description: dto.description?.trim(),
        address: dto.address.trim(),
        location: { latitude: dto.latitude, longitude: dto.longitude },
        fssaiLicenseNumber: dto.fssaiLicense?.trim(),
        verificationDocumentUrls: dto.verificationDocumentUrls ?? [],
        verificationStatus: 'PENDING',
      })
      .returning();

    // Notify ADMINs of new donor registration & pending verification request
    const admins = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true)));

    if (admins.length > 0) {
      const adminNotifs = await db
        .insert(notifications)
        .values(
          admins.map((admin) => ({
            userId: admin.id,
            title: 'New Donor Verification Request',
            message: `${created.businessName} (${created.businessType}) registered and requires license verification.`,
            notificationType: 'VERIFICATION_UPDATE',
            actionUrl: '/admin/verifications',
            metadata: { donorId: created.id },
          })),
        )
        .returning();

      adminNotifs.forEach((n) => this.eventsGateway.emitUserNotification(n.userId, n));
    }

    return created;
  }

  async update(id: string, dto: UpdateDonorProfileDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select()
      .from(donors)
      .where(or(eq(donors.id, id), eq(donors.userId, id)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Donor profile with ID "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && existing.userId !== actor.id) {
      throw new ForbiddenException('You can only update your own donor profile');
    }

    const shouldResubmit =
      Boolean(dto.resubmitForVerification) || existing.verificationStatus === 'REJECTED';

    const hasCoordinates = dto.latitude !== undefined && dto.longitude !== undefined;
    const now = new Date();

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(donors)
        .set({
          ...(dto.organizationName !== undefined ? { businessName: dto.organizationName.trim() } : {}),
          ...(dto.category !== undefined ? { businessType: dto.category } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
          ...(hasCoordinates
            ? { location: { latitude: dto.latitude!, longitude: dto.longitude! } }
            : {}),
          ...(dto.fssaiLicense !== undefined
            ? { fssaiLicenseNumber: dto.fssaiLicense.trim() }
            : {}),
          ...(dto.verificationDocumentUrls !== undefined
            ? { verificationDocumentUrls: dto.verificationDocumentUrls }
            : {}),
          ...(shouldResubmit ? { verificationStatus: 'PENDING' } : {}),
          updatedAt: now,
        })
        .where(eq(donors.id, existing.id))
        .returning();

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: shouldResubmit ? 'DONOR_VERIFICATION_RESUBMITTED' : 'DONOR_PROFILE_UPDATED',
        entityType: 'donors',
        entityId: existing.id,
        metadata: { updatedFields: Object.keys(dto), resubmitted: shouldResubmit },
      });

      return row;
    });

    if (shouldResubmit) {
      const admins = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'ADMIN'), eq(users.isActive, true)));

      if (admins.length > 0) {
        const adminNotifs = await db
          .insert(notifications)
          .values(
            admins.map((admin) => ({
              userId: admin.id,
              title: 'Donor Verification Documents Updated',
              message: `${updated.businessName} submitted updated FSSAI/verification documents for review.`,
              notificationType: 'VERIFICATION_UPDATE',
              actionUrl: '/admin/verifications',
              metadata: { donorId: updated.id },
            })),
          )
          .returning();
        adminNotifs.forEach((n) => this.eventsGateway.emitUserNotification(n.userId, n));
      }
    }

    return updated;
  }
}
