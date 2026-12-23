import { sql } from 'drizzle-orm';
import { db, FoodLoopDatabase } from '../client';
import { ngos, donors, foodListings, volunteers, users, assertValidGeoPoint } from '../schema/index';

export interface GeoCoordinate {
  longitude: number;
  latitude: number;
}

export interface DiscoverListingsGeoOptions {
  category?: string;
  dietaryTag?: string;
  search?: string;
  expiringSoonHours?: number;
  minRemainingQuantity?: number;
  sortBy?: 'distance' | 'expiry' | 'quantity';
  limit?: number;
  offset?: number;
}

/**
 * 1. Find verified donors within a specified radius (meters) of a point.
 */
export async function findDonorsWithinRadius(
  centerLocation: GeoCoordinate,
  radiusMeters: number = 10000,
  database: FoodLoopDatabase = db,
) {
  assertValidGeoPoint(centerLocation);
  const query = sql`
    SELECT 
      d.id,
      d.business_name,
      d.business_type,
      d.address,
      d.fssai_license_number,
      d.average_rating,
      d.total_rescues,
      d.verification_status,
      ST_AsText(d.location) as location_wkt,
      ROUND(ST_Distance(
        d.location,
        ST_SetSRID(ST_MakePoint(${centerLocation.longitude}, ${centerLocation.latitude}), 4326)::geography
      )::numeric, 1) as distance_meters
    FROM ${donors} d
    WHERE 
      d.verification_status = 'VERIFIED'
      AND d.location IS NOT NULL
      AND ST_DWithin(
        d.location,
        ST_SetSRID(ST_MakePoint(${centerLocation.longitude}, ${centerLocation.latitude}), 4326)::geography,
        ${radiusMeters}
      )
    ORDER BY distance_meters ASC;
  `;

  return database.execute(query);
}

/**
 * 2. Find verified NGOs within a specified radius (meters) of a food listing location.
 * Uses PostGIS ST_DWithin on geography(Point, 4326).
 */
export async function findNgosWithinRadius(
  listingLocation: GeoCoordinate,
  radiusMeters: number = 10000,
  database: FoodLoopDatabase = db,
) {
  assertValidGeoPoint(listingLocation);
  const query = sql`
    SELECT 
      n.id,
      n.organization_name,
      n.registration_number,
      n.address,
      n.service_radius_km,
      n.ngo_capacity_meals_per_day,
      n.food_requirements,
      n.average_rating,
      n.total_rescues,
      n.verification_status,
      ST_AsText(n.location) as location_wkt,
      ROUND(ST_Distance(
        n.location,
        ST_SetSRID(ST_MakePoint(${listingLocation.longitude}, ${listingLocation.latitude}), 4326)::geography
      )::numeric, 1) as distance_meters
    FROM ${ngos} n
    WHERE 
      n.verification_status = 'VERIFIED'
      AND n.location IS NOT NULL
      AND ST_DWithin(
        n.location,
        ST_SetSRID(ST_MakePoint(${listingLocation.longitude}, ${listingLocation.latitude}), 4326)::geography,
        ${radiusMeters}
      )
    ORDER BY distance_meters ASC;
  `;

  return database.execute(query);
}

/**
 * 3. Calculate geodesic distance in meters between any two geographical coordinates.
 * Uses PostGIS ST_Distance on geography(Point, 4326).
 */
export async function calculateDistance(
  point1: GeoCoordinate,
  point2: GeoCoordinate,
  database: FoodLoopDatabase = db,
): Promise<number> {
  assertValidGeoPoint(point1);
  assertValidGeoPoint(point2);
  const query = sql`
    SELECT ST_Distance(
      ST_SetSRID(ST_MakePoint(${point1.longitude}, ${point1.latitude}), 4326)::geography,
      ST_SetSRID(ST_MakePoint(${point2.longitude}, ${point2.latitude}), 4326)::geography
    ) as distance_meters;
  `;

  const result = await database.execute(query);
  const row = (result.rows && result.rows[0]) as any;
  return row ? parseFloat(row.distance_meters) : 0;
}

/**
 * 4. Radius-based food discovery near an NGO or coordinate.
 * Filters for status = 'AVAILABLE', remaining_quantity > 0, and expiry_at > NOW().
 */
export async function findAvailableListingsNearLocation(
  targetLocation: GeoCoordinate,
  radiusMeters: number = 8000,
  database: FoodLoopDatabase = db,
  options: DiscoverListingsGeoOptions = {},
) {
  assertValidGeoPoint(targetLocation);
  const minQty = options.minRemainingQuantity ?? 0;
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);
  const offset = Math.max(options.offset ?? 0, 0);

  const categoryClause = options.category
    ? sql`AND fl.food_category = ${options.category}`
    : sql``;

  const dietaryClause = options.dietaryTag
    ? sql`AND fl.dietary_tags @> ${JSON.stringify([options.dietaryTag])}::jsonb`
    : sql``;

  const searchClause = options.search
    ? sql`AND (fl.title ILIKE ${`%${options.search.trim()}%`} OR fl.description ILIKE ${`%${options.search.trim()}%`} OR d.business_name ILIKE ${`%${options.search.trim()}%`})`
    : sql``;

  const expiringClause =
    options.expiringSoonHours && options.expiringSoonHours > 0
      ? sql`AND fl.expiry_at <= NOW() + (${options.expiringSoonHours} * INTERVAL '1 hour')`
      : sql``;

  const orderClause =
    options.sortBy === 'expiry'
      ? sql`ORDER BY fl.expiry_at ASC, distance_meters ASC`
      : options.sortBy === 'quantity'
        ? sql`ORDER BY fl.remaining_quantity DESC, distance_meters ASC`
        : sql`ORDER BY distance_meters ASC, fl.expiry_at ASC`;

  const query = sql`
    SELECT 
      fl.id,
      fl.donor_id,
      fl.title,
      fl.description,
      fl.food_category,
      fl.food_type,
      fl.quantity,
      fl.remaining_quantity,
      fl.quantity_unit,
      fl.dietary_tags,
      fl.storage_requirement,
      fl.initial_temperature_celsius,
      fl.preparation_time,
      fl.available_from,
      fl.pickup_window_end,
      fl.expiry_at,
      fl.pickup_address,
      fl.storage_instructions,
      fl.allergens,
      fl.is_urgent,
      ST_AsText(fl.location) as location_wkt,
      d.business_name as donor_name,
      d.business_type as donor_type,
      d.average_rating as donor_rating,
      ROUND(ST_Distance(
        fl.location,
        ST_SetSRID(ST_MakePoint(${targetLocation.longitude}, ${targetLocation.latitude}), 4326)::geography
      )::numeric, 1) as distance_meters
    FROM ${foodListings} fl
    INNER JOIN ${donors} d ON fl.donor_id = d.id
    WHERE 
      fl.status = 'AVAILABLE'
      AND fl.remaining_quantity > ${minQty}
      AND fl.expiry_at > NOW()
      AND fl.location IS NOT NULL
      AND ST_DWithin(
        fl.location,
        ST_SetSRID(ST_MakePoint(${targetLocation.longitude}, ${targetLocation.latitude}), 4326)::geography,
        ${radiusMeters}
      )
      ${categoryClause}
      ${dietaryClause}
      ${searchClause}
      ${expiringClause}
    ${orderClause}
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  return database.execute(query);
}

/**
 * 5. Find available volunteers near a pickup location.
 * Filters for is_available = true and optional thermal_transport_capable = true.
 */
export async function findAvailableVolunteersNearLocation(
  pickupLocation: GeoCoordinate,
  radiusMeters: number = 6000,
  thermalCapableOnly: boolean = false,
  database: FoodLoopDatabase = db,
) {
  assertValidGeoPoint(pickupLocation);
  const query = sql`
    SELECT 
      v.id,
      v.user_id,
      u.name,
      u.phone,
      v.vehicle_type,
      v.thermal_transport_capable,
      v.average_rating,
      v.total_rescues,
      v.last_location_updated_at,
      ST_AsText(v.current_location) as location_wkt,
      ROUND(ST_Distance(
        v.current_location,
        ST_SetSRID(ST_MakePoint(${pickupLocation.longitude}, ${pickupLocation.latitude}), 4326)::geography
      )::numeric, 1) as distance_meters
    FROM ${volunteers} v
    INNER JOIN ${users} u ON v.user_id = u.id
    WHERE 
      v.is_available = true
      AND u.is_active = true
      AND v.current_location IS NOT NULL
      AND (${thermalCapableOnly} = false OR v.thermal_transport_capable = true)
      AND ST_DWithin(
        v.current_location,
        ST_SetSRID(ST_MakePoint(${pickupLocation.longitude}, ${pickupLocation.latitude}), 4326)::geography,
        ${radiusMeters}
      )
    ORDER BY distance_meters ASC, v.average_rating DESC;
  `;

  return database.execute(query);
}
