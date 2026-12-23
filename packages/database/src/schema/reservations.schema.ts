import { pgTable, uuid, text, timestamp, doublePrecision, index, pgEnum, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { foodListings } from './food-listings.schema';
import { ngos } from './ngos.schema';

export const reservationStatusEnum = pgEnum('reservation_status', [
  'PENDING',
  'CONFIRMED',
  'ASSIGNED_TO_VOLUNTEER',
  'PICKED_UP',
  'COMPLETED',
  'CANCELLED',
]);

export const reservations = pgTable(
  'reservations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .references(() => foodListings.id, { onDelete: 'restrict' })
      .notNull(),
    ngoId: uuid('ngo_id')
      .references(() => ngos.id, { onDelete: 'restrict' })
      .notNull(),
    reservedQuantity: doublePrecision('reserved_quantity').notNull(),
    notes: text('notes'),
    status: reservationStatusEnum('status').notNull().default('PENDING'),
    reservedAt: timestamp('reserved_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    listingIdIdx: index('reservations_listing_id_idx').on(table.listingId),
    ngoIdIdx: index('reservations_ngo_id_idx').on(table.ngoId),
    statusIdx: index('reservations_status_idx').on(table.status),
    listingStatusIdx: index('reservations_listing_status_idx').on(table.listingId, table.status),
    quantityPositiveCheck: check(
      'reservations_quantity_positive_check',
      sql`${table.reservedQuantity} > 0`,
    ),
  }),
);

export type ReservationEntity = typeof reservations.$inferSelect;
export type NewReservationEntity = typeof reservations.$inferInsert;
