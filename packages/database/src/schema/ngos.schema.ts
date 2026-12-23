import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  doublePrecision,
  integer,
  jsonb,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users.schema';
import { verificationStatusEnum } from './donors.schema';
import { geographyPoint } from './common';

export const ngos = pgTable(
  'ngos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull()
      .unique(),
    organizationName: varchar('organization_name', { length: 255 }).notNull(),
    registrationNumber: varchar('registration_number', { length: 100 }).notNull().unique(),
    darpanId: varchar('darpan_id', { length: 100 }),
    description: text('description'),
    address: text('address').notNull(),
    location: geographyPoint('location'),
    serviceRadiusKm: doublePrecision('service_radius_km').notNull().default(10.0),
    ngoCapacityMealsPerDay: integer('ngo_capacity_meals_per_day').notNull().default(100),
    foodRequirements: jsonb('food_requirements').default('[]').notNull(),
    averageRating: doublePrecision('average_rating').notNull().default(0),
    totalRescues: integer('total_rescues').notNull().default(0),
    verificationDocumentUrls: jsonb('verification_document_urls').default('[]').notNull(),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('PENDING'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    locationIdx: index('ngos_location_idx').using('gist', table.location),
    userIdIdx: index('ngos_user_id_idx').on(table.userId),
    verificationIdx: index('ngos_verification_status_idx').on(table.verificationStatus),
    radiusCheck: check(
      'ngos_service_radius_check',
      sql`${table.serviceRadiusKm} > 0 AND ${table.serviceRadiusKm} <= 200`,
    ),
    capacityCheck: check('ngos_capacity_meals_check', sql`${table.ngoCapacityMealsPerDay} > 0`),
    avgRatingCheck: check(
      'ngos_average_rating_check',
      sql`${table.averageRating} >= 0 AND ${table.averageRating} <= 5`,
    ),
    totalRescuesCheck: check('ngos_total_rescues_check', sql`${table.totalRescues} >= 0`),
  }),
);

export type NgoEntity = typeof ngos.$inferSelect;
export type NewNgoEntity = typeof ngos.$inferInsert;
