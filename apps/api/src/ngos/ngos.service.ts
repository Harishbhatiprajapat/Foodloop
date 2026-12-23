import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, or } from 'drizzle-orm';
import { auditLogs, findNgosWithinRadius, ngos, notifications, users } from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { EventsGateway } from '../notifications/events.gateway';
import { CreateNgoProfileDto, UpdateNgoProfileDto } from './dto/create-ngo-profile.dto';

@Injectable()
export class NgosService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async findAll(query?: { latitude?: number; longitude?: number; radiusKm?: number }) {
    const db = this.databaseService.client;

    if (query?.latitude !== undefined && query?.longitude !== undefined) {
      const radiusMeters = (query.radiusKm ?? 10) * 1000;
      const result = await findNgosWithinRadius(
        { latitude: query.latitude, longitude: query.longitude },
        radiusMeters,
        db,
      );
      return result.rows ?? [];
    }

    return db
      .select({
        id: ngos.id,
        userId: ngos.userId,
        organizationName: ngos.organizationName,
        registrationNumber: ngos.registrationNumber,
        darpanId: ngos.darpanId,
        description: ngos.description,
        address: ngos.address,
        location: ngos.location,
        serviceRadiusKm: ngos.serviceRadiusKm,
        ngoCapacityMealsPerDay: ngos.ngoCapacityMealsPerDay,
        foodRequirements: ngos.foodRequirements,
        averageRating: ngos.averageRating,
        totalRescues: ngos.totalRescues,
        verificationStatus: ngos.verificationStatus,
        createdAt: ngos.createdAt,
        updatedAt: ngos.updatedAt,
        contactName: users.name,
        contactPhone: users.phone,
      })
      .from(ngos)
      .innerJoin(users, eq(ngos.userId, users.id))
      .orderBy(desc(ngos.createdAt));
  }

  async findOne(id: string, actor?: AuthenticatedUser) {
    const [ngo] = await this.databaseService.client
      .select({
        id: ngos.id,
        userId: ngos.userId,
        organizationName: ngos.organizationName,
        registrationNumber: ngos.registrationNumber,
        darpanId: ngos.darpanId,
        description: ngos.description,
        address: ngos.address,
        location: ngos.location,
        serviceRadiusKm: ngos.serviceRadiusKm,
        ngoCapacityMealsPerDay: ngos.ngoCapacityMealsPerDay,
        foodRequirements: ngos.foodRequirements,
        averageRating: ngos.averageRating,
        totalRescues: ngos.totalRescues,
        verificationDocumentUrls: ngos.verificationDocumentUrls,
        verificationStatus: ngos.verificationStatus,
        createdAt: ngos.createdAt,
        updatedAt: ngos.updatedAt,
        contactName: users.name,
        contactEmail: users.email,
        contactPhone: users.phone,
      })
      .from(ngos)
      .innerJoin(users, eq(ngos.userId, users.id))
      .where(or(eq(ngos.id, id), eq(ngos.userId, id)))
      .limit(1);

    if (!ngo) {
      throw new NotFoundException(`NGO profile with ID "${id}" not found`);
    }

    const canViewPrivateDocs =
      actor?.role === 'ADMIN' || (Boolean(actor?.id) && actor?.id === ngo.userId);

    return {
      ...ngo,
      verificationDocumentUrls: canViewPrivateDocs ? ngo.verificationDocumentUrls : [],
    };
  }

  async create(userId: string, dto: CreateNgoProfileDto) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select({ id: ngos.id })
      .from(ngos)
      .where(or(eq(ngos.userId, userId), eq(ngos.registrationNumber, dto.registrationNumber.trim())))
      .limit(1);

    if (existing) {
      throw new ConflictException(
        'NGO profile already exists for this user or registration number',
      );
    }

    const [created] = await db
      .insert(ngos)
      .values({
        userId,
        organizationName: dto.organizationName.trim(),
        registrationNumber: dto.registrationNumber.trim(),
        darpanId: dto.darpanId?.trim(),
        description: dto.description?.trim(),
        address: dto.address.trim(),
        location: { latitude: dto.latitude, longitude: dto.longitude },
        serviceRadiusKm: dto.serviceRadiusKm ?? 10,
        ngoCapacityMealsPerDay: dto.beneficiaryCount,
        foodRequirements: dto.foodRequirements,
        verificationDocumentUrls: dto.verificationDocumentUrls ?? [],
        verificationStatus: 'PENDING',
      })
      .returning();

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
            title: 'New NGO Verification Request',
            message: `${created.organizationName} (Reg: ${created.registrationNumber}) registered and awaits trust verification.`,
            notificationType: 'VERIFICATION_UPDATE',
            actionUrl: '/admin/verifications',
            metadata: { ngoId: created.id },
          })),
        )
        .returning();

      adminNotifs.forEach((n) => this.eventsGateway.emitUserNotification(n.userId, n));
    }

    return created;
  }

  async update(id: string, dto: UpdateNgoProfileDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select()
      .from(ngos)
      .where(or(eq(ngos.id, id), eq(ngos.userId, id)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`NGO profile with ID "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && existing.userId !== actor.id) {
      throw new ForbiddenException('You can only update your own NGO profile');
    }

    const shouldResubmit =
      Boolean(dto.resubmitForVerification) || existing.verificationStatus === 'REJECTED';

    const hasCoordinates = dto.latitude !== undefined && dto.longitude !== undefined;
    const now = new Date();

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(ngos)
        .set({
          ...(dto.organizationName !== undefined
            ? { organizationName: dto.organizationName.trim() }
            : {}),
          ...(dto.registrationNumber !== undefined
            ? { registrationNumber: dto.registrationNumber.trim() }
            : {}),
          ...(dto.darpanId !== undefined ? { darpanId: dto.darpanId.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
          ...(hasCoordinates
            ? { location: { latitude: dto.latitude!, longitude: dto.longitude! } }
            : {}),
          ...(dto.serviceRadiusKm !== undefined ? { serviceRadiusKm: dto.serviceRadiusKm } : {}),
          ...(dto.beneficiaryCount !== undefined
            ? { ngoCapacityMealsPerDay: dto.beneficiaryCount }
            : {}),
          ...(dto.foodRequirements !== undefined
            ? { foodRequirements: dto.foodRequirements }
            : {}),
          ...(dto.verificationDocumentUrls !== undefined
            ? { verificationDocumentUrls: dto.verificationDocumentUrls }
            : {}),
          ...(shouldResubmit ? { verificationStatus: 'PENDING' } : {}),
          updatedAt: now,
        })
        .where(eq(ngos.id, existing.id))
        .returning();

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: shouldResubmit ? 'NGO_VERIFICATION_RESUBMITTED' : 'NGO_PROFILE_UPDATED',
        entityType: 'ngos',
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
              title: 'NGO Verification Documents Updated',
              message: `${updated.organizationName} (Reg: ${updated.registrationNumber}) submitted updated documents for review.`,
              notificationType: 'VERIFICATION_UPDATE',
              actionUrl: '/admin/verifications',
              metadata: { ngoId: updated.id },
            })),
          )
          .returning();
        adminNotifs.forEach((n) => this.eventsGateway.emitUserNotification(n.userId, n));
      }
    }

    return updated;
  }
}
