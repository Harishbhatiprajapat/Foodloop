import { pgTable, uuid, varchar, doublePrecision, text, timestamp, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { pickups } from './pickups.schema';

export const pickupEvents = pgTable(
  'pickup_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pickupId: uuid('pickup_id')
      .references(() => pickups.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: varchar('event_type', { length: 50 }).notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    temperatureCelsius: doublePrecision('temperature_celsius'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pickupIdIdx: index('pickup_events_pickup_id_idx').on(table.pickupId),
    createdAtIdx: index('pickup_events_created_at_idx').on(table.createdAt),
    latRangeCheck: check(
      'pickup_events_lat_range_check',
      sql`${table.latitude} IS NULL OR (${table.latitude} >= -90 AND ${table.latitude} <= 90)`,
    ),
    lngRangeCheck: check(
      'pickup_events_lng_range_check',
      sql`${table.longitude} IS NULL OR (${table.longitude} >= -180 AND ${table.longitude} <= 180)`,
    ),
    tempRangeCheck: check(
      'pickup_events_temp_range_check',
      sql`${table.temperatureCelsius} IS NULL OR (${table.temperatureCelsius} >= -40 AND ${table.temperatureCelsius} <= 120)`,
    ),
  }),
);

export type PickupEventEntity = typeof pickupEvents.$inferSelect;
export type NewPickupEventEntity = typeof pickupEvents.$inferInsert;
