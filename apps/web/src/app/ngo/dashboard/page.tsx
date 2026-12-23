'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Compass,
  BookmarkCheck,
  Truck,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { ReservationModal } from '@/components/food/ReservationModal';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiFoodListing,
  ApiPickup,
  ApiReservation,
  foodListingsApi,
  impactApi,
  ngosApi,
  pickupsApi,
  reservationsApi,
} from '@/lib/api-services';
import { NgoImpactDashboard } from '@foodloop/shared-types';
import { FoodByCategoryChart, MealsOverTimeChart } from '@/components/charts/ImpactCharts';

export default function NgoDashboardPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<ApiFoodListing[]>([]);
  const [reservations, setReservations] = useState<ApiReservation[]>([]);
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [ngoProfile, setNgoProfile] = useState<any>(null);
  const [ngoImpact, setNgoImpact] = useState<NgoImpactDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalListing, setModalListing] = useState<ApiFoodListing | null>(null);

  const navItems = [
    { label: 'Overview', href: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Discover Food', href: '/ngo/discover', icon: Compass },
    { label: 'Active Reservations', href: '/ngo/reservations', icon: BookmarkCheck },
    { label: 'Pickup Logs', href: '/ngo/pickups', icon: Truck },
  ];

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const ngoId = user.profiles?.ngo?.id;
      const ngoRes = ngoId ? await ngosApi.getById(ngoId).catch(() => ({ data: null })) : { data: null };
      const ngoLat = ngoRes.data?.location?.latitude;
      const ngoLng = ngoRes.data?.location?.longitude;

      const [listingsRes, reservationsRes, pickupsRes, impactRes] = await Promise.all([
        foodListingsApi.getAll(
          ngoLat && ngoLng
            ? { latitude: ngoLat, longitude: ngoLng, radiusKm: ngoRes.data?.serviceRadiusKm || 15, limit: 6 }
            : { availableOnly: true, limit: 6 },
        ),
        reservationsApi.getAll(),
        pickupsApi.getAll(),
        impactApi.getNgoDashboard().catch(() => ({ data: null })),
      ]);

      setNgoProfile(ngoRes.data);
      setListings(listingsRes.data || []);
      setReservations(reservationsRes.data || []);
      setPickups(pickupsRes.data || []);
      setNgoImpact(impactRes.data);
    } catch (err: any) {
      setError(err.message || 'Unable to load NGO dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeReservations = reservations.filter((r) =>
    ['PENDING', 'CONFIRMED', 'ASSIGNED_TO_VOLUNTEER', 'PICKED_UP'].includes(r.status),
  );
  const inTransitCount = pickups.filter((p) => p.pickupStatus === 'EN_ROUTE').length;
  const totalFoodReceivedKg = ngoImpact?.totalFoodReceivedKg ?? 0;
  const mealsDistributed = ngoImpact?.mealsDistributed ?? 0;
  const activeResCount = ngoImpact?.activeReservations ?? activeReservations.length;

  return (
    <DashboardShell
      role="ngo"
      title="Shelter Redistribution Station"
      description="Claim edible food surplus from nearby catering kitchens, track incoming delivery couriers, and record meals served."
      navItems={navItems}
      actions={
        <Link href="/ngo/discover">
          <Button className="gap-2">
            <Compass className="w-4 h-4" />
            <span>Discover Available Surplus</span>
          </Button>
        </Link>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button size="sm" variant="outline" onClick={loadData} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Total Food Received
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : `${totalFoodReceivedKg.toLocaleString()} kg`}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium mt-1">
            {ngoImpact?.completedDeliveries ?? 0} verified deliveries • {ngoImpact?.co2AvoidedKg ?? 0} kg CO2e saved
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Meals Distributed
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : mealsDistributed.toLocaleString()}
          </p>
          <p className="text-[11px] text-forest-800/70 mt-1">
            Verified portions received at shelter
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Active Reservations
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : `${activeResCount} Active`}
          </p>
          <p className="text-[11px] text-amber-700 font-medium mt-1">
            {inTransitCount} courier(s) currently en route
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Verification &amp; Capacity
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {user?.profiles?.ngo?.verificationStatus || 'PENDING'}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>
              Capacity: {ngoProfile?.ngoCapacityMealsPerDay ?? 100} meals/day
            </span>
          </p>
        </Card>
      </div>

      {/* NGO Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 bg-cream-50 border-cream-300 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-forest-950">
              Meals Received &amp; Distributed Trend
            </h2>
            <p className="text-xs text-forest-800/70">
              Verified food deliveries logged across your shelter kitchens
            </p>
          </div>
          <MealsOverTimeChart data={ngoImpact?.receiptTrend || []} />
        </Card>

        <Card className="p-5 bg-cream-50 border-cream-300 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-forest-950">
              Received Surplus by Category
            </h2>
            <p className="text-xs text-forest-800/70">
              Breakdown of rescued kg received by culinary category
            </p>
          </div>
          <FoodByCategoryChart data={ngoImpact?.categoryBreakdown || []} />
        </Card>
      </div>

      {/* Immediate Available Nearby Food */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-forest-950">
              Immediate Food Ready for Reservation
            </h2>
            <p className="text-xs text-forest-800/70">
              Live PostGIS feed of unexpired surplus batches
            </p>
          </div>
          <Link href="/ngo/discover" className="text-xs font-semibold text-forest-800 hover:underline">
            Open Food Discovery Map &rarr;
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <Card key={i} className="p-5 h-56 animate-pulse bg-cream-200/50" />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <Card className="p-8 text-center space-y-2 bg-cream-50">
            <p className="font-serif text-lg font-bold text-forest-950">
              No Available Batches Within Search Radius
            </p>
            <p className="text-xs text-forest-800/70">
              Expand your search radius in the Food Discovery Radar.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {listings.slice(0, 3).map((listing) => (
              <Card key={listing.id} className="p-5 bg-cream-50 border-cream-300 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="forest">
                    {(listing.donorType || listing.category).replace('_', ' ')}
                  </Badge>
                  <CountdownTimer expiryAt={listing.expiryAt} compact />
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-forest-700 uppercase tracking-wider">
                    {listing.donorName}
                  </p>
                  <Link href={`/ngo/discover/${listing.id}`}>
                    <h3 className="font-serif text-lg font-bold text-forest-950 line-clamp-1 mt-0.5 hover:underline">
                      {listing.title}
                    </h3>
                  </Link>
                </div>

                <div className="p-2.5 rounded-xl bg-cream-100 border border-cream-200 text-xs flex items-center justify-between">
                  <span className="text-forest-800/70">Remaining:</span>
                  <span className="font-bold text-forest-950">
                    {listing.remainingQuantity} {listing.quantityUnit.toLowerCase()}
                  </span>
                </div>

                <Button
                  onClick={() => setModalListing(listing)}
                  className="w-full justify-center text-xs gap-1.5"
                >
                  <span>Claim for Shelter</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ReservationModal
        listing={modalListing}
        open={Boolean(modalListing)}
        onClose={() => setModalListing(null)}
        onReserved={() => loadData()}
      />
    </DashboardShell>
  );
}
