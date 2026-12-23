import { relations } from 'drizzle-orm';
import {
  users,
  donors,
  ngos,
  volunteers,
  foodListings,
  foodImages,
  reservations,
  pickups,
  pickupEvents,
  notifications,
  impactRecords,
  auditLogs,
  ratingsReviews,
  refreshTokens,
  passwordResetTokens,
} from '../schema/index';

export const usersRelations = relations(users, ({ one, many }) => ({
  donor: one(donors, {
    fields: [users.id],
    references: [donors.userId],
  }),
  ngo: one(ngos, {
    fields: [users.id],
    references: [ngos.userId],
  }),
  volunteer: one(volunteers, {
    fields: [users.id],
    references: [volunteers.userId],
  }),
  notifications: many(notifications),
  auditLogs: many(auditLogs),
  reviewsWritten: many(ratingsReviews),
  refreshTokens: many(refreshTokens),
  passwordResetTokens: many(passwordResetTokens),
}));

export const donorsRelations = relations(donors, ({ one, many }) => ({
  user: one(users, {
    fields: [donors.userId],
    references: [users.id],
  }),
  foodListings: many(foodListings),
  ratingsReceived: many(ratingsReviews),
}));

export const ngosRelations = relations(ngos, ({ one, many }) => ({
  user: one(users, {
    fields: [ngos.userId],
    references: [users.id],
  }),
  reservations: many(reservations),
  ratingsReceived: many(ratingsReviews),
}));

export const volunteersRelations = relations(volunteers, ({ one, many }) => ({
  user: one(users, {
    fields: [volunteers.userId],
    references: [users.id],
  }),
  pickups: many(pickups),
  ratingsReceived: many(ratingsReviews),
}));

export const foodListingsRelations = relations(foodListings, ({ one, many }) => ({
  donor: one(donors, {
    fields: [foodListings.donorId],
    references: [donors.id],
  }),
  images: many(foodImages),
  reservations: many(reservations),
  impactRecords: many(impactRecords),
}));

export const foodImagesRelations = relations(foodImages, ({ one }) => ({
  listing: one(foodListings, {
    fields: [foodImages.listingId],
    references: [foodListings.id],
  }),
}));

export const reservationsRelations = relations(reservations, ({ one, many }) => ({
  listing: one(foodListings, {
    fields: [reservations.listingId],
    references: [foodListings.id],
  }),
  ngo: one(ngos, {
    fields: [reservations.ngoId],
    references: [ngos.id],
  }),
  pickups: many(pickups),
  impactRecords: many(impactRecords),
  ratingsReviews: many(ratingsReviews),
}));

export const pickupsRelations = relations(pickups, ({ one, many }) => ({
  reservation: one(reservations, {
    fields: [pickups.reservationId],
    references: [reservations.id],
  }),
  volunteer: one(volunteers, {
    fields: [pickups.volunteerId],
    references: [volunteers.id],
  }),
  events: many(pickupEvents),
}));

export const pickupEventsRelations = relations(pickupEvents, ({ one }) => ({
  pickup: one(pickups, {
    fields: [pickupEvents.pickupId],
    references: [pickups.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const impactRecordsRelations = relations(impactRecords, ({ one }) => ({
  listing: one(foodListings, {
    fields: [impactRecords.listingId],
    references: [foodListings.id],
  }),
  reservation: one(reservations, {
    fields: [impactRecords.reservationId],
    references: [reservations.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.userId],
    references: [users.id],
  }),
}));

export const ratingsReviewsRelations = relations(ratingsReviews, ({ one }) => ({
  reservation: one(reservations, {
    fields: [ratingsReviews.reservationId],
    references: [reservations.id],
  }),
  reviewer: one(users, {
    fields: [ratingsReviews.reviewerUserId],
    references: [users.id],
  }),
  targetDonor: one(donors, {
    fields: [ratingsReviews.targetDonorId],
    references: [donors.id],
  }),
  targetNgo: one(ngos, {
    fields: [ratingsReviews.targetNgoId],
    references: [ngos.id],
  }),
  targetVolunteer: one(volunteers, {
    fields: [ratingsReviews.targetVolunteerId],
    references: [volunteers.id],
  }),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, {
    fields: [refreshTokens.userId],
    references: [users.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, {
    fields: [passwordResetTokens.userId],
    references: [users.id],
  }),
}));
