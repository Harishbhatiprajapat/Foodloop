import { pgTable, uuid, varchar, text, boolean, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users.schema';

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    message: text('message').notNull(),
    notificationType: varchar('notification_type', { length: 50 }).notNull(),
    actionUrl: text('action_url'),
    metadata: jsonb('metadata').default('{}').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('notifications_user_id_idx').on(table.userId),
    isReadIdx: index('notifications_is_read_idx').on(table.isRead),
    userReadIdx: index('notifications_user_read_idx').on(table.userId, table.isRead),
  }),
);

export type NotificationEntity = typeof notifications.$inferSelect;
export type NewNotificationEntity = typeof notifications.$inferInsert;
