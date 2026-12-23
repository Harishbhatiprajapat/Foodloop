import {
  pgTable,
  uuid,
  varchar,
  text,
  doublePrecision,
  integer,
  timestamp,
  index,
  pgEnum,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { reservations } from './reservations.schema';
import { volunteers } from './volunteers.schema';

export const pickupStatusEnum = pgEnum('pickup_status', [
  'SCHEDULED',
  'EN_ROUTE',
  'IN_INSPECTION',
  'COMPLETED',
  'REJECTED_TEMPERATURE',
]);

export const pickups = pgTable(
  'pickups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reservationId: uuid('reservation_id')
      .references(() => reservations.id, { onDelete: 'restrict' })
      .notNull(),
    volunteerId: uuid('volunteer_id').references(() => volunteers.id, {
      onDelete: 'set null',
    }),
    pickupOtpHash: varchar('pickup_otp_hash', { length: 255 }),
    deliveryOtpHash: varchar('delivery_otp_hash', { length: 255 }),
    pickupVerifiedAt: timestamp('pickup_verified_at', { withTimezone: true }),
    deliveryVerifiedAt: timestamp('delivery_verified_at', { withTimezone: true }),
    pickupStatus: pickupStatusEnum('pickup_status').notNull().default('SCHEDULED'),
    routePolyline: text('route_polyline'),
    estimatedDistanceKm: doublePrecision('estimated_distance_km'),
    estimatedDurationMin: integer('estimated_duration_min'),
    etaAt: timestamp('eta_at', { withTimezone: true }),
    currentLat: doublePrecision('current_lat'),
    currentLng: doublePrecision('current_lng'),
    rejectionReason: text('rejection_reason'),
    assignedAt: timestamp('assigned_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    reservationIdIdx: index('pickups_reservation_id_idx').on(table.reservationId),
    volunteerIdIdx: index('pickups_volunteer_id_idx').on(table.volunteerId),
    statusIdx: index('pickups_status_idx').on(table.pickupStatus),
    distanceCheck: check(
      'pickups_distance_non_negative_check',
      sql`${table.estimatedDistanceKm} IS NULL OR ${table.estimatedDistanceKm} >= 0`,
    ),
    durationCheck: check(
      'pickups_duration_non_negative_check',
      sql`${table.estimatedDurationMin} IS NULL OR ${table.estimatedDurationMin} >= 0`,
    ),
    latRangeCheck: check(
      'pickups_current_lat_range_check',
      sql`${table.currentLat} IS NULL OR (${table.currentLat} >= -90 AND ${table.currentLat} <= 90)`,
    ),
    lngRangeCheck: check(
      'pickups_current_lng_range_check',
      sql`${table.currentLng} IS NULL OR (${table.currentLng} >= -180 AND ${table.currentLng} <= 180)`,
    ),
  }),
);

export type PickupEntity = typeof pickups.$inferSelect;
export type NewPickupEntity = typeof pickups.$inferInsert;
