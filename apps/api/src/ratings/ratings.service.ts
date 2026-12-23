import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  auditLogs,
  donors,
  foodListings,
  ngos,
  pickups,
  ratingsReviews,
  reservations,
  users,
  volunteers,
} from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { CreateRatingDto, UpdateRatingDto } from './dto/create-rating.dto';

export interface RatingReviewItem {
  id: string;
  reservationId: string;
  listingId?: string;
  listingTitle: string | null;
  reviewerUserId: string;
  reviewerName: string;
  reviewerRole: string;
  targetDonorId: string | null;
  targetNgoId: string | null;
  targetVolunteerId: string | null;
  rating: number;
  foodFreshnessRating: number | null;
  foodQualityRating: number | null;
  pickupExperienceRating: number | null;
  deliveryExperienceRating: number | null;
  timelinessRating: number | null;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RatingSummary {
  averageRating: number;
  totalReviews: number;
  averageFreshnessRating: number | null;
  averageQualityRating: number | null;
  averagePickupExperienceRating: number | null;
  averageDeliveryExperienceRating: number | null;
  averageTimelinessRating: number | null;
}

@Injectable()
export class RatingsService {
  constructor(private readonly databaseService: DatabaseService) {}

  private async recalculateTargetAverages(
    tx: any,
    targets: {
      targetDonorId: string | null;
      targetNgoId: string | null;
      targetVolunteerId: string | null;
    },
  ) {
    const updatedAverages: {
      donorAverageRating?: number;
      ngoAverageRating?: number;
      volunteerAverageRating?: number;
    } = {};

    if (targets.targetDonorId) {
      const [agg] = await tx
        .select({ avg: sql<number>`ROUND(COALESCE(AVG(${ratingsReviews.rating}), 0)::numeric, 2)::float` })
        .from(ratingsReviews)
        .where(eq(ratingsReviews.targetDonorId, targets.targetDonorId));
      const avg = Number(agg?.avg ?? 0);
      await tx
        .update(donors)
        .set({ averageRating: avg, updatedAt: new Date() })
        .where(eq(donors.id, targets.targetDonorId));
      updatedAverages.donorAverageRating = avg;
    }

    if (targets.targetNgoId) {
      const [agg] = await tx
        .select({ avg: sql<number>`ROUND(COALESCE(AVG(${ratingsReviews.rating}), 0)::numeric, 2)::float` })
        .from(ratingsReviews)
        .where(eq(ratingsReviews.targetNgoId, targets.targetNgoId));
      const avg = Number(agg?.avg ?? 0);
      await tx
        .update(ngos)
        .set({ averageRating: avg, updatedAt: new Date() })
        .where(eq(ngos.id, targets.targetNgoId));
      updatedAverages.ngoAverageRating = avg;
    }

    if (targets.targetVolunteerId) {
      const [agg] = await tx
        .select({ avg: sql<number>`ROUND(COALESCE(AVG(${ratingsReviews.rating}), 0)::numeric, 2)::float` })
        .from(ratingsReviews)
        .where(eq(ratingsReviews.targetVolunteerId, targets.targetVolunteerId));
      const avg = Number(agg?.avg ?? 0);
      await tx
        .update(volunteers)
        .set({ averageRating: avg, updatedAt: new Date() })
        .where(eq(volunteers.id, targets.targetVolunteerId));
      updatedAverages.volunteerAverageRating = avg;
    }

    return updatedAverages;
  }

  async create(actor: AuthenticatedUser, dto: CreateRatingDto) {
    return this.databaseService.client.transaction(async (tx) => {
      const [context] = await tx
        .select({
          reservationId: reservations.id,
          reservationStatus: reservations.status,
          listingId: foodListings.id,
          listingTitle: foodListings.title,
          donorId: donors.id,
          donorUserId: donors.userId,
          ngoId: ngos.id,
          ngoUserId: ngos.userId,
          pickupStatus: pickups.pickupStatus,
          volunteerId: volunteers.id,
          volunteerUserId: volunteers.userId,
        })
        .from(reservations)
        .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
        .leftJoin(pickups, eq(pickups.reservationId, reservations.id))
        .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
        .where(eq(reservations.id, dto.reservationId))
        .limit(1);

      if (!context) {
        throw new NotFoundException('Reservation not found');
      }

      const isCompleted =
        context.reservationStatus === 'COMPLETED' || context.pickupStatus === 'COMPLETED';
      if (!isCompleted) {
        throw new BadRequestException(
          'Ratings can only be submitted once the delivery is completed',
        );
      }

      const isNgoParticipant = actor.id === context.ngoUserId;
      const isDonorParticipant = actor.id === context.donorUserId;
      const isVolunteerParticipant =
        Boolean(context.volunteerUserId) && actor.id === context.volunteerUserId;
      const isAdmin = actor.role === 'ADMIN';

      if (!isNgoParticipant && !isDonorParticipant && !isVolunteerParticipant && !isAdmin) {
        throw new ForbiddenException(
          'Only participants of this completed rescue can submit a review',
        );
      }

      const [existing] = await tx
        .select({ id: ratingsReviews.id })
        .from(ratingsReviews)
        .where(
          and(
            eq(ratingsReviews.reservationId, dto.reservationId),
            eq(ratingsReviews.reviewerUserId, actor.id),
          ),
        )
        .limit(1);

      if (existing) {
        throw new ConflictException('You have already submitted a rating for this delivery');
      }

      let targetDonorId: string | null = null;
      let targetNgoId: string | null = null;
      let targetVolunteerId: string | null = null;

      if (isNgoParticipant || isAdmin) {
        targetDonorId = context.donorId;
        targetVolunteerId = context.volunteerId ?? null;
      } else if (isDonorParticipant) {
        targetNgoId = context.ngoId;
        targetVolunteerId = context.volunteerId ?? null;
      } else if (isVolunteerParticipant) {
        targetDonorId = context.donorId;
        targetNgoId = context.ngoId;
      }

      const normalizedComment = dto.comment?.trim() ? dto.comment.trim() : null;
      const effectiveTimeliness = dto.timelinessRating ?? dto.deliveryExperienceRating ?? null;

      const [created] = await tx
        .insert(ratingsReviews)
        .values({
          reservationId: dto.reservationId,
          reviewerUserId: actor.id,
          targetDonorId,
          targetNgoId,
          targetVolunteerId,
          rating: dto.rating,
          foodFreshnessRating: dto.foodFreshnessRating ?? null,
          foodQualityRating: dto.foodQualityRating ?? null,
          pickupExperienceRating: dto.pickupExperienceRating ?? null,
          deliveryExperienceRating: dto.deliveryExperienceRating ?? null,
          timelinessRating: effectiveTimeliness,
          comment: normalizedComment,
        })
        .returning();

      const updatedAverages = await this.recalculateTargetAverages(tx, {
        targetDonorId,
        targetNgoId,
        targetVolunteerId,
      });

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'RATING_SUBMITTED',
        entityType: 'rating',
        entityId: created.id,
        metadata: {
          reservationId: dto.reservationId,
          rating: dto.rating,
          foodFreshnessRating: dto.foodFreshnessRating ?? null,
          foodQualityRating: dto.foodQualityRating ?? null,
          pickupExperienceRating: dto.pickupExperienceRating ?? null,
          deliveryExperienceRating: dto.deliveryExperienceRating ?? null,
          timelinessRating: effectiveTimeliness,
          targetDonorId,
          targetNgoId,
          targetVolunteerId,
        },
      });

      return {
        ...created,
        listingId: context.listingId,
        listingTitle: context.listingTitle,
        updatedAverages,
      };
    });
  }

  async update(id: string, actor: AuthenticatedUser, dto: UpdateRatingDto) {
    return this.databaseService.client.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(ratingsReviews)
        .where(eq(ratingsReviews.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException('Review not found');
      }

      if (actor.role !== 'ADMIN' && existing.reviewerUserId !== actor.id) {
        throw new ForbiddenException('You can only edit your own submitted reviews');
      }

      const updateFields: Record<string, any> = {
        updatedAt: new Date(),
      };
      if (dto.rating !== undefined) updateFields.rating = dto.rating;
      if (dto.foodFreshnessRating !== undefined)
        updateFields.foodFreshnessRating = dto.foodFreshnessRating;
      if (dto.foodQualityRating !== undefined)
        updateFields.foodQualityRating = dto.foodQualityRating;
      if (dto.pickupExperienceRating !== undefined)
        updateFields.pickupExperienceRating = dto.pickupExperienceRating;
      if (dto.deliveryExperienceRating !== undefined) {
        updateFields.deliveryExperienceRating = dto.deliveryExperienceRating;
        if (dto.timelinessRating === undefined) {
          updateFields.timelinessRating = dto.deliveryExperienceRating;
        }
      }
      if (dto.timelinessRating !== undefined)
        updateFields.timelinessRating = dto.timelinessRating;
      if (dto.comment !== undefined)
        updateFields.comment = dto.comment.trim() ? dto.comment.trim() : null;

      const [updated] = await tx
        .update(ratingsReviews)
        .set(updateFields)
        .where(eq(ratingsReviews.id, id))
        .returning();

      const updatedAverages = await this.recalculateTargetAverages(tx, {
        targetDonorId: existing.targetDonorId,
        targetNgoId: existing.targetNgoId,
        targetVolunteerId: existing.targetVolunteerId,
      });

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'RATING_UPDATED',
        entityType: 'rating',
        entityId: id,
        metadata: {
          previousRating: existing.rating,
          newRating: updated.rating,
          reservationId: existing.reservationId,
        },
      });

      return {
        ...updated,
        updatedAverages,
      };
    });
  }

  async findMyReviews(actor: AuthenticatedUser) {
    return this.databaseService.client
      .select({
        id: ratingsReviews.id,
        reservationId: ratingsReviews.reservationId,
        listingId: foodListings.id,
        listingTitle: foodListings.title,
        reviewerUserId: ratingsReviews.reviewerUserId,
        targetDonorId: ratingsReviews.targetDonorId,
        targetNgoId: ratingsReviews.targetNgoId,
        targetVolunteerId: ratingsReviews.targetVolunteerId,
        rating: ratingsReviews.rating,
        foodFreshnessRating: ratingsReviews.foodFreshnessRating,
        foodQualityRating: ratingsReviews.foodQualityRating,
        pickupExperienceRating: ratingsReviews.pickupExperienceRating,
        deliveryExperienceRating: ratingsReviews.deliveryExperienceRating,
        timelinessRating: ratingsReviews.timelinessRating,
        comment: ratingsReviews.comment,
        createdAt: ratingsReviews.createdAt,
        updatedAt: ratingsReviews.updatedAt,
      })
      .from(ratingsReviews)
      .innerJoin(reservations, eq(ratingsReviews.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .where(eq(ratingsReviews.reviewerUserId, actor.id))
      .orderBy(desc(ratingsReviews.createdAt));
  }

  private avgNullableField(
    reviews: RatingReviewItem[],
    getter: (item: RatingReviewItem) => number | null,
  ): number | null {
    const vals = reviews.map(getter).filter((v): v is number => typeof v === 'number');
    if (vals.length === 0) return null;
    const sum = vals.reduce((acc, v) => acc + v, 0);
    return Math.round((sum / vals.length) * 100) / 100;
  }

  private computeSummary(reviews: RatingReviewItem[], fallbackAverage = 0): RatingSummary {
    const totalReviews = reviews.length;
    if (totalReviews === 0) {
      return {
        averageRating: Number(fallbackAverage || 0),
        totalReviews: 0,
        averageFreshnessRating: null,
        averageQualityRating: null,
        averagePickupExperienceRating: null,
        averageDeliveryExperienceRating: null,
        averageTimelinessRating: null,
      };
    }

    const sum = reviews.reduce((acc, item) => acc + item.rating, 0);

    return {
      averageRating: Math.round((sum / totalReviews) * 100) / 100,
      totalReviews,
      averageFreshnessRating: this.avgNullableField(reviews, (r) => r.foodFreshnessRating),
      averageQualityRating: this.avgNullableField(reviews, (r) => r.foodQualityRating),
      averagePickupExperienceRating: this.avgNullableField(
        reviews,
        (r) => r.pickupExperienceRating,
      ),
      averageDeliveryExperienceRating: this.avgNullableField(
        reviews,
        (r) => r.deliveryExperienceRating,
      ),
      averageTimelinessRating: this.avgNullableField(reviews, (r) => r.timelinessRating),
    };
  }

  private baseReviewSelect() {
    return {
      id: ratingsReviews.id,
      reservationId: ratingsReviews.reservationId,
      listingId: foodListings.id,
      listingTitle: foodListings.title,
      reviewerUserId: ratingsReviews.reviewerUserId,
      reviewerName: users.name,
      reviewerRole: users.role,
      targetDonorId: ratingsReviews.targetDonorId,
      targetNgoId: ratingsReviews.targetNgoId,
      targetVolunteerId: ratingsReviews.targetVolunteerId,
      rating: ratingsReviews.rating,
      foodFreshnessRating: ratingsReviews.foodFreshnessRating,
      foodQualityRating: ratingsReviews.foodQualityRating,
      pickupExperienceRating: ratingsReviews.pickupExperienceRating,
      deliveryExperienceRating: ratingsReviews.deliveryExperienceRating,
      timelinessRating: ratingsReviews.timelinessRating,
      comment: ratingsReviews.comment,
      createdAt: ratingsReviews.createdAt,
      updatedAt: ratingsReviews.updatedAt,
    };
  }

  private async fetchReviewsByTargetColumn(
    column:
      | typeof ratingsReviews.targetDonorId
      | typeof ratingsReviews.targetNgoId
      | typeof ratingsReviews.targetVolunteerId,
    targetId: string,
  ): Promise<RatingReviewItem[]> {
    return this.databaseService.client
      .select(this.baseReviewSelect())
      .from(ratingsReviews)
      .innerJoin(users, eq(ratingsReviews.reviewerUserId, users.id))
      .innerJoin(reservations, eq(ratingsReviews.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .where(eq(column, targetId))
      .orderBy(desc(ratingsReviews.createdAt))
      .limit(50);
  }

  async findByListing(listingId: string) {
    const [listing] = await this.databaseService.client
      .select({ id: foodListings.id, title: foodListings.title })
      .from(foodListings)
      .where(eq(foodListings.id, listingId))
      .limit(1);

    if (!listing) {
      throw new NotFoundException('Food listing not found');
    }

    const reviews = await this.databaseService.client
      .select(this.baseReviewSelect())
      .from(ratingsReviews)
      .innerJoin(users, eq(ratingsReviews.reviewerUserId, users.id))
      .innerJoin(reservations, eq(ratingsReviews.reservationId, reservations.id))
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .where(eq(reservations.listingId, listingId))
      .orderBy(desc(ratingsReviews.createdAt))
      .limit(50);

    return {
      listingId: listing.id,
      listingTitle: listing.title,
      summary: this.computeSummary(reviews, 0),
      reviews,
    };
  }

  async findByDonor(donorId: string) {
    const [donor] = await this.databaseService.client
      .select({ id: donors.id, businessName: donors.businessName, averageRating: donors.averageRating })
      .from(donors)
      .where(eq(donors.id, donorId))
      .limit(1);

    if (!donor) {
      throw new NotFoundException('Donor profile not found');
    }

    const reviews = await this.fetchReviewsByTargetColumn(ratingsReviews.targetDonorId, donorId);
    return {
      donorId: donor.id,
      businessName: donor.businessName,
      summary: this.computeSummary(reviews, donor.averageRating),
      reviews,
    };
  }

  async findByNgo(ngoId: string) {
    const [ngo] = await this.databaseService.client
      .select({
        id: ngos.id,
        organizationName: ngos.organizationName,
        averageRating: ngos.averageRating,
      })
      .from(ngos)
      .where(eq(ngos.id, ngoId))
      .limit(1);

    if (!ngo) {
      throw new NotFoundException('NGO profile not found');
    }

    const reviews = await this.fetchReviewsByTargetColumn(ratingsReviews.targetNgoId, ngoId);
    return {
      ngoId: ngo.id,
      organizationName: ngo.organizationName,
      summary: this.computeSummary(reviews, ngo.averageRating),
      reviews,
    };
  }

  async findByVolunteer(volunteerId: string) {
    const [volunteer] = await this.databaseService.client
      .select({ id: volunteers.id, averageRating: volunteers.averageRating })
      .from(volunteers)
      .where(eq(volunteers.id, volunteerId))
      .limit(1);

    if (!volunteer) {
      throw new NotFoundException('Volunteer profile not found');
    }

    const reviews = await this.fetchReviewsByTargetColumn(
      ratingsReviews.targetVolunteerId,
      volunteerId,
    );
    return {
      volunteerId: volunteer.id,
      summary: this.computeSummary(reviews, volunteer.averageRating),
      reviews,
    };
  }
}
