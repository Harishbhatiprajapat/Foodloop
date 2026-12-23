import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { notifications } from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { EventsGateway } from './events.gateway';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async findByUser(userId: string, actor: AuthenticatedUser) {
    if (actor.role !== 'ADMIN' && actor.id !== userId) {
      throw new ForbiddenException('You can only access your own notifications');
    }

    return this.databaseService.client
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
  }

  async markAsRead(id: string, actor: AuthenticatedUser) {
    const db = this.databaseService.client;
    const [existing] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Notification "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && existing.userId !== actor.id) {
      throw new ForbiddenException('You can only modify your own notifications');
    }

    const [updated] = await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.userId, existing.userId)))
      .returning();

    return updated;
  }

  async markAllAsRead(actor: AuthenticatedUser) {
    const db = this.databaseService.client;
    const updated = await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.userId, actor.id), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });

    return { updatedCount: updated.length };
  }

  async create(dto: CreateNotificationDto) {
    const [created] = await this.databaseService.client
      .insert(notifications)
      .values({
        userId: dto.userId,
        title: dto.title.trim(),
        message: dto.message.trim(),
        notificationType: dto.type,
        actionUrl: dto.actionUrl,
        isRead: false,
      })
      .returning();

    this.eventsGateway.emitUserNotification(dto.userId, created);
    return created;
  }
}
