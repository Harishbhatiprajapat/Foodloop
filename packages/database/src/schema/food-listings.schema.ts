import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  doublePrecision,
  boolean,
  jsonb,
  index,
  pgEnum,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { donors } from './donors.schema';
import { geographyPoint } from './common';

export const foodCategoryEnum = pgEnum('food_category', [
  'COOKED_MEALS',
  'RAW_PRODUCE',
  'BAKERY',
  'PACKAGED_GOODS',
  'DAIRY',
  'BEVERAGES',
]);

export const storageRequirementEnum = pgEnum('storage_requirement', [
  'HOT_HOLDING',
  'REFRIGERATED',
  'FROZEN',
  'ROOM_TEMPERATURE',
]);

export const foodListingStatusEnum = pgEnum('food_listing_status', [
  'AVAILABLE',
  'RESERVED',
  'PICKUP_ASSIGNED',
  'PICKED_UP',
  'DELIVERED',
  'EXPIRED',
  'CANCELLED',
]);

export const foodListings = pgTable(
  'food_listings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    donorId: uuid('donor_id')
      .references(() => donors.id, { onDelete: 'restrict' })
      .notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull(),
    foodCategory: foodCategoryEnum('food_category').notNull(),
    foodType: varchar('food_type', { length: 100 }),
    quantity: doublePrecision('quantity').notNull(),
    remainingQuantity: doublePrecision('remaining_quantity').notNull().default(0),
    quantityUnit: varchar('quantity_unit', { length: 30 }).notNull(), // PORTIONS, KG, LITERS, BOXES, TRAYS
    dietaryTags: jsonb('dietary_tags').default('[]').notNull(),
    storageRequirement: storageRequirementEnum('storage_requirement')
      .notNull()
      .default('ROOM_TEMPERATURE'),
    initialTemperatureCelsius: doublePrecision('initial_temperature_celsius'),
    preparationTime: timestamp('preparation_time', { withTimezone: true }),
    availableFrom: timestamp('available_from', { withTimezone: true }).defaultNow().notNull(),
    pickupWindowEnd: timestamp('pickup_window_end', { withTimezone: true }),
    expiryAt: timestamp('expiry_at', { withTimezone: true }).notNull(),
    pickupAddress: text('pickup_address').notNull(),
    location: geographyPoint('location'),
    storageInstructions: text('storage_instructions'),
    allergens: jsonb('allergens').default('[]').notNull(),
    isUrgent: boolean('is_urgent').notNull().default(false),
    status: foodListingStatusEnum('status').notNull().default('AVAILABLE'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    locationIdx: index('food_listings_location_idx').using('gist', table.location),
    donorIdIdx: index('food_listings_donor_id_idx').on(table.donorId),
    statusIdx: index('food_listings_status_idx').on(table.status),
    expiryIdx: index('food_listings_expiry_idx').on(table.expiryAt),
    urgentIdx: index('food_listings_is_urgent_idx').on(table.isUrgent),
    statusExpiryIdx: index('food_listings_status_expiry_idx').on(table.status, table.expiryAt),
    quantityPositiveCheck: check('food_listings_quantity_positive_check', sql`${table.quantity} > 0`),
    remainingRangeCheck: check(
      'food_listings_remaining_range_check',
      sql`${table.remainingQuantity} >= 0 AND ${table.remainingQuantity} <= ${table.quantity}`,
    ),
    expiryAfterAvailableCheck: check(
      'food_listings_expiry_after_available_check',
      sql`${table.expiryAt} > ${table.availableFrom}`,
    ),
    tempRangeCheck: check(
      'food_listings_temp_range_check',
      sql`${table.initialTemperatureCelsius} IS NULL OR (${table.initialTemperatureCelsius} >= -40 AND ${table.initialTemperatureCelsius} <= 120)`,
    ),
  }),
);

export type FoodListingEntity = typeof foodListings.$inferSelect;
export type NewFoodListingEntity = typeof foodListings.$inferInsert;
