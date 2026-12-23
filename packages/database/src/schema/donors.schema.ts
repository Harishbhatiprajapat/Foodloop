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
  pgEnum,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users.schema';
import { geographyPoint } from './common';

export const verificationStatusEnum = pgEnum('verification_status', ['PENDING', 'VERIFIED', 'REJECTED']);

export const donors = pgTable(
  'donors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull()
      .unique(),
    businessName: varchar('business_name', { length: 255 }).notNull(),
    businessType: varchar('business_type', { length: 50 }).notNull(), // RESTAURANT, HOTEL, HOSTEL, CATERER, CAMPUS_MESS, EVENT_ORGANIZER, SUPERMARKET, BAKERY
    description: text('description'),
    address: text('address').notNull(),
    location: geographyPoint('location'),
    fssaiLicenseNumber: varchar('fssai_license_number', { length: 100 }),
    averageRating: doublePrecision('average_rating').notNull().default(0),
    totalRescues: integer('total_rescues').notNull().default(0),
    verificationDocumentUrls: jsonb('verification_document_urls').default('[]').notNull(),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('PENDING'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    locationIdx: index('donors_location_idx').using('gist', table.location),
    userIdIdx: index('donors_user_id_idx').on(table.userId),
    verificationIdx: index('donors_verification_status_idx').on(table.verificationStatus),
    avgRatingCheck: check(
      'donors_average_rating_check',
      sql`${table.averageRating} >= 0 AND ${table.averageRating} <= 5`,
    ),
    totalRescuesCheck: check('donors_total_rescues_check', sql`${table.totalRescues} >= 0`),
  }),
);

export type DonorEntity = typeof donors.$inferSelect;
export type NewDonorEntity = typeof donors.$inferInsert;
