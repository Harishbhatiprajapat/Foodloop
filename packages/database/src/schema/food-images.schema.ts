import { pgTable, uuid, text, varchar, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { foodListings } from './food-listings.schema';

export const foodImages = pgTable(
  'food_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .references(() => foodListings.id, { onDelete: 'cascade' })
      .notNull(),
    imageUrl: text('image_url').notNull(),
    cloudinaryPublicId: varchar('cloudinary_public_id', { length: 255 }),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    listingIdIdx: index('food_images_listing_id_idx').on(table.listingId),
  }),
);

export type FoodImageEntity = typeof foodImages.$inferSelect;
export type NewFoodImageEntity = typeof foodImages.$inferInsert;
