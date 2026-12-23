import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import {
  donors,
  foodListings,
  ngos,
  pickups,
  reservations,
  volunteers,
} from '@foodloop/database';
import { DatabaseService } from '../database/database.service';

@WebSocketGateway({
  cors: {
    origin: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
      .split(',')
      .map((o) => o.trim()),
    credentials: true,
  },
  namespace: 'events',
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(EventsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const bearer = client.handshake.headers?.authorization;
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        (typeof bearer === 'string' && bearer.startsWith('Bearer ')
          ? bearer.slice(7)
          : undefined);

      if (!token) {
        this.logger.warn(`Rejected unauthenticated socket connection: ${client.id}`);
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('app.jwtSecret'),
      });

      client.data.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
      };
      await client.join(`user:${payload.sub}`);
      await client.join(`role:${payload.role}`);
      this.logger.log(`Authenticated socket connected: ${client.id} (user=${payload.sub})`);
    } catch {
      this.logger.warn(`Rejected socket with invalid JWT: ${client.id}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Socket disconnected: ${client.id}`);
  }

  @SubscribeMessage('subscribeToListingUpdates')
  async handleListingUpdatesSubscription(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { city?: string },
  ) {
    if (!client.data?.user?.id) {
      throw new WsException('Authentication required');
    }
    const room = `listings:${payload?.city || 'all'}`;
    await client.join(room);
    return { subscribed: true, status: 'ACTIVE', room };
  }

  @SubscribeMessage('subscribeToPickup')
  async handlePickupSubscription(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { pickupId: string },
  ) {
    const actor = client.data?.user;
    if (!actor?.id) {
      throw new WsException('Authentication required');
    }
    if (!payload?.pickupId) {
      throw new WsException('pickupId is required');
    }

    // Verify user has permission to observe this pickup room
    if (actor.role !== 'ADMIN') {
      const [row] = await this.databaseService.client
        .select({
          donorUserId: donors.userId,
          ngoUserId: ngos.userId,
          volunteerUserId: volunteers.userId,
          volunteerId: pickups.volunteerId,
        })
        .from(pickups)
        .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
        .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
        .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
        .where(eq(pickups.id, payload.pickupId))
        .limit(1);

      if (!row) {
        throw new WsException('Pickup not found');
      }

      const allowed =
        row.donorUserId === actor.id ||
        row.ngoUserId === actor.id ||
        row.volunteerUserId === actor.id ||
        (actor.role === 'VOLUNTEER' && row.volunteerId === null);

      if (!allowed) {
        throw new WsException('Not authorized to subscribe to this pickup');
      }
    }

    const room = `pickup:${payload.pickupId}`;
    await client.join(room);
    return { subscribed: true, room };
  }

  @SubscribeMessage('volunteer:location_update')
  async handleVolunteerLocationUpdate(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { pickupId?: string; latitude: number; longitude: number },
  ) {
    const actor = client.data?.user;
    if (!actor?.id || (actor.role !== 'VOLUNTEER' && actor.role !== 'ADMIN')) {
      throw new WsException('Only volunteers can broadcast GPS location updates');
    }
    if (
      typeof payload?.latitude !== 'number' ||
      typeof payload?.longitude !== 'number' ||
      payload.latitude < -90 ||
      payload.latitude > 90 ||
      payload.longitude < -180 ||
      payload.longitude > 180
    ) {
      throw new WsException('Valid latitude and longitude are required');
    }

    const now = new Date();
    const db = this.databaseService.client;

    // Persist volunteer current location in PostGIS
    await db
      .update(volunteers)
      .set({
        currentLocation: { latitude: payload.latitude, longitude: payload.longitude },
        lastLocationUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(volunteers.userId, actor.id));

    if (payload.pickupId) {
      if (actor.role !== 'ADMIN') {
        const [assignedRow] = await db
          .select({ volunteerUserId: volunteers.userId })
          .from(pickups)
          .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
          .where(eq(pickups.id, payload.pickupId))
          .limit(1);

        if (!assignedRow) {
          throw new WsException('Pickup not found');
        }
        if (assignedRow.volunteerUserId !== actor.id) {
          throw new WsException('Only the volunteer assigned to this pickup can update its live location');
        }
      }

      await db
        .update(pickups)
        .set({
          currentLat: payload.latitude,
          currentLng: payload.longitude,
          updatedAt: now,
        })
        .where(eq(pickups.id, payload.pickupId));
    }

    const eventPayload = {
      pickupId: payload.pickupId ?? null,
      volunteerUserId: actor.id,
      latitude: payload.latitude,
      longitude: payload.longitude,
      updatedAt: now.toISOString(),
    };

    if (payload.pickupId) {
      this.server?.to(`pickup:${payload.pickupId}`).emit('volunteer:location_updated', eventPayload);
      this.server?.to(`pickup:${payload.pickupId}`).emit('pickup:location_updated', eventPayload);
    }
    this.server?.to('role:ADMIN').emit('volunteer:location_updated', eventPayload);

    return { acknowledged: true, updatedAt: now.toISOString() };
  }

  emitListingCreated(listing: any) {
    this.server?.emit('listing:created', listing);
  }

  emitListingUpdated(listing: any) {
    this.server?.emit('listing:updated', listing);
  }

  emitListingReserved(payload: any) {
    this.server?.emit('listing:reserved', payload);
  }

  emitListingExpired(payload: any) {
    this.server?.emit('listing:expired', payload);
  }

  emitReservationUpdated(reservation: any) {
    this.server?.emit('reservation:updated', reservation);
  }

  emitPickupAssigned(pickupId: string, payload: any, targetUserIds: string[] = []) {
    this.server?.to(`pickup:${pickupId}`).emit('pickup:assigned', payload);
    for (const userId of targetUserIds) {
      if (userId) {
        this.server?.to(`user:${userId}`).emit('pickup:assigned', payload);
      }
    }
    this.server?.to('role:ADMIN').emit('pickup:assigned', payload);
  }

  emitPickupStatusChanged(pickupId: string, payload: any, targetUserIds: string[] = []) {
    this.server?.to(`pickup:${pickupId}`).emit('pickup:status_changed', payload);
    for (const userId of targetUserIds) {
      if (userId) {
        this.server?.to(`user:${userId}`).emit('pickup:status_changed', payload);
      }
    }
    this.server?.to('role:ADMIN').emit('pickup:status_changed', payload);
  }

  emitVolunteerLocationUpdated(pickupId: string | null, payload: any) {
    if (pickupId) {
      this.server?.to(`pickup:${pickupId}`).emit('volunteer:location_updated', payload);
    }
    this.server?.to('role:ADMIN').emit('volunteer:location_updated', payload);
  }

  emitUserNotification(userId: string, notification: any) {
    this.server?.to(`user:${userId}`).emit('notification:new', notification);
  }

  emitRoleNotification(role: 'DONOR' | 'NGO' | 'VOLUNTEER' | 'ADMIN', notification: any) {
    this.server?.to(`role:${role}`).emit('notification:new', notification);
  }
}
