'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  PlusCircle,
  PackageOpen,
  History,
  TrendingUp,
  CheckCircle2,
  Thermometer,
  ArrowRight,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiFoodListing,
  ApiPickup,
  ApiReservation,
  donorsApi,
  foodListingsApi,
  impactApi,
  pickupsApi,
  reservationsApi,
} from '@/lib/api-services';
import { DonorImpactDashboard } from '@foodloop/shared-types';
import { FoodByCategoryChart, MealsOverTimeChart } from '@/components/charts/ImpactCharts';

export default function DonorDashboardPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<ApiFoodListing[]>([]);
  const [reservations, setReservations] = useState<ApiReservation[]>([]);
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [donorProfile, setDonorProfile] = useState<any>(null);
  const [donorImpact, setDonorImpact] = useState<DonorImpactDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/donor/dashboard', icon: LayoutDashboard },
    { label: 'Create Listing', href: '/donor/create-listing', icon: PlusCircle },
    { label: 'Active Listings', href: '/donor/listings', icon: PackageOpen },
    { label: 'Rescue History', href: '/donor/history', icon: History },
  ];

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const donorId = user.profiles?.donor?.id;
      const [allListingsRes, resRes, pickupsRes, donorRes, impactRes] = await Promise.all([
        foodListingsApi.getAll({ limit: 50 }),
        reservationsApi.getAll(),
        pickupsApi.getAll(),
        donorId ? donorsApi.getById(donorId).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
        impactApi.getDonorDashboard().catch(() => ({ data: null })),
      ]);

      const ownListings = donorId
        ? (allListingsRes.data || []).filter((l) => l.donorId === donorId)
        : allListingsRes.data || [];

      setListings(ownListings);
      setReservations(resRes.data || []);
      setPickups(pickupsRes.data || []);
      setDonorProfile(donorRes.data);
      setDonorImpact(impactRes.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load donor dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeListings = listings.filter((l) =>
    ['AVAILABLE', 'RESERVED', 'PICKUP_ASSIGNED', 'PICKED_UP'].includes(l.status),
  );
  const totalFoodDonatedKg = donorImpact?.totalFoodDonatedKg ?? 0;
  const totalMealsSaved = donorImpact?.totalMealsSaved ?? 0;
  const successfulDonations = donorImpact?.successfulDonations ?? 0;
  const co2AvoidedKg = donorImpact?.co2AvoidedKg ?? 0;
  const activePickupsCount = pickups.filter((p) => p.pickupStatus !== 'COMPLETED').length;

  return (
    <DashboardShell
      role="donor"
      title="Commercial Kitchen Console"
      description="Monitor surplus food redistribution, track active NGO claims, and review automated cold-chain logs."
      navItems={navItems}
      actions={
        <Link href="/donor/create-listing">
          <Button className="gap-2 shadow-xs">
            <PlusCircle className="w-4 h-4" />
            <span>Publish New Batch</span>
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
            Total Food Donated
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : `${totalFoodDonatedKg.toLocaleString()} kg`}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" />
            <span>{donorImpact?.totalPortionsPublished ?? 0} portions published</span>
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Total Meals Saved
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : totalMealsSaved.toLocaleString()}
          </p>
          <p className="text-[11px] text-forest-800/70 mt-1">
            {co2AvoidedKg} kg CO2e prevented
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Successful Donations
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : successfulDonations}
          </p>
          <p className="text-[11px] text-amber-700 font-medium mt-1">
            {activeListings.length} active batches • {activePickupsCount} handoffs active
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Station Rating &amp; History
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : donorProfile?.averageRating ? `${Number(donorProfile.averageRating).toFixed(1)} / 5` : 'Verified'}
          </p>
          <Link href="/donor/history" className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 mt-1 hover:underline">
            <CheckCircle2 className="w-3 h-3" />
            <span>View {reservations.length} Donation History Logs &rarr;</span>
          </Link>
        </Card>
      </div>

      {/* Donor Impact Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 bg-cream-50 border-cream-300 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-forest-950">
              Verified Meals Rescued Over Time
            </h2>
            <p className="text-xs text-forest-800/70">
              PostgreSQL impact ledger from your completed NGO deliveries
            </p>
          </div>
          <MealsOverTimeChart data={donorImpact?.historyTrend || []} />
        </Card>

        <Card className="p-5 bg-cream-50 border-cream-300 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-forest-950">
              Donations Rescued by Food Category
            </h2>
            <p className="text-xs text-forest-800/70">
              Verified surplus weight (kg) redistributed across categories
            </p>
          </div>
          <FoodByCategoryChart data={donorImpact?.categoryBreakdown || []} />
        </Card>
      </div>

      {/* Active Listings */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold text-forest-950">
            Active Redistribution Batches
          </h2>
          <Link href="/donor/listings" className="text-xs font-semibold text-forest-800 hover:underline">
            View All ({listings.length}) &rarr;
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((i) => (
              <Card key={i} className="p-5 h-44 animate-pulse bg-cream-200/50" />
            ))}
          </div>
        ) : activeListings.length === 0 ? (
          <Card className="p-8 text-center space-y-3 bg-cream-50">
            <PackageOpen className="w-8 h-8 text-forest-700/50 mx-auto" />
            <p className="font-serif text-lg font-bold text-forest-950">
              No Active Surplus Batches Published
            </p>
            <p className="text-xs text-forest-800/70">
              Publish excess prepared meals or bakery items to alert nearby verified shelters.
            </p>
            <Link href="/donor/create-listing">
              <Button size="sm">Publish First Batch</Button>
            </Link>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeListings.slice(0, 4).map((item) => (
              <Card key={item.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant="forest">{item.category.replace('_', ' ')}</Badge>
                    <h3 className="font-bold text-forest-950 mt-2 text-base">{item.title}</h3>
                  </div>
                  <Badge variant={item.status === 'AVAILABLE' ? 'sage' : 'urgent'}>
                    {item.status}
                  </Badge>
                </div>

                <p className="text-xs text-forest-800/80 line-clamp-2 leading-relaxed">
                  {item.description}
                </p>

                <div className="flex items-center justify-between text-xs pt-3 border-t border-cream-200">
                  <div className="flex items-center gap-2 text-forest-800">
                    <Thermometer className="w-3.5 h-3.5 text-forest-600" />
                    <span>
                      {item.initialTemperatureCelsius !== null &&
                      item.initialTemperatureCelsius !== undefined
                        ? `${item.initialTemperatureCelsius}°C Core`
                        : item.storageRequirement.replace('_', ' ')}
                    </span>
                    <span className="text-forest-800/50">•</span>
                    <span className="font-semibold">
                      {item.remainingQuantity}/{item.quantity} {item.quantityUnit.toLowerCase()}
                    </span>
                  </div>
                  <CountdownTimer expiryAt={item.expiryAt} compact />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Quick Action Banner */}
      <div className="rounded-2xl border border-cream-300 bg-cream-50 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-lg font-bold text-forest-950">
            Post-Banquet Kitchen Wrap?
          </h3>
          <p className="text-xs text-forest-800/70 mt-0.5">
            Logging excess food takes less than 90 seconds and instantly alerts nearby shelters via PostGIS.
          </p>
        </div>
        <Link href="/donor/create-listing">
          <Button className="shrink-0 gap-2">
            <span>Open Listing Form</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>
    </DashboardShell>
  );
}
