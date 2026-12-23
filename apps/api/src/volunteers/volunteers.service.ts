import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { desc, eq, or } from 'drizzle-orm';
import { auditLogs, findAvailableVolunteersNearLocation, users, volunteers } from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { EventsGateway } from '../notifications/events.gateway';
import {
  CreateVolunteerProfileDto,
  UpdateVolunteerProfileDto,
  UpdateVolunteerStatusDto,
} from './dto/update-volunteer-status.dto';

@Injectable()
export class VolunteersService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async findAll(
    query?: {
      latitude?: number;
      longitude?: number;
      radiusKm?: number;
      thermalOnly?: boolean;
    },
    actor?: AuthenticatedUser,
  ) {
    const db = this.databaseService.client;
    const isAdmin = actor?.role === 'ADMIN';

    if (query?.latitude !== undefined && query?.longitude !== undefined) {
      const radiusMeters = (query.radiusKm ?? 8) * 1000;
      const result = await findAvailableVolunteersNearLocation(
        { latitude: query.latitude, longitude: query.longitude },
        radiusMeters,
        Boolean(query.thermalOnly),
        db,
      );
      const rows = (result.rows ?? []) as any[];
      return rows.map((r) =>
        isAdmin || r.user_id === actor?.id
          ? r
          : {
              id: r.id,
              user_id: r.user_id,
              name: r.name,
              vehicle_type: r.vehicle_type,
              is_available: r.is_available,
              thermal_transport_capable: r.thermal_transport_capable,
              distance_meters: r.distance_meters,
            },
      );
    }

    const rows = await db
      .select({
        id: volunteers.id,
        userId: volunteers.userId,
        fullName: users.name,
        phone: users.phone,
        vehicleType: volunteers.vehicleType,
        isAvailable: volunteers.isAvailable,
        isVerified: volunteers.isVerified,
        address: volunteers.address,
        serviceArea: volunteers.serviceArea,
        serviceRadiusKm: volunteers.serviceRadiusKm,
        currentLocation: volunteers.currentLocation,
        lastLocationUpdatedAt: volunteers.lastLocationUpdatedAt,
        thermalTransportCapable: volunteers.thermalTransportCapable,
        averageRating: volunteers.averageRating,
        totalRescues: volunteers.totalRescues,
        createdAt: volunteers.createdAt,
        updatedAt: volunteers.updatedAt,
      })
      .from(volunteers)
      .innerJoin(users, eq(volunteers.userId, users.id))
      .orderBy(desc(volunteers.createdAt));

    return rows.map((r) =>
      isAdmin || r.userId === actor?.id
        ? r
        : {
            ...r,
            phone: null,
            address: null,
            currentLocation: null,
          },
    );
  }

  async findOne(id: string, actor?: AuthenticatedUser) {
    const [vol] = await this.databaseService.client
      .select({
        id: volunteers.id,
        userId: volunteers.userId,
        fullName: users.name,
        email: users.email,
        phone: users.phone,
        vehicleType: volunteers.vehicleType,
        isAvailable: volunteers.isAvailable,
        isVerified: volunteers.isVerified,
        address: volunteers.address,
        serviceArea: volunteers.serviceArea,
        serviceRadiusKm: volunteers.serviceRadiusKm,
        currentLocation: volunteers.currentLocation,
        lastLocationUpdatedAt: volunteers.lastLocationUpdatedAt,
        thermalTransportCapable: volunteers.thermalTransportCapable,
        averageRating: volunteers.averageRating,
        totalRescues: volunteers.totalRescues,
        createdAt: volunteers.createdAt,
        updatedAt: volunteers.updatedAt,
      })
      .from(volunteers)
      .innerJoin(users, eq(volunteers.userId, users.id))
      .where(or(eq(volunteers.id, id), eq(volunteers.userId, id)))
      .limit(1);

    if (!vol) {
      throw new NotFoundException(`Volunteer with ID "${id}" not found`);
    }

    const canSeePrivateFields = !actor || actor.role === 'ADMIN' || vol.userId === actor.id;
    if (!canSeePrivateFields) {
      return {
        ...vol,
        email: null,
        phone: null,
        address: null,
        currentLocation: null,
      };
    }

    return vol;
  }

  async create(userId: string, dto: CreateVolunteerProfileDto) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select({ id: volunteers.id })
      .from(volunteers)
      .where(eq(volunteers.userId, userId))
      .limit(1);

    if (existing) {
      throw new ConflictException('Volunteer profile already exists for this user');
    }

    const hasLocation = dto.latitude !== undefined && dto.longitude !== undefined;
    const [created] = await db
      .insert(volunteers)
      .values({
        userId,
        vehicleType: dto.vehicleType,
        thermalTransportCapable: dto.thermalTransportCapable,
        isAvailable: true,
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.serviceArea !== undefined ? { serviceArea: dto.serviceArea.trim() } : {}),
        ...(dto.serviceRadiusKm !== undefined ? { serviceRadiusKm: dto.serviceRadiusKm } : {}),
        ...(hasLocation
          ? {
              currentLocation: { latitude: dto.latitude!, longitude: dto.longitude! },
              lastLocationUpdatedAt: new Date(),
            }
          : {}),
      })
      .returning();

    return created;
  }

  async updateProfile(id: string, dto: UpdateVolunteerProfileDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [vol] = await db
      .select()
      .from(volunteers)
      .where(or(eq(volunteers.id, id), eq(volunteers.userId, id)))
      .limit(1);

    if (!vol) {
      throw new NotFoundException(`Volunteer with ID "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && vol.userId !== actor.id) {
      throw new ForbiddenException('You can only update your own volunteer profile');
    }

    const hasLocation = dto.latitude !== undefined && dto.longitude !== undefined;
    const now = new Date();

    const [updated] = await db
      .update(volunteers)
      .set({
        ...(dto.vehicleType !== undefined ? { vehicleType: dto.vehicleType } : {}),
        ...(dto.isAvailable !== undefined ? { isAvailable: dto.isAvailable } : {}),
        ...(dto.thermalTransportCapable !== undefined
          ? { thermalTransportCapable: dto.thermalTransportCapable }
          : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.serviceArea !== undefined ? { serviceArea: dto.serviceArea.trim() } : {}),
        ...(dto.serviceRadiusKm !== undefined ? { serviceRadiusKm: dto.serviceRadiusKm } : {}),
        ...(hasLocation
          ? {
              currentLocation: { latitude: dto.latitude!, longitude: dto.longitude! },
              lastLocationUpdatedAt: now,
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(volunteers.id, vol.id))
      .returning();

    await db.insert(auditLogs).values({
      userId: actor.id,
      action: 'VOLUNTEER_PROFILE_UPDATED',
      entityType: 'volunteers',
      entityId: vol.id,
      metadata: { updatedFields: Object.keys(dto) },
    });

    if (hasLocation) {
      this.eventsGateway.emitVolunteerLocationUpdated(null, {
        volunteerId: updated.id,
        volunteerUserId: updated.userId,
        latitude: dto.latitude!,
        longitude: dto.longitude!,
        updatedAt: now.toISOString(),
      });
    }

    return updated;
  }

  async updateStatus(id: string, dto: UpdateVolunteerStatusDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [vol] = await db
      .select()
      .from(volunteers)
      .where(or(eq(volunteers.id, id), eq(volunteers.userId, id)))
      .limit(1);

    if (!vol) {
      throw new NotFoundException(`Volunteer with ID "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && vol.userId !== actor.id) {
      throw new ForbiddenException('You can only update your own volunteer status');
    }

    const hasLocation = dto.latitude !== undefined && dto.longitude !== undefined;
    const now = new Date();
    const [updated] = await db
      .update(volunteers)
      .set({
        isAvailable: dto.isAvailable,
        ...(dto.vehicleType !== undefined ? { vehicleType: dto.vehicleType } : {}),
        ...(dto.thermalTransportCapable !== undefined
          ? { thermalTransportCapable: dto.thermalTransportCapable }
          : {}),
        ...(hasLocation
          ? {
              currentLocation: { latitude: dto.latitude!, longitude: dto.longitude! },
              lastLocationUpdatedAt: now,
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(volunteers.id, vol.id))
      .returning();

    if (hasLocation) {
      this.eventsGateway.emitVolunteerLocationUpdated(null, {
        volunteerId: updated.id,
        volunteerUserId: updated.userId,
        latitude: dto.latitude!,
        longitude: dto.longitude!,
        updatedAt: now.toISOString(),
      });
    }

    return updated;
  }
}
