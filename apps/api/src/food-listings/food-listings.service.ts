import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, ilike, inArray, lt, lte, or, sql } from 'drizzle-orm';
import {
  auditLogs,
  donors,
  findAvailableListingsNearLocation,
  foodImages,
  foodListings,
  parseGeoPoint,
  pickups,
  reservations,
} from '@foodloop/database';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { JobsService } from '../jobs/jobs.service';
import { EventsGateway } from '../notifications/events.gateway';
import { CreateFoodListingDto, UpdateFoodListingDto } from './dto/create-listing.dto';
import { FilterFoodListingsDto } from './dto/filter-listings.dto';

@Injectable()
export class FoodListingsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly eventsGateway: EventsGateway,
    private readonly jobsService: JobsService,
  ) {}

  private async syncExpiredListings() {
    const db = this.databaseService.client;
    const now = new Date();
    const expired = await db
      .update(foodListings)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(and(inArray(foodListings.status, ['AVAILABLE', 'RESERVED']), lte(foodListings.expiryAt, now)))
      .returning({ id: foodListings.id });

    for (const row of expired) {
      this.eventsGateway.emitListingExpired({
        id: row.id,
        status: 'EXPIRED',
        expiredAt: now.toISOString(),
      });
    }
  }

  async findAll(filters?: FilterFoodListingsDto) {
    const db = this.databaseService.client;
    const limit = Math.min(filters?.limit ?? 20, 100);
    const offset = ((filters?.page ?? 1) - 1) * limit;

    await this.syncExpiredListings();

    if (
      (filters?.latitude !== undefined && filters?.longitude === undefined) ||
      (filters?.latitude === undefined && filters?.longitude !== undefined)
    ) {
      throw new BadRequestException('Both latitude and longitude must be provided together');
    }

    if (filters?.latitude !== undefined && filters?.longitude !== undefined) {
      const radiusMeters = (filters.radiusKm ?? 10) * 1000;
      const result = await findAvailableListingsNearLocation(
        { latitude: filters.latitude, longitude: filters.longitude },
        radiusMeters,
        db,
        {
          category: filters.category,
          dietaryTag: filters.dietaryTag,
          search: filters.search,
          expiringSoonHours: filters.expiringSoonHours,
          minRemainingQuantity: filters.minQuantity,
          sortBy: filters.sortBy,
          limit,
          offset,
        },
      );
      const geoRows = (result.rows ?? []) as any[];
      if (geoRows.length === 0) return [];

      const geoListingIds = geoRows.map((r) => r.id);
      const geoImages = await db
        .select()
        .from(foodImages)
        .where(inArray(foodImages.listingId, geoListingIds));

      const imagesByListing = new Map<string, string[]>();
      for (const img of geoImages) {
        const list = imagesByListing.get(img.listingId) || [];
        list.push(img.imageUrl);
        imagesByListing.set(img.listingId, list);
      }

      return geoRows.map((r) => {
        const distanceMeters = parseFloat(r.distance_meters ?? 0);
        return {
          id: r.id,
          donorId: r.donor_id,
          donorName: r.donor_name,
          donorType: r.donor_type,
          donorRating: r.donor_rating,
          title: r.title,
          description: r.description,
          category: r.food_category,
          foodType: r.food_type,
          quantity: parseFloat(r.quantity),
          remainingQuantity: parseFloat(r.remaining_quantity),
          quantityUnit: r.quantity_unit,
          dietaryTags: r.dietary_tags ?? [],
          storageRequirement: r.storage_requirement,
          initialTemperatureCelsius: r.initial_temperature_celsius,
          preparationTime: r.preparation_time,
          availableFrom: r.available_from,
          pickupWindowEnd: r.pickup_window_end,
          expiryAt: r.expiry_at,
          pickupAddress: r.pickup_address,
          storageInstructions: r.storage_instructions,
          allergens: r.allergens ?? [],
          location: parseGeoPoint(r.location_wkt),
          isUrgent: Boolean(r.is_urgent),
          status: 'AVAILABLE',
          distanceMeters,
          distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
          images: imagesByListing.get(r.id) || [],
        };
      });
    }

    const conditions = [];
    if (filters?.category) {
      conditions.push(eq(foodListings.foodCategory, filters.category));
    }
    if (filters?.status) {
      conditions.push(eq(foodListings.status, filters.status));
    }
    if (filters?.availableOnly || filters?.status === 'AVAILABLE') {
      conditions.push(eq(foodListings.status, 'AVAILABLE'));
      conditions.push(gt(foodListings.remainingQuantity, 0));
      conditions.push(gt(foodListings.expiryAt, new Date()));
    }
    if (filters?.city) {
      conditions.push(ilike(foodListings.pickupAddress, `%${filters.city.trim()}%`));
    }
    if (filters?.search) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(foodListings.title, term),
          ilike(foodListings.description, term),
          ilike(donors.businessName, term),
        ),
      );
    }
    if (filters?.dietaryTag) {
      conditions.push(
        sql`${foodListings.dietaryTags} @> ${JSON.stringify([filters.dietaryTag])}::jsonb`,
      );
    }
    if (filters?.minQuantity !== undefined && filters.minQuantity > 0) {
      conditions.push(gte(foodListings.remainingQuantity, filters.minQuantity));
    }
    if (filters?.expiringSoonHours !== undefined && filters.expiringSoonHours > 0) {
      const cutoff = new Date(Date.now() + filters.expiringSoonHours * 3600000);
      conditions.push(and(gt(foodListings.expiryAt, new Date()), lt(foodListings.expiryAt, cutoff)));
    }

    const orderByClause =
      filters?.sortBy === 'expiry'
        ? asc(foodListings.expiryAt)
        : filters?.sortBy === 'quantity'
          ? desc(foodListings.remainingQuantity)
          : desc(foodListings.createdAt);

    const rows = await db
      .select({
        id: foodListings.id,
        donorId: foodListings.donorId,
        donorName: donors.businessName,
        donorType: donors.businessType,
        donorRating: donors.averageRating,
        title: foodListings.title,
        description: foodListings.description,
        category: foodListings.foodCategory,
        foodType: foodListings.foodType,
        quantity: foodListings.quantity,
        remainingQuantity: foodListings.remainingQuantity,
        quantityUnit: foodListings.quantityUnit,
        dietaryTags: foodListings.dietaryTags,
        storageRequirement: foodListings.storageRequirement,
        initialTemperatureCelsius: foodListings.initialTemperatureCelsius,
        preparationTime: foodListings.preparationTime,
        availableFrom: foodListings.availableFrom,
        pickupWindowEnd: foodListings.pickupWindowEnd,
        expiryAt: foodListings.expiryAt,
        pickupAddress: foodListings.pickupAddress,
        location: foodListings.location,
        storageInstructions: foodListings.storageInstructions,
        allergens: foodListings.allergens,
        isUrgent: foodListings.isUrgent,
        status: foodListings.status,
        createdAt: foodListings.createdAt,
        updatedAt: foodListings.updatedAt,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(orderByClause)
      .limit(limit)
      .offset(offset);

    if (rows.length === 0) return [];

    const listingIds = rows.map((r) => r.id);
    const images = await db
      .select()
      .from(foodImages)
      .where(inArray(foodImages.listingId, listingIds));

    const imagesByListing = new Map<string, string[]>();
    for (const img of images) {
      const list = imagesByListing.get(img.listingId) || [];
      list.push(img.imageUrl);
      imagesByListing.set(img.listingId, list);
    }

    return rows.map((row) => ({
      ...row,
      images: imagesByListing.get(row.id) || [],
    }));
  }

  async findOne(id: string) {
    const db = this.databaseService.client;
    await this.syncExpiredListings();
    const [listing] = await db
      .select({
        id: foodListings.id,
        donorId: foodListings.donorId,
        donorName: donors.businessName,
        donorType: donors.businessType,
        donorRating: donors.averageRating,
        donorAddress: donors.address,
        donorDescription: donors.description,
        donorVerificationStatus: donors.verificationStatus,
        donorTotalRescues: donors.totalRescues,
        title: foodListings.title,
        description: foodListings.description,
        category: foodListings.foodCategory,
        foodType: foodListings.foodType,
        quantity: foodListings.quantity,
        remainingQuantity: foodListings.remainingQuantity,
        quantityUnit: foodListings.quantityUnit,
        dietaryTags: foodListings.dietaryTags,
        storageRequirement: foodListings.storageRequirement,
        initialTemperatureCelsius: foodListings.initialTemperatureCelsius,
        preparationTime: foodListings.preparationTime,
        availableFrom: foodListings.availableFrom,
        pickupWindowEnd: foodListings.pickupWindowEnd,
        expiryAt: foodListings.expiryAt,
        pickupAddress: foodListings.pickupAddress,
        location: foodListings.location,
        storageInstructions: foodListings.storageInstructions,
        allergens: foodListings.allergens,
        isUrgent: foodListings.isUrgent,
        status: foodListings.status,
        createdAt: foodListings.createdAt,
        updatedAt: foodListings.updatedAt,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(foodListings.id, id))
      .limit(1);

    if (!listing) {
      throw new NotFoundException(`Food listing with ID "${id}" not found`);
    }

    const images = await db
      .select()
      .from(foodImages)
      .where(eq(foodImages.listingId, id));

    return {
      ...listing,
      images: images.map((img) => img.imageUrl),
    };
  }

  async create(actor: AuthenticatedUser, dto: CreateFoodListingDto) {
    const db = this.databaseService.client;

    const [donor] = await db
      .select()
      .from(donors)
      .where(eq(donors.userId, actor.id))
      .limit(1);

    if (!donor) {
      throw new BadRequestException(
        'Donor organization profile must be created before publishing food listings',
      );
    }

    if (actor.role !== 'ADMIN' && donor.verificationStatus !== 'VERIFIED') {
      throw new ForbiddenException(
        'Donor organization must be verified by an administrator before publishing listings',
      );
    }

    const availableFrom = dto.availableFrom ? new Date(dto.availableFrom) : new Date();
    const expiryAt = new Date(dto.expiresAt);
    if (expiryAt <= availableFrom) {
      throw new BadRequestException('expiresAt must be later than availableFrom');
    }

    const isUrgent = expiryAt.getTime() - Date.now() <= 2 * 60 * 60 * 1000;

    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(foodListings)
        .values({
          donorId: donor.id,
          title: dto.title.trim(),
          description: dto.description.trim(),
          foodCategory: dto.category,
          foodType: dto.foodType?.trim(),
          quantity: dto.quantityValue,
          remainingQuantity: dto.quantityValue,
          quantityUnit: dto.quantityUnit,
          dietaryTags: dto.dietaryTags ?? [],
          storageRequirement: dto.storageRequirement,
          initialTemperatureCelsius: dto.temperatureCelsius,
          preparationTime: dto.preparationTime ? new Date(dto.preparationTime) : undefined,
          availableFrom,
          pickupWindowEnd: dto.pickupWindowEnd ? new Date(dto.pickupWindowEnd) : undefined,
          expiryAt,
          pickupAddress: dto.pickupAddress.trim(),
          location: { latitude: dto.latitude, longitude: dto.longitude },
          storageInstructions: dto.storageInstructions?.trim(),
          allergens: dto.allergens ?? [],
          isUrgent,
          status: 'AVAILABLE',
        })
        .returning();

      if (dto.images && dto.images.length > 0) {
        await tx.insert(foodImages).values(
          dto.images.map((imageUrl, idx) => ({
            listingId: inserted.id,
            imageUrl,
            isPrimary: idx === 0,
          })),
        );
      }

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'LISTING_PUBLISHED',
        entityType: 'food_listings',
        entityId: inserted.id,
        metadata: {
          donorId: donor.id,
          quantity: dto.quantityValue,
          unit: dto.quantityUnit,
          category: dto.category,
        },
      });

      return inserted;
    });

    const fullListing = await this.findOne(created.id);
    this.eventsGateway.emitListingCreated(fullListing);
    await this.jobsService.scheduleListingLifecycleJobs({
      id: fullListing.id,
      title: fullListing.title,
      expiryAt: fullListing.expiryAt,
      location: fullListing.location,
    });
    return fullListing;
  }

  async update(id: string, dto: UpdateFoodListingDto, actor: AuthenticatedUser) {
    const db = this.databaseService.client;
    await this.syncExpiredListings();

    const [existing] = await db
      .select({
        listing: foodListings,
        donorUserId: donors.userId,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(foodListings.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Food listing with ID "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && existing.donorUserId !== actor.id) {
      throw new ForbiddenException('You can only update your own food listings');
    }

    const current = existing.listing;
    if (current.status === 'EXPIRED' || current.expiryAt <= new Date()) {
      throw new ConflictException('Expired food listings cannot be modified or reactivated');
    }

    if (current.status === 'DELIVERED' || current.status === 'CANCELLED') {
      throw new ConflictException(`${current.status.toLowerCase()} food listings cannot be modified`);
    }

    if (
      actor.role !== 'ADMIN' &&
      dto.status !== undefined &&
      dto.status !== current.status &&
      dto.status !== 'CANCELLED'
    ) {
      throw new BadRequestException(
        'Listing status transitions are managed by reservation and pickup workflows',
      );
    }

    // Check if courier pickup has already started
    if (['PICKUP_ASSIGNED', 'PICKED_UP'].includes(current.status)) {
      throw new ConflictException('Cannot modify listing after courier pickup has started');
    }

    const activePickups = await db
      .select({
        pickupStatus: pickups.pickupStatus,
        pickupVerifiedAt: pickups.pickupVerifiedAt,
      })
      .from(pickups)
      .innerJoin(reservations, eq(pickups.reservationId, reservations.id))
      .where(and(eq(reservations.listingId, id), sql`${reservations.status} != 'CANCELLED'`));

    const pickupStarted = activePickups.some(
      (p) =>
        p.pickupVerifiedAt !== null ||
        ['EN_ROUTE', 'IN_INSPECTION', 'COMPLETED'].includes(p.pickupStatus),
    );
    if (pickupStarted) {
      throw new ConflictException('Cannot modify listing after courier pickup has started');
    }

    const reservedSoFar = Math.max(0, current.quantity - current.remainingQuantity);
    const newQuantity = dto.quantityValue ?? current.quantity;
    if (newQuantity < reservedSoFar) {
      throw new BadRequestException(
        `Available quantity (${newQuantity}) cannot be reduced below already reserved quantity (${reservedSoFar})`,
      );
    }

    const newRemaining = Math.max(0, newQuantity - reservedSoFar);
    if (newRemaining > newQuantity) {
      throw new BadRequestException('Remaining quantity cannot exceed total available quantity');
    }

    const newAvailableFrom = dto.availableFrom ? new Date(dto.availableFrom) : current.availableFrom;
    const newExpiry = dto.expiresAt ? new Date(dto.expiresAt) : current.expiryAt;
    const newPickupWindowEnd =
      dto.pickupWindowEnd !== undefined
        ? dto.pickupWindowEnd
          ? new Date(dto.pickupWindowEnd)
          : null
        : current.pickupWindowEnd;

    if (dto.expiresAt !== undefined && newExpiry <= new Date()) {
      throw new BadRequestException('Expiry time must be in the future');
    }
    if (newExpiry <= newAvailableFrom) {
      throw new BadRequestException('expiresAt must be later than availableFrom');
    }
    if (
      newPickupWindowEnd &&
      (newPickupWindowEnd <= newAvailableFrom || newPickupWindowEnd > newExpiry)
    ) {
      throw new BadRequestException(
        'Pickup window end must be after availableFrom and no later than expiry time',
      );
    }

    const isUrgent = newExpiry.getTime() - Date.now() <= 2 * 60 * 60 * 1000;
    const derivedStatus =
      dto.status !== undefined
        ? dto.status
        : dto.quantityValue !== undefined && ['AVAILABLE', 'RESERVED'].includes(current.status)
          ? newRemaining > 0
            ? 'AVAILABLE'
            : 'RESERVED'
          : current.status;

    await db.transaction(async (tx) => {
      await tx
        .update(foodListings)
        .set({
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.category !== undefined ? { foodCategory: dto.category } : {}),
          ...(dto.foodType !== undefined ? { foodType: dto.foodType.trim() } : {}),
          ...(dto.dietaryTags !== undefined ? { dietaryTags: dto.dietaryTags } : {}),
          ...(dto.storageRequirement !== undefined
            ? { storageRequirement: dto.storageRequirement }
            : {}),
          ...(dto.quantityValue !== undefined
            ? { quantity: newQuantity, remainingQuantity: newRemaining }
            : {}),
          ...(dto.quantityUnit !== undefined ? { quantityUnit: dto.quantityUnit } : {}),
          ...(dto.temperatureCelsius !== undefined
            ? { initialTemperatureCelsius: dto.temperatureCelsius }
            : {}),
          ...(dto.pickupAddress !== undefined
            ? { pickupAddress: dto.pickupAddress.trim() }
            : {}),
          ...(dto.latitude !== undefined && dto.longitude !== undefined
            ? { location: { latitude: dto.latitude, longitude: dto.longitude } }
            : {}),
          ...(dto.storageInstructions !== undefined
            ? { storageInstructions: dto.storageInstructions.trim() }
            : {}),
          ...(dto.allergens !== undefined ? { allergens: dto.allergens } : {}),
          availableFrom: newAvailableFrom,
          pickupWindowEnd: newPickupWindowEnd,
          expiryAt: newExpiry,
          isUrgent,
          status: derivedStatus,
          updatedAt: new Date(),
        })
        .where(eq(foodListings.id, id));

      if (dto.images !== undefined) {
        await tx.delete(foodImages).where(eq(foodImages.listingId, id));
        if (dto.images.length > 0) {
          await tx.insert(foodImages).values(
            dto.images.map((imageUrl, idx) => ({
              listingId: id,
              imageUrl,
              isPrimary: idx === 0,
            })),
          );
        }
      }

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: 'LISTING_UPDATED',
        entityType: 'food_listings',
        entityId: id,
        metadata: {
          updatedFields: Object.keys(dto),
          reservedSoFar,
          newQuantity,
          newRemaining,
        },
      });
    });

    const updated = await this.findOne(id);
    this.eventsGateway.emitListingUpdated(updated);
    if (dto.expiresAt) {
      await this.jobsService.rescheduleListingLifecycleJobs({
        id: updated.id,
        title: updated.title,
        expiryAt: updated.expiryAt,
        location: updated.location,
      });
    }
    return updated;
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const db = this.databaseService.client;

    const [existing] = await db
      .select({
        listing: foodListings,
        donorUserId: donors.userId,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(foodListings.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Food listing with ID "${id}" not found`);
    }

    if (actor.role !== 'ADMIN' && existing.donorUserId !== actor.id) {
      throw new ForbiddenException('You can only delete your own food listings');
    }

    const existingReservations = await db
      .select({ id: reservations.id, status: reservations.status })
      .from(reservations)
      .where(eq(reservations.listingId, id));

    const hasActiveReservations = existingReservations.some(
      (r) => r.status !== 'CANCELLED',
    );
    if (hasActiveReservations) {
      throw new ConflictException(
        'Cannot delete a listing with active or completed reservations; cancel reservations first',
      );
    }

    await db.transaction(async (tx) => {
      if (existingReservations.length > 0) {
        // Preserve audit history when cancelled reservations reference this listing
        await tx
          .update(foodListings)
          .set({ status: 'CANCELLED', remainingQuantity: 0, updatedAt: new Date() })
          .where(eq(foodListings.id, id));
      } else {
        await tx.delete(foodListings).where(eq(foodListings.id, id));
      }

      await tx.insert(auditLogs).values({
        userId: actor.id,
        action: existingReservations.length > 0 ? 'LISTING_CANCELLED' : 'LISTING_DELETED',
        entityType: 'food_listings',
        entityId: id,
        metadata: { hadCancelledReservations: existingReservations.length > 0 },
      });
    });

    await this.jobsService.cancelListingLifecycleJobs(id);

    return {
      deleted: true,
      id,
      softCancelled: existingReservations.length > 0,
    };
  }
}
