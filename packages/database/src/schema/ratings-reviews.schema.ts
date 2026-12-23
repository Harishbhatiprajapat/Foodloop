import { pgTable, uuid, integer, text, timestamp, index, uniqueIndex, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { reservations } from './reservations.schema';
import { users } from './users.schema';
import { donors } from './donors.schema';
import { ngos } from './ngos.schema';
import { volunteers } from './volunteers.schema';

export const ratingsReviews = pgTable(
  'ratings_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reservationId: uuid('reservation_id')
      .references(() => reservations.id, { onDelete: 'restrict' })
      .notNull(),
    reviewerUserId: uuid('reviewer_user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    targetDonorId: uuid('target_donor_id').references(() => donors.id, {
      onDelete: 'restrict',
    }),
    targetNgoId: uuid('target_ngo_id').references(() => ngos.id, {
      onDelete: 'restrict',
    }),
    targetVolunteerId: uuid('target_volunteer_id').references(() => volunteers.id, {
      onDelete: 'restrict',
    }),
    rating: integer('rating').notNull(),
    foodFreshnessRating: integer('food_freshness_rating'),
    foodQualityRating: integer('food_quality_rating'),
    pickupExperienceRating: integer('pickup_experience_rating'),
    deliveryExperienceRating: integer('delivery_experience_rating'),
    timelinessRating: integer('timeliness_rating'),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    reservationReviewerUnique: uniqueIndex('ratings_reviews_reservation_reviewer_unique').on(
      table.reservationId,
      table.reviewerUserId,
    ),
    donorIdx: index('ratings_reviews_target_donor_id_idx').on(table.targetDonorId),
    ngoIdx: index('ratings_reviews_target_ngo_id_idx').on(table.targetNgoId),
    volunteerIdx: index('ratings_reviews_target_volunteer_id_idx').on(table.targetVolunteerId),
    ratingCheck: check('ratings_reviews_rating_check', sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
    freshnessCheck: check(
      'ratings_reviews_freshness_check',
      sql`${table.foodFreshnessRating} IS NULL OR (${table.foodFreshnessRating} >= 1 AND ${table.foodFreshnessRating} <= 5)`,
    ),
    qualityCheck: check(
      'ratings_reviews_quality_check',
      sql`${table.foodQualityRating} IS NULL OR (${table.foodQualityRating} >= 1 AND ${table.foodQualityRating} <= 5)`,
    ),
    pickupExpCheck: check(
      'ratings_reviews_pickup_experience_check',
      sql`${table.pickupExperienceRating} IS NULL OR (${table.pickupExperienceRating} >= 1 AND ${table.pickupExperienceRating} <= 5)`,
    ),
    deliveryExpCheck: check(
      'ratings_reviews_delivery_experience_check',
      sql`${table.deliveryExperienceRating} IS NULL OR (${table.deliveryExperienceRating} >= 1 AND ${table.deliveryExperienceRating} <= 5)`,
    ),
    timelinessCheck: check(
      'ratings_reviews_timeliness_check',
      sql`${table.timelinessRating} IS NULL OR (${table.timelinessRating} >= 1 AND ${table.timelinessRating} <= 5)`,
    ),
  }),
);

export type RatingReviewEntity = typeof ratingsReviews.$inferSelect;
export type NewRatingReviewEntity = typeof ratingsReviews.$inferInsert;
