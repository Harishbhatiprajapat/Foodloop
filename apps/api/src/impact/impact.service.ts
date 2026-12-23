import { Injectable } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import {
  auditLogs,
  donors,
  foodListings,
  impactRecords,
  ngos,
  pickups,
  reservations,
  users,
  volunteers,
} from '@foodloop/database';
import {
  AdminImpactDashboard,
  DonorImpactDashboard,
  ImpactAnalyticsResponse,
  ImpactCategoryBreakdown,
  ImpactMethodology,
  ImpactTimeSeriesPoint,
  NgoImpactDashboard,
  PlatformImpactMetrics,
  TopCityContribution,
  VolunteerImpactDashboard,
} from '@foodloop/shared-types';
import { AuthenticatedUser } from '../common';
import { DatabaseService } from '../database/database.service';
import { ImpactQueryDto } from './dto/impact-query.dto';

const IMPACT_METHODOLOGY: ImpactMethodology = {
  portionWeightKg: 0.45,
  co2FactorPerKg: 2.5,
  waterLitersPerKg: 1200,
  standard: 'IPCC_FOOD_WASTE_V2',
  verificationGate:
    'Impact records are inserted strictly inside the atomic PostgreSQL transaction of PickupsService.verifyDelivery once the dual OTP handoff completes.',
  assumptions: [
    'Standard cooked meal portion mass is modeled at 0.45 kg per serving (450 g nutritional benchmark).',
    'Diverted edible food avoids 2.5 kg CO2e per kg via prevented anaerobic landfill methane and displaced upstream food production emissions (IPCC/WRAP composite factor).',
    'Agricultural embedded freshwater conservation is modeled at 1,200 liters per kg of redistributed prepared/fresh food.',
    'Unclaimed, expired, cancelled, or in-transit listings never generate impact records; metrics strictly reflect verified deliveries.',
  ],
};

function formatCategoryLabel(category: string): string {
  return category
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function formatShortDate(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function extractCityFromAddress(address?: string | null): string {
  if (!address) return 'Jaipur';
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    // Handle patterns like "..., Jaipur, Rajasthan 302005" or "Sector 4, Jaipur"
    const reversed = [...parts].reverse();
    for (const token of reversed) {
      const cleaned = token.replace(/\b\d{5,6}\b/g, '').trim();
      if (
        cleaned &&
        !/^(rajasthan|india|karnataka|maharashtra|delhi|gujarat|state)$/i.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }
  return parts[0] || 'Jaipur';
}

@Injectable()
export class ImpactService {
  constructor(private readonly databaseService: DatabaseService) {}

  private buildImpactFilterSql(query?: ImpactQueryDto) {
    const clauses: any[] = [];
    if (query?.city?.trim()) {
      const term = `%${query.city.trim()}%`;
      clauses.push(sql`fl.pickup_address ILIKE ${term}`);
    }
    if (query?.year && /^\d{4}$/.test(query.year.trim())) {
      const yr = Number(query.year.trim());
      clauses.push(sql`EXTRACT(YEAR FROM ir.recorded_at) = ${yr}`);
    }
    return clauses.length > 0 ? sql`WHERE ${sql.join(clauses, sql` AND `)}` : sql``;
  }

  async getOverviewMetrics(query?: ImpactQueryDto): Promise<PlatformImpactMetrics> {
    const db = this.databaseService.client;
    const whereClause = this.buildImpactFilterSql(query);
    const hasFilter = Boolean(query?.city?.trim() || query?.year?.trim());

    const res = await db.execute(sql`
      SELECT
        COALESCE(SUM(ir.meals_saved), 0)::int AS total_meals_saved,
        COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS total_weight_kg,
        COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS total_co2_kg,
        COALESCE(SUM(ir.water_saved_liters), 0)::double precision AS total_water_liters,
        COUNT(DISTINCT p.id) FILTER (
          WHERE p.pickup_status = 'COMPLETED' AND p.delivery_verified_at IS NOT NULL
        )::int AS filtered_pickups,
        (SELECT COUNT(*)::int FROM ${pickups} WHERE pickup_status = 'COMPLETED' AND delivery_verified_at IS NOT NULL) AS all_successful_pickups,
        (SELECT COUNT(*)::int FROM ${donors} WHERE verification_status = 'VERIFIED') AS active_donors,
        (SELECT COUNT(*)::int FROM ${ngos} WHERE verification_status = 'VERIFIED') AS verified_ngos,
        (SELECT COUNT(*)::int FROM ${volunteers}) AS active_volunteers
      FROM ${impactRecords} ir
      INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
      LEFT JOIN ${pickups} p ON ir.reservation_id = p.reservation_id
      ${whereClause};
    `);

    const row = (res.rows?.[0] || {}) as any;
    const totalCo2Kg = Math.round(parseFloat(row.total_co2_kg ?? 0) * 10) / 10;
    const totalWaterLiters = parseFloat(row.total_water_liters ?? 0);

    return {
      totalMealsSaved: Number(row.total_meals_saved ?? 0),
      co2OffsetMetricTons: Math.round((totalCo2Kg / 1000) * 100) / 100,
      totalCo2AvoidedKg: totalCo2Kg,
      totalSuccessfulPickups: hasFilter
        ? Number(row.filtered_pickups ?? 0)
        : Number(row.all_successful_pickups ?? 0),
      waterSavedMegaLiters: Math.round((totalWaterLiters / 1_000_000) * 1000) / 1000,
      activeDonorsCount: Number(row.active_donors ?? 0),
      verifiedNgosCount: Number(row.verified_ngos ?? 0),
      activeVolunteersCount: Number(row.active_volunteers ?? 0),
      redistributedWeightKg: Math.round(parseFloat(row.total_weight_kg ?? 0) * 10) / 10,
    };
  }

  async getAnalytics(query?: ImpactQueryDto): Promise<ImpactAnalyticsResponse> {
    const db = this.databaseService.client;
    const overview = await this.getOverviewMetrics(query);
    const whereClause = this.buildImpactFilterSql(query);

    const listingWhereClauses: any[] = [];
    if (query?.city?.trim()) {
      listingWhereClauses.push(sql`fl.pickup_address ILIKE ${`%${query.city.trim()}%`}`);
    }
    if (query?.year && /^\d{4}$/.test(query.year.trim())) {
      listingWhereClauses.push(sql`EXTRACT(YEAR FROM fl.created_at) = ${Number(query.year.trim())}`);
    }
    const listingWhere =
      listingWhereClauses.length > 0
        ? sql`WHERE ${sql.join(listingWhereClauses, sql` AND `)}`
        : sql``;

    const [dailyRes, categoryRes, monthlyListingsRes, monthlyRescuesRes, topDonorsRes, cityRawRes] =
      await Promise.all([
        db.execute(sql`
          SELECT
            TO_CHAR(DATE(ir.recorded_at), 'YYYY-MM-DD') AS day_key,
            COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
            COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
            COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS co2_kg,
            COALESCE(SUM(ir.water_saved_liters), 0)::double precision AS water_liters,
            COUNT(*)::int AS pickups_count
          FROM ${impactRecords} ir
          INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
          ${whereClause}
          GROUP BY DATE(ir.recorded_at)
          ORDER BY DATE(ir.recorded_at) ASC;
        `),
        db.execute(sql`
          SELECT
            fl.food_category AS category,
            COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
            COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
            COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS co2_kg,
            COUNT(DISTINCT ir.listing_id)::int AS listings_count
          FROM ${impactRecords} ir
          INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
          ${whereClause}
          GROUP BY fl.food_category
          ORDER BY meals_saved DESC;
        `),
        db.execute(sql`
          SELECT
            TO_CHAR(DATE_TRUNC('month', fl.created_at), 'YYYY-MM') AS month_key,
            TO_CHAR(DATE_TRUNC('month', fl.created_at), 'Mon YYYY') AS month_label,
            COUNT(*)::int AS listings_published,
            COALESCE(SUM(fl.quantity), 0)::double precision AS portions_published
          FROM ${foodListings} fl
          ${listingWhere}
          GROUP BY DATE_TRUNC('month', fl.created_at)
          ORDER BY DATE_TRUNC('month', fl.created_at) ASC;
        `),
        db.execute(sql`
          SELECT
            TO_CHAR(DATE_TRUNC('month', ir.recorded_at), 'YYYY-MM') AS month_key,
            TO_CHAR(DATE_TRUNC('month', ir.recorded_at), 'Mon YYYY') AS month_label,
            COALESCE(SUM(ir.meals_saved), 0)::int AS meals_rescued,
            COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_rescued_kg
          FROM ${impactRecords} ir
          INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
          ${whereClause}
          GROUP BY DATE_TRUNC('month', ir.recorded_at)
          ORDER BY DATE_TRUNC('month', ir.recorded_at) ASC;
        `),
        db.execute(sql`
          SELECT
            d.id AS donor_id,
            d.business_name,
            d.business_type,
            COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
            COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
            COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS co2_kg,
            COUNT(ir.id)::int AS rescues_count
          FROM ${impactRecords} ir
          INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
          INNER JOIN ${donors} d ON fl.donor_id = d.id
          ${whereClause}
          GROUP BY d.id, d.business_name, d.business_type
          ORDER BY meals_saved DESC
          LIMIT 6;
        `),
        db.execute(sql`
          SELECT
            fl.pickup_address,
            d.address AS donor_address,
            ir.meals_saved,
            ir.food_weight_kg,
            ir.estimated_co2_avoided_kg
          FROM ${impactRecords} ir
          INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
          INNER JOIN ${donors} d ON fl.donor_id = d.id
          ${whereClause};
        `),
      ]);

    const dailyRows = (dailyRes.rows ?? []) as any[];
    const mealsOverTime: ImpactTimeSeriesPoint[] = dailyRows.map((r) => ({
      date: r.day_key,
      label: formatShortDate(r.day_key),
      mealsSaved: Number(r.meals_saved ?? 0),
      weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
      pickupsCount: Number(r.pickups_count ?? 0),
    }));

    let cumulativeCo2 = 0;
    const co2OverTime = dailyRows.map((r) => {
      const dailyCo2 = Math.round(parseFloat(r.co2_kg ?? 0) * 10) / 10;
      cumulativeCo2 = Math.round((cumulativeCo2 + dailyCo2) * 10) / 10;
      return {
        date: r.day_key,
        label: formatShortDate(r.day_key),
        co2AvoidedKg: dailyCo2,
        cumulativeCo2Kg: cumulativeCo2,
        waterSavedLiters: Math.round(parseFloat(r.water_liters ?? 0)),
      };
    });

    const foodByCategory: ImpactCategoryBreakdown[] = ((categoryRes.rows ?? []) as any[]).map(
      (r) => ({
        category: r.category,
        label: formatCategoryLabel(r.category),
        mealsSaved: Number(r.meals_saved ?? 0),
        weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
        co2AvoidedKg: Math.round(parseFloat(r.co2_kg ?? 0) * 10) / 10,
        listingsCount: Number(r.listings_count ?? 0),
      }),
    );

    const monthMap = new Map<
      string,
      {
        monthKey: string;
        label: string;
        listingsPublished: number;
        portionsPublished: number;
        mealsRescued: number;
        weightRescuedKg: number;
      }
    >();
    for (const r of (monthlyListingsRes.rows ?? []) as any[]) {
      monthMap.set(r.month_key, {
        monthKey: r.month_key,
        label: String(r.month_label).trim(),
        listingsPublished: Number(r.listings_published ?? 0),
        portionsPublished: Math.round(parseFloat(r.portions_published ?? 0)),
        mealsRescued: 0,
        weightRescuedKg: 0,
      });
    }
    for (const r of (monthlyRescuesRes.rows ?? []) as any[]) {
      const existing = monthMap.get(r.month_key) ?? {
        monthKey: r.month_key,
        label: String(r.month_label).trim(),
        listingsPublished: 0,
        portionsPublished: 0,
        mealsRescued: 0,
        weightRescuedKg: 0,
      };
      existing.mealsRescued = Number(r.meals_rescued ?? 0);
      existing.weightRescuedKg = Math.round(parseFloat(r.weight_rescued_kg ?? 0) * 10) / 10;
      monthMap.set(r.month_key, existing);
    }
    const monthlyDonationTrends = Array.from(monthMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey),
    );

    const topDonors = ((topDonorsRes.rows ?? []) as any[]).map((r) => ({
      donorId: r.donor_id,
      businessName: String(r.business_name).replace(/\s*\(Demo\)$/i, ''),
      businessType: formatCategoryLabel(r.business_type),
      mealsSaved: Number(r.meals_saved ?? 0),
      weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
      co2AvoidedKg: Math.round(parseFloat(r.co2_kg ?? 0) * 10) / 10,
      rescuesCount: Number(r.rescues_count ?? 0),
    }));

    const cityBuckets = new Map<string, TopCityContribution>();
    for (const r of (cityRawRes.rows ?? []) as any[]) {
      const city = extractCityFromAddress(r.pickup_address || r.donor_address);
      const curr = cityBuckets.get(city) ?? {
        city,
        mealsSaved: 0,
        weightKg: 0,
        co2AvoidedKg: 0,
        rescuesCount: 0,
      };
      curr.mealsSaved += Number(r.meals_saved ?? 0);
      curr.weightKg = Math.round((curr.weightKg + parseFloat(r.food_weight_kg ?? 0)) * 10) / 10;
      curr.co2AvoidedKg =
        Math.round((curr.co2AvoidedKg + parseFloat(r.estimated_co2_avoided_kg ?? 0)) * 10) / 10;
      curr.rescuesCount += 1;
      cityBuckets.set(city, curr);
    }
    const topCities = Array.from(cityBuckets.values()).sort((a, b) => b.mealsSaved - a.mealsSaved);

    const allAddressesRes = await db.select({ addr: foodListings.pickupAddress }).from(foodListings);
    const availableCities = Array.from(
      new Set(allAddressesRes.map((a) => extractCityFromAddress(a.addr)).filter(Boolean)),
    ).sort();

    return {
      overview,
      mealsOverTime,
      foodByCategory,
      co2OverTime,
      monthlyDonationTrends,
      topDonors,
      topCities,
      availableCities,
      methodology: IMPACT_METHODOLOGY,
    };
  }

  async getDonorRoleMetrics(actor: AuthenticatedUser): Promise<DonorImpactDashboard> {
    const db = this.databaseService.client;
    const [donor] = await db
      .select({ id: donors.id })
      .from(donors)
      .where(eq(donors.userId, actor.id))
      .limit(1);

    if (!donor) {
      return {
        totalFoodDonatedKg: 0,
        totalPortionsPublished: 0,
        totalMealsSaved: 0,
        successfulDonations: 0,
        co2AvoidedKg: 0,
        historyTrend: [],
        categoryBreakdown: [],
      };
    }

    const [summaryRes, publishedRes, trendRes, categoryRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COALESCE(SUM(ir.meals_saved), 0)::int AS total_meals_saved,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS total_weight_kg,
          COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS total_co2_kg,
          COUNT(ir.id)::int AS successful_donations
        FROM ${impactRecords} ir
        INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
        WHERE fl.donor_id = ${donor.id};
      `),
      db.execute(sql`
        SELECT COALESCE(SUM(quantity), 0)::double precision AS total_portions
        FROM ${foodListings}
        WHERE donor_id = ${donor.id};
      `),
      db.execute(sql`
        SELECT
          TO_CHAR(DATE(ir.recorded_at), 'YYYY-MM-DD') AS day_key,
          COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
          COUNT(*)::int AS pickups_count
        FROM ${impactRecords} ir
        INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
        WHERE fl.donor_id = ${donor.id}
        GROUP BY DATE(ir.recorded_at)
        ORDER BY DATE(ir.recorded_at) ASC;
      `),
      db.execute(sql`
        SELECT
          fl.food_category AS category,
          COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
          COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS co2_kg,
          COUNT(DISTINCT ir.listing_id)::int AS listings_count
        FROM ${impactRecords} ir
        INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
        WHERE fl.donor_id = ${donor.id}
        GROUP BY fl.food_category
        ORDER BY meals_saved DESC;
      `),
    ]);

    const s = (summaryRes.rows?.[0] || {}) as any;
    const p = (publishedRes.rows?.[0] || {}) as any;

    return {
      totalFoodDonatedKg: Math.round(parseFloat(s.total_weight_kg ?? 0) * 10) / 10,
      totalPortionsPublished: Math.round(parseFloat(p.total_portions ?? 0)),
      totalMealsSaved: Number(s.total_meals_saved ?? 0),
      successfulDonations: Number(s.successful_donations ?? 0),
      co2AvoidedKg: Math.round(parseFloat(s.total_co2_kg ?? 0) * 10) / 10,
      historyTrend: ((trendRes.rows ?? []) as any[]).map((r) => ({
        date: r.day_key,
        label: formatShortDate(r.day_key),
        mealsSaved: Number(r.meals_saved ?? 0),
        weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
        pickupsCount: Number(r.pickups_count ?? 0),
      })),
      categoryBreakdown: ((categoryRes.rows ?? []) as any[]).map((r) => ({
        category: r.category,
        label: formatCategoryLabel(r.category),
        mealsSaved: Number(r.meals_saved ?? 0),
        weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
        co2AvoidedKg: Math.round(parseFloat(r.co2_kg ?? 0) * 10) / 10,
        listingsCount: Number(r.listings_count ?? 0),
      })),
    };
  }

  async getNgoRoleMetrics(actor: AuthenticatedUser): Promise<NgoImpactDashboard> {
    const db = this.databaseService.client;
    const [ngo] = await db
      .select({ id: ngos.id })
      .from(ngos)
      .where(eq(ngos.userId, actor.id))
      .limit(1);

    if (!ngo) {
      return {
        totalFoodReceivedKg: 0,
        mealsDistributed: 0,
        activeReservations: 0,
        completedDeliveries: 0,
        co2AvoidedKg: 0,
        receiptTrend: [],
        categoryBreakdown: [],
      };
    }

    const [summaryRes, activeRes, trendRes, categoryRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COALESCE(SUM(ir.meals_saved), 0)::int AS meals_distributed,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS total_weight_kg,
          COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS total_co2_kg,
          COUNT(ir.id)::int AS completed_deliveries
        FROM ${impactRecords} ir
        INNER JOIN ${reservations} r ON ir.reservation_id = r.id
        WHERE r.ngo_id = ${ngo.id};
      `),
      db.execute(sql`
        SELECT COUNT(*)::int AS active_count
        FROM ${reservations}
        WHERE ngo_id = ${ngo.id}
          AND status IN ('PENDING', 'CONFIRMED', 'ASSIGNED_TO_VOLUNTEER', 'PICKED_UP');
      `),
      db.execute(sql`
        SELECT
          TO_CHAR(DATE(ir.recorded_at), 'YYYY-MM-DD') AS day_key,
          COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
          COUNT(*)::int AS pickups_count
        FROM ${impactRecords} ir
        INNER JOIN ${reservations} r ON ir.reservation_id = r.id
        WHERE r.ngo_id = ${ngo.id}
        GROUP BY DATE(ir.recorded_at)
        ORDER BY DATE(ir.recorded_at) ASC;
      `),
      db.execute(sql`
        SELECT
          fl.food_category AS category,
          COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
          COALESCE(SUM(ir.estimated_co2_avoided_kg), 0)::double precision AS co2_kg,
          COUNT(DISTINCT ir.listing_id)::int AS listings_count
        FROM ${impactRecords} ir
        INNER JOIN ${reservations} r ON ir.reservation_id = r.id
        INNER JOIN ${foodListings} fl ON ir.listing_id = fl.id
        WHERE r.ngo_id = ${ngo.id}
        GROUP BY fl.food_category
        ORDER BY meals_saved DESC;
      `),
    ]);

    const s = (summaryRes.rows?.[0] || {}) as any;
    const a = (activeRes.rows?.[0] || {}) as any;

    return {
      totalFoodReceivedKg: Math.round(parseFloat(s.total_weight_kg ?? 0) * 10) / 10,
      mealsDistributed: Number(s.meals_distributed ?? 0),
      activeReservations: Number(a.active_count ?? 0),
      completedDeliveries: Number(s.completed_deliveries ?? 0),
      co2AvoidedKg: Math.round(parseFloat(s.total_co2_kg ?? 0) * 10) / 10,
      receiptTrend: ((trendRes.rows ?? []) as any[]).map((r) => ({
        date: r.day_key,
        label: formatShortDate(r.day_key),
        mealsSaved: Number(r.meals_saved ?? 0),
        weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
        pickupsCount: Number(r.pickups_count ?? 0),
      })),
      categoryBreakdown: ((categoryRes.rows ?? []) as any[]).map((r) => ({
        category: r.category,
        label: formatCategoryLabel(r.category),
        mealsSaved: Number(r.meals_saved ?? 0),
        weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
        co2AvoidedKg: Math.round(parseFloat(r.co2_kg ?? 0) * 10) / 10,
        listingsCount: Number(r.listings_count ?? 0),
      })),
    };
  }

  async getVolunteerRoleMetrics(actor: AuthenticatedUser): Promise<VolunteerImpactDashboard> {
    const db = this.databaseService.client;
    const [vol] = await db
      .select({ id: volunteers.id })
      .from(volunteers)
      .where(eq(volunteers.userId, actor.id))
      .limit(1);

    if (!vol) {
      return {
        totalDeliveries: 0,
        totalDistanceCoveredKm: 0,
        successfulPickups: 0,
        totalMealsDelivered: 0,
        co2AvoidedKg: 0,
        deliveryTrend: [],
      };
    }

    const [summaryRes, trendRes] = await Promise.all([
      db.execute(sql`
        SELECT
          COUNT(p.id) FILTER (WHERE p.pickup_status = 'COMPLETED' AND p.delivery_verified_at IS NOT NULL)::int AS total_deliveries,
          COUNT(p.id) FILTER (WHERE p.pickup_verified_at IS NOT NULL)::int AS successful_pickups,
          COALESCE(SUM(COALESCE(p.estimated_distance_km, 0)) FILTER (WHERE p.pickup_status = 'COMPLETED'), 0)::double precision AS total_distance_km,
          COALESCE(SUM(COALESCE(ir.meals_saved, 0)), 0)::int AS total_meals_delivered,
          COALESCE(SUM(COALESCE(ir.estimated_co2_avoided_kg, 0)), 0)::double precision AS total_co2_kg
        FROM ${pickups} p
        LEFT JOIN ${impactRecords} ir ON ir.reservation_id = p.reservation_id
        WHERE p.volunteer_id = ${vol.id};
      `),
      db.execute(sql`
        SELECT
          TO_CHAR(DATE(COALESCE(p.completed_at, p.updated_at)), 'YYYY-MM-DD') AS day_key,
          COUNT(p.id)::int AS deliveries,
          COALESCE(SUM(COALESCE(p.estimated_distance_km, 0)), 0)::double precision AS distance_km,
          COALESCE(SUM(COALESCE(ir.meals_saved, 0)), 0)::int AS meals_delivered
        FROM ${pickups} p
        LEFT JOIN ${impactRecords} ir ON ir.reservation_id = p.reservation_id
        WHERE p.volunteer_id = ${vol.id} AND p.pickup_status = 'COMPLETED'
        GROUP BY DATE(COALESCE(p.completed_at, p.updated_at))
        ORDER BY DATE(COALESCE(p.completed_at, p.updated_at)) ASC;
      `),
    ]);

    const s = (summaryRes.rows?.[0] || {}) as any;

    return {
      totalDeliveries: Number(s.total_deliveries ?? 0),
      totalDistanceCoveredKm: Math.round(parseFloat(s.total_distance_km ?? 0) * 10) / 10,
      successfulPickups: Number(s.successful_pickups ?? 0),
      totalMealsDelivered: Number(s.total_meals_delivered ?? 0),
      co2AvoidedKg: Math.round(parseFloat(s.total_co2_kg ?? 0) * 10) / 10,
      deliveryTrend: ((trendRes.rows ?? []) as any[]).map((r) => ({
        date: r.day_key,
        label: formatShortDate(r.day_key),
        deliveries: Number(r.deliveries ?? 0),
        distanceKm: Math.round(parseFloat(r.distance_km ?? 0) * 10) / 10,
        mealsDelivered: Number(r.meals_delivered ?? 0),
      })),
    };
  }

  async getAdminRoleMetrics(): Promise<AdminImpactDashboard> {
    const db = this.databaseService.client;
    const [overview, countsRes, growthRes, trendRes, activityRes] = await Promise.all([
      this.getOverviewMetrics(),
      db.execute(sql`
        SELECT
          (SELECT COUNT(*)::int FROM ${users}) AS total_users,
          (SELECT COUNT(*)::int FROM ${foodListings}) AS total_listings,
          (SELECT COUNT(*)::int FROM ${reservations}) AS total_reservations;
      `),
      db.execute(sql`
        SELECT
          TO_CHAR(DATE(u.created_at), 'YYYY-MM-DD') AS day_key,
          COUNT(*) FILTER (WHERE u.role = 'DONOR')::int AS donors_count,
          COUNT(*) FILTER (WHERE u.role = 'NGO')::int AS ngos_count,
          COUNT(*) FILTER (WHERE u.role = 'VOLUNTEER')::int AS volunteers_count,
          COUNT(*)::int AS total_new
        FROM ${users} u
        GROUP BY DATE(u.created_at)
        ORDER BY DATE(u.created_at) ASC;
      `),
      db.execute(sql`
        SELECT
          TO_CHAR(DATE(ir.recorded_at), 'YYYY-MM-DD') AS day_key,
          COALESCE(SUM(ir.meals_saved), 0)::int AS meals_saved,
          COALESCE(SUM(ir.food_weight_kg), 0)::double precision AS weight_kg,
          COUNT(*)::int AS pickups_count
        FROM ${impactRecords} ir
        GROUP BY DATE(ir.recorded_at)
        ORDER BY DATE(ir.recorded_at) ASC;
      `),
      db
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          entityType: auditLogs.entityType,
          userEmail: users.email,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(users, eq(auditLogs.userId, users.id))
        .orderBy(desc(auditLogs.createdAt))
        .limit(12),
    ]);

    const c = (countsRes.rows?.[0] || {}) as any;
    let cumulative = 0;
    const userGrowth = ((growthRes.rows ?? []) as any[]).map((r) => {
      const totalNew = Number(r.total_new ?? 0);
      cumulative += totalNew;
      return {
        date: r.day_key,
        label: formatShortDate(r.day_key),
        donors: Number(r.donors_count ?? 0),
        ngos: Number(r.ngos_count ?? 0),
        volunteers: Number(r.volunteers_count ?? 0),
        totalNewUsers: totalNew,
        cumulativeUsers: cumulative,
      };
    });

    return {
      platformStats: {
        ...overview,
        totalUsers: Number(c.total_users ?? 0),
        totalListings: Number(c.total_listings ?? 0),
        totalReservations: Number(c.total_reservations ?? 0),
      },
      userGrowth,
      foodRescueTrends: ((trendRes.rows ?? []) as any[]).map((r) => ({
        date: r.day_key,
        label: formatShortDate(r.day_key),
        mealsSaved: Number(r.meals_saved ?? 0),
        weightKg: Math.round(parseFloat(r.weight_kg ?? 0) * 10) / 10,
        pickupsCount: Number(r.pickups_count ?? 0),
      })),
      recentActivity: activityRes.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entityType,
        userEmail: a.userEmail,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  async getRecentRescueLedger() {
    const db = this.databaseService.client;

    const rows = await db
      .select({
        id: impactRecords.id,
        donor: donors.businessName,
        recipient: ngos.organizationName,
        portions: impactRecords.mealsSaved,
        foodWeightKg: impactRecords.foodWeightKg,
        co2AvoidedKg: impactRecords.estimatedCo2AvoidedKg,
        waterSavedLiters: impactRecords.waterSavedLiters,
        distanceKm: pickups.estimatedDistanceKm,
        volunteer: users.name,
        recordedAt: impactRecords.recordedAt,
      })
      .from(impactRecords)
      .innerJoin(foodListings, eq(impactRecords.listingId, foodListings.id))
      .innerJoin(donors, eq(foodListings.donorId, donors.id))
      .innerJoin(reservations, eq(impactRecords.reservationId, reservations.id))
      .innerJoin(ngos, eq(reservations.ngoId, ngos.id))
      .leftJoin(pickups, eq(reservations.id, pickups.reservationId))
      .leftJoin(volunteers, eq(pickups.volunteerId, volunteers.id))
      .leftJoin(users, eq(volunteers.userId, users.id))
      .orderBy(desc(impactRecords.recordedAt))
      .limit(20);

    return rows.map((r) => ({
      id: r.id,
      donor: r.donor,
      recipient: r.recipient,
      portions: r.portions,
      foodWeightKg: r.foodWeightKg,
      distance: r.distanceKm !== null && r.distanceKm !== undefined ? `${r.distanceKm} km` : 'Local',
      volunteer: r.volunteer ?? 'Verified Courier',
      recordedAt: r.recordedAt.toISOString(),
      carbonSaved: `${r.co2AvoidedKg} kg CO2e`,
      waterSavedLiters: r.waterSavedLiters,
    }));
  }
}
