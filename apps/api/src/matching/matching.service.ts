import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt } from 'drizzle-orm';
import {
  donors,
  findAvailableListingsNearLocation,
  findAvailableVolunteersNearLocation,
  findNgosWithinRadius,
  foodListings,
  parseGeoPoint,
  reservations,
} from '@foodloop/database';
import { DatabaseService } from '../database/database.service';
import { MatchRequestDto } from './dto/match-request.dto';

@Injectable()
export class MatchingService {
  constructor(private readonly databaseService: DatabaseService) {}

  private scoreDonorNgoMatch(params: {
    distanceMeters: number;
    serviceRadiusKm: number;
    remainingQuantity: number;
    ngoCapacity: number;
    foodCategory: string;
    dietaryTags: string[];
    ngoRequirements: string[];
    expiryAt: Date;
  }) {
    const distanceKm = params.distanceMeters / 1000;
    const maxRadius = Math.max(params.serviceRadiusKm || 10, 1);
    const distanceScore = Math.max(0, 40 * (1 - distanceKm / maxRadius));

    const reqs = new Set((params.ngoRequirements || []).map((r) => String(r).toUpperCase()));
    const categoryMatch = reqs.size === 0 || reqs.has(String(params.foodCategory).toUpperCase());
    const dietaryMatch =
      reqs.size === 0 ||
      (params.dietaryTags || []).some((tag) => reqs.has(String(tag).toUpperCase()));
    const dietaryScore = categoryMatch && dietaryMatch ? 25 : categoryMatch || dietaryMatch ? 18 : 5;

    const capacityRatio = params.remainingQuantity / Math.max(params.ngoCapacity || 100, 1);
    const capacityScore = capacityRatio <= 1 ? 20 : Math.max(0, 20 - (capacityRatio - 1) * 15);

    const hoursToExpiry = Math.max(0, (params.expiryAt.getTime() - Date.now()) / 3600000);
    const urgencyScore = hoursToExpiry <= 2 ? 15 : hoursToExpiry <= 6 ? 12 : 8;

    return Math.min(100, Math.round(distanceScore + dietaryScore + capacityScore + urgencyScore));
  }

  async findOptimalMatches(dto: MatchRequestDto) {
    const db = this.databaseService.client;
    const radiusMeters = (dto.radiusKm ?? 10) * 1000;

    let listings: any[];
    if (dto.latitude !== undefined && dto.longitude !== undefined) {
      const geoRes = await findAvailableListingsNearLocation(
        { latitude: dto.latitude, longitude: dto.longitude },
        radiusMeters,
        db,
        { sortBy: 'expiry', limit: 20 },
      );
      listings = (geoRes.rows ?? []) as any[];
    } else {
      listings = await db
        .select({
          id: foodListings.id,
          donor_id: foodListings.donorId,
          donor_name: donors.businessName,
          title: foodListings.title,
          food_category: foodListings.foodCategory,
          dietary_tags: foodListings.dietaryTags,
          storage_requirement: foodListings.storageRequirement,
          remaining_quantity: foodListings.remainingQuantity,
          expiry_at: foodListings.expiryAt,
          location: foodListings.location,
        })
        .from(foodListings)
        .innerJoin(donors, eq(foodListings.donorId, donors.id))
        .where(and(eq(foodListings.status, 'AVAILABLE'), gt(foodListings.expiryAt, new Date())))
        .limit(20);
    }

    const recommendations: any[] = [];
    for (const l of listings) {
      const parsedLoc = l.location
        ? parseGeoPoint(l.location)
        : l.location_wkt
          ? parseGeoPoint(l.location_wkt)
          : null;
      const loc =
        parsedLoc && (parsedLoc.latitude !== 0 || parsedLoc.longitude !== 0) ? parsedLoc : null;
      if (!loc) continue;

      const ngosRes = await findNgosWithinRadius(loc, radiusMeters, db);
      const matchedNgos = (ngosRes.rows ?? []) as any[];
      if (matchedNgos.length === 0) continue;

      const scored = matchedNgos
        .map((ngo) => {
          const score = this.scoreDonorNgoMatch({
            distanceMeters: parseFloat(ngo.distance_meters),
            serviceRadiusKm: parseFloat(ngo.service_radius_km ?? 10),
            remainingQuantity: parseFloat(l.remaining_quantity ?? 0),
            ngoCapacity: parseInt(ngo.ngo_capacity_meals_per_day ?? 100, 10),
            foodCategory: l.food_category,
            dietaryTags: Array.isArray(l.dietary_tags) ? l.dietary_tags : [],
            ngoRequirements: Array.isArray(ngo.food_requirements) ? ngo.food_requirements : [],
            expiryAt: new Date(l.expiry_at),
          });
          return { ngo, score };
        })
        .sort((a, b) => b.score - a.score);

      const best = scored[0];
      recommendations.push({
        listingId: l.id,
        listingTitle: l.title,
        donorName: l.donor_name,
        foodCategory: l.food_category,
        dietaryTags: Array.isArray(l.dietary_tags) ? l.dietary_tags : [],
        storageRequirement: l.storage_requirement,
        remainingQuantity: parseFloat(l.remaining_quantity),
        expiresAt: new Date(l.expiry_at).toISOString(),
        recommendedNgoId: best.ngo.id,
        recommendedNgoName: best.ngo.organization_name,
        distanceKm: Math.round((parseFloat(best.ngo.distance_meters) / 1000) * 100) / 100,
        compatibilityScore: best.score,
      });
    }

    return recommendations.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
  }

  async matchNgosForListing(listingId: string, radiusKm = 15) {
    const db = this.databaseService.client;

    const [listing] = await db
      .select({
        listing: foodListings,
        donorName: donors.businessName,
      })
      .from(foodListings)
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(foodListings.id, listingId))
      .limit(1);

    if (!listing) {
      throw new NotFoundException(`Food listing "${listingId}" not found`);
    }

    if (!listing.listing.location) {
      return [];
    }

    const ngosRes = await findNgosWithinRadius(listing.listing.location, radiusKm * 1000, db);
    const rows = (ngosRes.rows ?? []) as any[];

    return rows
      .map((ngo) => {
        const distanceMeters = parseFloat(ngo.distance_meters);
        const compatibilityScore = this.scoreDonorNgoMatch({
          distanceMeters,
          serviceRadiusKm: parseFloat(ngo.service_radius_km ?? 10),
          remainingQuantity: listing.listing.remainingQuantity,
          ngoCapacity: parseInt(ngo.ngo_capacity_meals_per_day ?? 100, 10),
          foodCategory: listing.listing.foodCategory,
          dietaryTags: Array.isArray(listing.listing.dietaryTags)
            ? (listing.listing.dietaryTags as string[])
            : [],
          ngoRequirements: Array.isArray(ngo.food_requirements) ? ngo.food_requirements : [],
          expiryAt: listing.listing.expiryAt,
        });

        return {
          ngoId: ngo.id,
          organizationName: ngo.organization_name,
          distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
          serviceRadiusKm: ngo.service_radius_km,
          capacityMealsPerDay: ngo.ngo_capacity_meals_per_day,
          foodRequirements: ngo.food_requirements,
          compatibilityScore,
        };
      })
      .sort((a, b) => b.compatibilityScore - a.compatibilityScore);
  }

  async matchVolunteersForReservation(reservationId: string, radiusKm = 10) {
    const db = this.databaseService.client;

    const [resRow] = await db
      .select({
        reservation: reservations,
        listing: foodListings,
        donorLocation: donors.location,
      })
      .from(reservations)
      .innerJoin(foodListings, eq(reservations.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .where(eq(reservations.id, reservationId))
      .limit(1);

    if (!resRow) {
      throw new NotFoundException(`Reservation "${reservationId}" not found`);
    }

    const pickupPoint = resRow.listing.location || resRow.donorLocation;
    if (!pickupPoint) {
      return [];
    }

    const requiresThermal = ['HOT_HOLDING', 'REFRIGERATED', 'FROZEN'].includes(
      resRow.listing.storageRequirement,
    );

    const volRes = await findAvailableVolunteersNearLocation(
      pickupPoint,
      radiusKm * 1000,
      requiresThermal,
      db,
    );

    return ((volRes.rows ?? []) as any[])
      .map((v) => {
        const distanceKm = Math.round((parseFloat(v.distance_meters) / 1000) * 100) / 100;
        const distanceScore = Math.max(0, 60 * (1 - distanceKm / Math.max(radiusKm, 1)));
        const ratingScore = ((parseFloat(v.average_rating ?? 5) || 5) / 5) * 25;
        const thermalScore = !requiresThermal || v.thermal_transport_capable ? 15 : 0;
        return {
          volunteerId: v.id,
          userId: v.user_id,
          name: v.name,
          phone: v.phone,
          vehicleType: v.vehicle_type,
          thermalTransportCapable: v.thermal_transport_capable,
          averageRating: v.average_rating,
          distanceKm,
          requiresThermalTransport: requiresThermal,
          compatibilityScore: Math.min(100, Math.round(distanceScore + ratingScore + thermalScore)),
        };
      })
      .sort((a, b) => b.compatibilityScore - a.compatibilityScore);
  }
}
