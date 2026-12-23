import { pgTable, uuid, integer, doublePrecision, varchar, timestamp, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { foodListings } from './food-listings.schema';
import { reservations } from './reservations.schema';

export const impactRecords = pgTable(
  'impact_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .references(() => foodListings.id, { onDelete: 'restrict' })
      .notNull(),
    reservationId: uuid('reservation_id')
      .references(() => reservations.id, { onDelete: 'restrict' })
      .notNull()
      .unique(),
    mealsSaved: integer('meals_saved').notNull(),
    foodWeightKg: doublePrecision('food_weight_kg').notNull(),
    estimatedCo2AvoidedKg: doublePrecision('estimated_co2_avoided_kg').notNull(),
    waterSavedLiters: doublePrecision('water_saved_liters').notNull().default(0),
    calculationMethod: varchar('calculation_method', { length: 100 })
      .notNull()
      .default('IPCC_FOOD_WASTE_V2'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    listingIdIdx: index('impact_records_listing_id_idx').on(table.listingId),
    reservationIdIdx: index('impact_records_reservation_id_idx').on(table.reservationId),
    recordedAtIdx: index('impact_records_recorded_at_idx').on(table.recordedAt),
    mealsCheck: check('impact_records_meals_non_negative_check', sql`${table.mealsSaved} >= 0`),
    weightCheck: check('impact_records_weight_non_negative_check', sql`${table.foodWeightKg} >= 0`),
    co2Check: check(
      'impact_records_co2_non_negative_check',
      sql`${table.estimatedCo2AvoidedKg} >= 0`,
    ),
    waterCheck: check(
      'impact_records_water_non_negative_check',
      sql`${table.waterSavedLiters} >= 0`,
    ),
  }),
);

export type ImpactRecordEntity = typeof impactRecords.$inferSelect;
export type NewImpactRecordEntity = typeof impactRecords.$inferInsert;
