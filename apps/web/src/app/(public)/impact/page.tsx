'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ImpactAnalyticsResponse } from '@foodloop/shared-types';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Co2OverTimeChart,
  FoodByCategoryChart,
  MealsOverTimeChart,
  MonthlyDonationTrendsChart,
  TopCitiesChart,
  TopDonorsChart,
} from '@/components/charts/ImpactCharts';
import { ApiImpactLedgerItem, impactApi } from '@/lib/api-services';
import {
  AlertCircle,
  Bike,
  Building2,
  CheckCircle2,
  Droplets,
  FileSpreadsheet,
  HeartHandshake,
  PackageCheck,
  RefreshCw,
  Scale,
  ShieldCheck,
  TreeDeciduous,
  Utensils,
} from 'lucide-react';

export default function ImpactPage() {
  const [analytics, setAnalytics] = useState<ImpactAnalyticsResponse | null>(null);
  const [ledger, setLedger] = useState<ApiImpactLedgerItem[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadImpact = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: { city?: string; year?: string } = {};
      if (selectedCity) params.city = selectedCity;
      if (selectedYear) params.year = selectedYear;

      const [analyticsRes, ledgerRes] = await Promise.all([
        impactApi.getAnalytics(params),
        impactApi.getLedger(),
      ]);
      setAnalytics(analyticsRes.data);
      setLedger(ledgerRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load environmental ledger.');
    } finally {
      setLoading(false);
    }
  }, [selectedCity, selectedYear]);

  useEffect(() => {
    loadImpact();
  }, [loadImpact]);

  const metrics = analytics?.overview;
  const methodology = analytics?.methodology;

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-forest-950">
      <Navbar />

      <main className="flex-1 py-14 sm:py-20">
        <div className="container max-w-6xl space-y-12">
          {/* Header & Filters */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <Badge variant="forest">Verified PostgreSQL Ecological Ledger</Badge>
              <h1 className="font-serif text-4xl sm:text-5xl font-bold tracking-tight text-forest-950">
                Real-Time Impact &amp; Carbon Accounting.
              </h1>
              <p className="text-sm sm:text-base text-forest-900/75 leading-relaxed">
                Every statistic below is aggregated directly from verified dual-OTP rescue
                deliveries stored in PostgreSQL—zero estimated projections or static placeholders.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by city"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="h-9 rounded-xl border border-cream-300 bg-cream-100 px-3 text-xs font-medium text-forest-900 focus:outline-none focus:ring-2 focus:ring-forest-700"
              >
                <option value="">All Operating Cities</option>
                {(analytics?.availableCities || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="h-9 rounded-xl border border-cream-300 bg-cream-100 px-3 text-xs font-medium text-forest-900 focus:outline-none focus:ring-2 focus:ring-forest-700"
              >
                <option value="">All Years</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={loadImpact}
                className="gap-1.5 h-9 border-cream-400 bg-cream-100 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
              <Button size="sm" variant="outline" onClick={loadImpact} className="gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </Button>
            </div>
          )}

          {/* TASK 1: Main 7 Headline Statistics + Embedded Water */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  Total Meals Saved
                </span>
                <Utensils className="w-4 h-4 text-forest-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading ? '...' : (metrics?.totalMealsSaved ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-forest-800/70 mt-1.5">Verified portions delivered</p>
            </Card>

            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  Food Rescued (KG)
                </span>
                <Scale className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading ? '...' : `${(metrics?.redistributedWeightKg ?? 0).toLocaleString()} kg`}
              </p>
              <p className="text-[11px] text-forest-800/70 mt-1.5">Edible surplus diverted</p>
            </Card>

            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  CO2 Emissions Avoided
                </span>
                <TreeDeciduous className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading
                  ? '...'
                  : `${(metrics?.totalCo2AvoidedKg ?? Math.round((metrics?.co2OffsetMetricTons ?? 0) * 1000)).toLocaleString()} kg`}
              </p>
              <p className="text-[11px] text-emerald-700 font-medium mt-1.5">
                {metrics?.co2OffsetMetricTons ?? 0} MT CO2e offset
              </p>
            </Card>

            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  Successful Pickups
                </span>
                <PackageCheck className="w-4 h-4 text-forest-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading ? '...' : (metrics?.totalSuccessfulPickups ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-forest-800/70 mt-1.5">Dual-OTP completed handoffs</p>
            </Card>

            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  Active Food Donors
                </span>
                <Building2 className="w-4 h-4 text-forest-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading ? '...' : (metrics?.activeDonorsCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-forest-800/70 mt-1.5">FSSAI-verified kitchens</p>
            </Card>

            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  Active NGOs
                </span>
                <HeartHandshake className="w-4 h-4 text-amber-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading ? '...' : (metrics?.verifiedNgosCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-forest-800/70 mt-1.5">Verified partner shelters</p>
            </Card>

            <Card className="p-5 bg-cream-50 border-cream-300">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-forest-800/60 tracking-wider">
                  Active Volunteers
                </span>
                <Bike className="w-4 h-4 text-forest-700" />
              </div>
              <p className="font-serif text-3xl font-bold text-forest-950">
                {loading ? '...' : (metrics?.activeVolunteersCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-forest-800/70 mt-1.5">Registered rescue couriers</p>
            </Card>

            <Card className="p-5 bg-forest-900 text-cream-50 border-forest-800">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase font-bold text-cream-200/75 tracking-wider">
                  Water Preserved
                </span>
                <Droplets className="w-4 h-4 text-emerald-300" />
              </div>
              <p className="font-serif text-3xl font-bold text-white">
                {loading ? '...' : `${metrics?.waterSavedMegaLiters ?? 0} ML`}
              </p>
              <p className="text-[11px] text-emerald-300 mt-1.5">Embedded irrigation saved</p>
            </Card>
          </div>

          {/* TASK 2: All 6 Recharts Data Visualizations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-forest-950">
                  1. Meals Saved Over Time
                </h2>
                <p className="text-xs text-forest-800/70">
                  Verified meals &amp; mass rescued by delivery verification date
                </p>
              </div>
              <MealsOverTimeChart data={analytics?.mealsOverTime || []} />
            </Card>

            <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-forest-950">
                  2. Food Rescued by Category
                </h2>
                <p className="text-xs text-forest-800/70">
                  Distribution of salvaged surplus mass (kg) across culinary categories
                </p>
              </div>
              <FoodByCategoryChart data={analytics?.foodByCategory || []} />
            </Card>

            <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-forest-950">
                  3. CO2 Avoided Over Time
                </h2>
                <p className="text-xs text-forest-800/70">
                  Daily and cumulative CO2e emissions prevented (kg CO2e)
                </p>
              </div>
              <Co2OverTimeChart data={analytics?.co2OverTime || []} />
            </Card>

            <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-forest-950">
                  4. Monthly Food Donation Trends
                </h2>
                <p className="text-xs text-forest-800/70">
                  Monthly published surplus portions compared against verified rescued meals
                </p>
              </div>
              <MonthlyDonationTrendsChart data={analytics?.monthlyDonationTrends || []} />
            </Card>

            <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-forest-950">
                  5. Top Contributing Donors
                </h2>
                <p className="text-xs text-forest-800/70">
                  Verified kitchens ranked by cumulative meals and weight rescued
                </p>
              </div>
              <TopDonorsChart data={analytics?.topDonors || []} />
            </Card>

            <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div>
                <h2 className="font-serif text-xl font-bold text-forest-950">
                  6. Top Contributing Cities
                </h2>
                <p className="text-xs text-forest-800/70">
                  Regional breakdown of verified meals rescued and CO2e abatement
                </p>
              </div>
              <TopCitiesChart data={analytics?.topCities || []} />
            </Card>
          </div>

          {/* TASK 4: Methodology & Assumptions */}
          <div className="rounded-3xl border border-cream-300 bg-cream-100 p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  <h3 className="font-serif text-2xl font-bold text-forest-950">
                    Carbon &amp; Meal Accounting Methodology ({methodology?.standard || 'IPCC_FOOD_WASTE_V2'})
                  </h3>
                </div>
                <p className="text-xs text-forest-800/75">
                  {methodology?.verificationGate ||
                    'Impact records are created strictly on verified delivery completion.'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={loadImpact}
                className="gap-2 text-xs border-cream-400 bg-cream-50 shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-forest-700" />
                <span>Refresh Live Ledger</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-cream-200">
              <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700">
                  Portion Mass Factor
                </p>
                <p className="font-serif text-xl font-bold text-forest-950">
                  {methodology?.portionWeightKg ?? 0.45} kg / meal
                </p>
                <p className="text-xs text-forest-800/75">
                  Standard 450 g prepared meal benchmark applied to confirmed reservation portions.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700">
                  GHG Abatement Factor
                </p>
                <p className="font-serif text-xl font-bold text-forest-950">
                  {methodology?.co2FactorPerKg ?? 2.5} kg CO2e / kg
                </p>
                <p className="text-xs text-forest-800/75">
                  Composite avoided landfill methane &amp; upstream supply emissions per kg food rescued.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700">
                  Embedded Freshwater
                </p>
                <p className="font-serif text-xl font-bold text-forest-950">
                  {(methodology?.waterLitersPerKg ?? 1200).toLocaleString()} L / kg
                </p>
                <p className="text-xs text-forest-800/75">
                  Conserved agricultural blue &amp; green irrigation footprint per kg food diverted.
                </p>
              </div>
            </div>

            {methodology?.assumptions?.length ? (
              <ul className="space-y-1.5 text-xs text-forest-800/85 list-disc pl-5 pt-2">
                {methodology.assumptions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* Live Verified Rescue Ledger Table */}
          <div className="space-y-4">
            <h3 className="font-serif text-2xl font-bold text-forest-950">
              Live Verified Redistribution Feed
            </h3>
            <div className="rounded-2xl border border-cream-300 bg-cream-50 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-cream-200/70 border-b border-cream-300 text-forest-800 font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Donor Organization</th>
                      <th className="p-4">Shelter Recipient</th>
                      <th className="p-4">Portions</th>
                      <th className="p-4">Weight</th>
                      <th className="p-4">Volunteer Courier</th>
                      <th className="p-4">CO2 Saved</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200 text-forest-900">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-forest-800/60">
                          Loading live impact records...
                        </td>
                      </tr>
                    ) : ledger.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-forest-800/60">
                          No verified rescue records found yet.
                        </td>
                      </tr>
                    ) : (
                      ledger.map((rescue) => (
                        <tr key={rescue.id} className="hover:bg-cream-100/50 transition-colors">
                          <td className="p-4 font-semibold text-forest-950">{rescue.donor}</td>
                          <td className="p-4">{rescue.recipient}</td>
                          <td className="p-4 font-medium">{rescue.portions} portions</td>
                          <td className="p-4 font-mono">{rescue.foodWeightKg} kg</td>
                          <td className="p-4">{rescue.volunteer}</td>
                          <td className="p-4 text-emerald-700 font-semibold">
                            {rescue.carbonSaved}
                          </td>
                          <td className="p-4">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Verified</span>
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
