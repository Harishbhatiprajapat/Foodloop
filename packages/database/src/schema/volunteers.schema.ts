import {
  pgTable,
  uuid,
  boolean,
  varchar,
  text,
  timestamp,
  doublePrecision,
  integer,
  index,
  pgEnum,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users.schema';
import { geographyPoint } from './common';

export const vehicleTypeEnum = pgEnum('vehicle_type', [
  'WALKING',
  'BICYCLE',
  'E_BIKE',
  'SCOOTER',
  'CAR',
  'VAN',
]);

export const volunteers = pgTable(
  'volunteers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull()
      .unique(),
    vehicleType: vehicleTypeEnum('vehicle_type').notNull().default('BICYCLE'),
    isAvailable: boolean('is_available').notNull().default(true),
    isVerified: boolean('is_verified').notNull().default(false),
    address: text('address'),
    serviceArea: varchar('service_area', { length: 200 }),
    serviceRadiusKm: doublePrecision('service_radius_km').notNull().default(10),
    currentLocation: geographyPoint('current_location'),
    lastLocationUpdatedAt: timestamp('last_location_updated_at', { withTimezone: true }),
    thermalTransportCapable: boolean('thermal_transport_capable').notNull().default(false),
    averageRating: doublePrecision('average_rating').notNull().default(0),
    totalRescues: integer('total_rescues').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    locationIdx: index('volunteers_location_idx').using('gist', table.currentLocation),
    userIdIdx: index('volunteers_user_id_idx').on(table.userId),
    availableIdx: index('volunteers_is_available_idx').on(table.isAvailable),
    avgRatingCheck: check(
      'volunteers_average_rating_check',
      sql`${table.averageRating} >= 0 AND ${table.averageRating} <= 5`,
    ),
    totalRescuesCheck: check('volunteers_total_rescues_check', sql`${table.totalRescues} >= 0`),
  }),
);

export type VolunteerEntity = typeof volunteers.$inferSelect;
export type NewVolunteerEntity = typeof volunteers.$inferInsert;
