'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ShieldCheck,
  Building2,
  HeartHandshake,
  Bike,
  Sparkles,
  Thermometer,
  MapPin,
  TrendingUp,
  Droplets,
  TreeDeciduous,
  CheckCircle2,
  ChevronRight,
  AlertCircle,
  PackageOpen,
} from 'lucide-react';
import { PlatformImpactMetrics } from '@foodloop/shared-types';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { getListingImageUrl } from '@/lib/food-formatters';
import {
  ApiFoodListing,
  ApiImpactLedgerItem,
  foodListingsApi,
  impactApi,
} from '@/lib/api-services';

export default function HomePage() {
  const [selectedRoleTab, setSelectedRoleTab] = useState<'donor' | 'ngo' | 'volunteer'>('donor');
  const [activeListingIndex, setActiveListingIndex] = useState(0);

  const [metrics, setMetrics] = useState<PlatformImpactMetrics | null>(null);
  const [listings, setListings] = useState<ApiFoodListing[]>([]);
  const [ledger, setLedger] = useState<ApiImpactLedgerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPublicData() {
      setLoading(true);
      setError(null);
      try {
        const [metricsRes, listingsRes, ledgerRes] = await Promise.all([
          impactApi.getMetrics(),
          foodListingsApi.getAll({ availableOnly: true, limit: 3, sortBy: 'expiry' }),
          impactApi.getLedger(),
        ]);
        if (!active) return;
        setMetrics(metricsRes.data);
        setListings(listingsRes.data || []);
        setLedger((ledgerRes.data || []).slice(0, 3));
      } catch (err: any) {
        if (!active) return;
        setError(err.message || 'Unable to connect to FOODLOOP API.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPublicData();
    return () => {
      active = false;
    };
  }, []);

  const rolePreviews = {
    donor: {
      title: 'Commercial Donors & Hospitality',
      subtitle: 'Turn banquet and kitchen excess into quantified sustainability capital',
      features: [
        'Instant multi-tray listing with automatic temperature & hygiene tagging',
        'Direct automated compliance receipts for corporate ESG & CSR auditing',
        'Good Samaritan Act liability immunity protection built into every dispatch',
        'Zero coordination friction: verified NGOs & couriers arrive at your loading dock',
      ],
      ctaText: 'Publish Surplus Food',
      ctaHref: '/donor/create-listing',
      portalHref: '/donor/dashboard',
      stats: `${metrics?.activeDonorsCount ?? 0} verified kitchens`,
    },
    ngo: {
      title: 'Certified NGOs & Community Shelters',
      subtitle: 'Guaranteed wholesome, temperature-verified nutrition for your beneficiaries',
      features: [
        'Real-time proximity feed of edible, clean food from certified caterers',
        'One-click reservations with guaranteed pickup time slots',
        'Cold-chain & dietary breakdown (vegetarian, halal, allergen-tested)',
        'Zero platform licensing fee for registered nonprofit entities',
      ],
      ctaText: 'Discover Edible Listings',
      ctaHref: '/ngo/discover',
      portalHref: '/ngo/dashboard',
      stats: `${metrics?.verifiedNgosCount ?? 0} verified shelter partners`,
    },
    volunteer: {
      title: 'Volunteer Logistics Corps',
      subtitle: 'Hyperlocal micro-routes connecting donor kitchens to community kitchens',
      features: [
        'Optimized route dispatch based on live geo-location and your availability',
        'Insulated thermal box equipment & digital QR/OTP handoff protocol',
        'Live tracking of your personal CO2 emission offset & meal delivery score',
        'Flexible shifts: spend as little as 30 minutes on your daily commute',
      ],
      ctaText: 'Join Volunteer Corps',
      ctaHref: '/volunteer/tasks',
      portalHref: '/volunteer/dashboard',
      stats: `${metrics?.activeVolunteersCount ?? 0} registered couriers`,
    },
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-forest-950">
      <Navbar />

      <main className="flex-1">
        {/* Editorial Hero Section */}
        <section className="relative overflow-hidden pt-12 pb-20 md:pt-20 md:pb-28 border-b border-cream-300">
          <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-forest-200/40 rounded-full blur-3xl -z-10 pointer-events-none" />
          <div className="absolute bottom-0 right-10 w-[450px] h-[450px] bg-cream-300/60 rounded-full blur-2xl -z-10 pointer-events-none" />

          <div className="container">
            <div className="max-w-4xl mx-auto text-center space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-forest-900/5 border border-forest-900/15 text-forest-900 text-xs font-semibold tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>The Closed-Loop Food Redistribution Engine</span>
              </div>

              <h1 className="font-serif text-4xl sm:text-6xl md:text-7xl font-bold tracking-tight text-forest-950 leading-[1.08]">
                Where surplus banquet food feeds communities,{' '}
                <span className="italic font-normal text-forest-700 underline decoration-emerald-500/40 underline-offset-8">
                  not landfills.
                </span>
              </h1>

              <p className="text-lg sm:text-xl text-forest-900/75 max-w-2xl mx-auto font-normal leading-relaxed">
                FOODLOOP unites hotels, university messes, caterers, and corporate dining with certified
                community shelters through real-time redistribution logistics, temperature safety audits,
                and verifiable carbon accounting.
              </p>

              <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
                <Link href="/register" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto gap-2 text-base px-8 py-6 rounded-xl shadow-md">
                    <span>Initiate Food Rescue</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/how-it-works" className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full sm:w-auto text-base px-7 py-6 rounded-xl border-cream-400 bg-cream-100 hover:bg-cream-200"
                  >
                    Explore Redistribution Protocol
                  </Button>
                </Link>
              </div>

              <div className="pt-8 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs text-forest-900/70 font-medium">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Good Samaritan Act Covered</span>
                </div>
                <div className="flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-emerald-700" />
                  <span>Strict Cold-Chain Verification</span>
                </div>
                <div className="flex items-center gap-2">
                  <TreeDeciduous className="w-4 h-4 text-emerald-700" />
                  <span>Auditable Scope 3 Offsets</span>
                </div>
              </div>
            </div>

            {/* Live Impact Ticker Card */}
            <div className="mt-14 max-w-5xl mx-auto rounded-2xl border border-cream-300 bg-cream-50/90 p-6 sm:p-8 shadow-sm backdrop-blur-sm">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between pb-6 border-b border-cream-200 gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <h3 className="text-sm font-bold uppercase tracking-wider text-forest-900">
                      Live Environmental Ledger
                    </h3>
                  </div>
                  <p className="text-xs text-forest-800/60 mt-0.5">
                    Real-time impact aggregated from verified PostgreSQL rescue records
                  </p>
                </div>
                <Link
                  href="/impact"
                  className="text-xs font-semibold text-forest-800 hover:text-forest-950 flex items-center gap-1 group"
                >
                  <span>Open Full Impact Dashboard</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </div>

              {error && (
                <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-6">
                <div>
                  <p className="text-xs font-medium text-forest-800/70 uppercase tracking-wider">
                    Meals Rescued
                  </p>
                  <p className="font-serif text-3xl sm:text-4xl font-bold text-forest-950 mt-1">
                    {loading ? '...' : (metrics?.totalMealsSaved ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
                    <TrendingUp className="w-3 h-3" />
                    <span>{metrics?.redistributedWeightKg ?? 0} kg diverted</span>
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-forest-800/70 uppercase tracking-wider">
                    CO2 Diverted
                  </p>
                  <p className="font-serif text-3xl sm:text-4xl font-bold text-forest-950 mt-1">
                    {loading ? '...' : `${metrics?.co2OffsetMetricTons ?? 0} MT`}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
                    <TreeDeciduous className="w-3 h-3" />
                    <span>Scope 3 IPCC audit</span>
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-forest-800/70 uppercase tracking-wider">
                    Water Preserved
                  </p>
                  <p className="font-serif text-3xl sm:text-4xl font-bold text-forest-950 mt-1">
                    {loading ? '...' : `${metrics?.waterSavedMegaLiters ?? 0} ML`}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
                    <Droplets className="w-3 h-3" />
                    <span>Agricultural footprint</span>
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-forest-800/70 uppercase tracking-wider">
                    Active Ecosystem
                  </p>
                  <p className="font-serif text-3xl sm:text-4xl font-bold text-forest-950 mt-1">
                    {loading
                      ? '...'
                      : (metrics?.activeDonorsCount ?? 0) +
                        (metrics?.verifiedNgosCount ?? 0) +
                        (metrics?.activeVolunteersCount ?? 0)}
                  </p>
                  <p className="text-[11px] text-forest-800/70 font-medium mt-1">
                    Kitchens, NGOs & Couriers
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Surplus Listings Showcase Section */}
        <section className="py-20 bg-cream-100/60 border-b border-cream-300">
          <div className="container">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
              <div>
                <Badge variant="forest" className="mb-2">
                  Active Dispatch Stream
                </Badge>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-forest-950">
                  Surplus Ready for Immediate Redistribution
                </h2>
                <p className="text-sm text-forest-800/70 mt-1.5 max-w-xl">
                  Prepared excess meals from certified banquet halls and mess facilities available for
                  authorized NGO reservations right now.
                </p>
              </div>

              <Link href="/ngo/discover">
                <Button variant="outline" className="border-cream-400 gap-1.5">
                  <span>Browse All Active Batches</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[0, 1, 2].map((i) => (
                  <Card key={i} className="overflow-hidden animate-pulse">
                    <div className="h-48 bg-cream-300" />
                    <div className="p-6 space-y-3">
                      <div className="h-4 bg-cream-200 rounded w-1/2" />
                      <div className="h-6 bg-cream-300 rounded w-3/4" />
                      <div className="h-10 bg-cream-200 rounded" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : listings.length === 0 ? (
              <Card className="p-10 text-center space-y-3 bg-cream-50">
                <PackageOpen className="w-10 h-10 text-forest-700/50 mx-auto" />
                <h3 className="font-serif text-xl font-bold text-forest-950">
                  No Unclaimed Active Batches Right Now
                </h3>
                <p className="text-xs text-forest-800/70 max-w-md mx-auto">
                  Donors can publish new surplus food from the Donor Console, or NGOs can explore upcoming dispatches.
                </p>
                <div className="pt-2">
                  <Link href="/donor/create-listing">
                    <Button size="sm">Publish Surplus Batch</Button>
                  </Link>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {listings.map((listing, idx) => (
                  <Card
                    key={listing.id}
                    className={`overflow-hidden transition-all duration-300 hover:shadow-lg cursor-pointer ${
                      activeListingIndex === idx ? 'ring-2 ring-forest-800 border-forest-800' : ''
                    }`}
                    onClick={() => setActiveListingIndex(idx)}
                  >
                    <div className="relative h-48 w-full overflow-hidden bg-forest-900">
                      <img
                        src={getListingImageUrl(listing)}
                        alt={listing.title}
                        className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                      />
                      <div className="absolute top-3 left-3 flex gap-2">
                        {listing.donorType && (
                          <Badge variant="forest" className="bg-forest-950/80 backdrop-blur-sm text-cream-100">
                            {listing.donorType.replace('_', ' ')}
                          </Badge>
                        )}
                        <Badge variant="sage" className="bg-emerald-900/80 backdrop-blur-sm text-emerald-200">
                          {listing.category.replace('_', ' ')}
                        </Badge>
                      </div>

                      {listing.initialTemperatureCelsius !== null &&
                        listing.initialTemperatureCelsius !== undefined && (
                          <div className="absolute bottom-3 right-3 bg-forest-950/80 backdrop-blur-sm text-cream-100 text-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 font-medium">
                            <Thermometer className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{listing.initialTemperatureCelsius}°C Monitored</span>
                          </div>
                        )}
                    </div>

                    <CardContent className="p-6 space-y-4">
                      <div>
                        <p className="text-xs font-semibold text-forest-700 uppercase tracking-wide">
                          {listing.donorName}
                        </p>
                        <h3 className="font-serif text-lg font-bold text-forest-950 leading-snug mt-1 line-clamp-2">
                          {listing.title}
                        </h3>
                        <p className="text-xs text-forest-800/70 mt-2 line-clamp-2 leading-relaxed">
                          {listing.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(listing.dietaryTags || []).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md bg-cream-200 text-forest-800 text-[11px] font-medium"
                          >
                            {String(tag).replace('_', ' ')}
                          </span>
                        ))}
                      </div>

                      <div className="border-t border-cream-200 pt-3 flex items-center justify-between text-xs">
                        <div>
                          <span className="text-forest-800/60 block">Remaining Quantity</span>
                          <span className="font-bold text-forest-950 text-sm">
                            {listing.remainingQuantity} {listing.quantityUnit.toLowerCase()}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-forest-800/60 block mb-1">Expiry Countdown</span>
                          <CountdownTimer expiryAt={listing.expiryAt} compact />
                        </div>
                      </div>

                      <div className="pt-2">
                        <Link href={`/ngo/discover/${listing.id}`}>
                          <Button className="w-full justify-center gap-1.5 text-xs font-semibold">
                            <span>Inspect &amp; Reserve</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Interactive Ecosystem Role Matrix */}
        <section className="py-20 border-b border-cream-300">
          <div className="container">
            <div className="max-w-2xl mx-auto text-center space-y-3 mb-12">
              <Badge variant="secondary">Tailored Experience</Badge>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-forest-950">
                Engineered for Every Stakeholder in the Loop
              </h2>
              <p className="text-sm text-forest-900/70 leading-relaxed">
                Whether you produce surplus meals, distribute nourishment to vulnerable populations, or
                coordinate transport, FOODLOOP provides purpose-built tooling.
              </p>

              <div className="inline-flex flex-wrap justify-center p-1 rounded-xl bg-cream-200 border border-cream-300 mt-6 max-w-full">
                <button
                  onClick={() => setSelectedRoleTab('donor')}
                  className={`flex items-center gap-2 px-3 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    selectedRoleTab === 'donor'
                      ? 'bg-forest-900 text-cream-50 shadow-xs'
                      : 'text-forest-900 hover:text-forest-950'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>Donors</span>
                </button>
                <button
                  onClick={() => setSelectedRoleTab('ngo')}
                  className={`flex items-center gap-2 px-3 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    selectedRoleTab === 'ngo'
                      ? 'bg-forest-900 text-cream-50 shadow-xs'
                      : 'text-forest-900 hover:text-forest-950'
                  }`}
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>NGOs</span>
                </button>
                <button
                  onClick={() => setSelectedRoleTab('volunteer')}
                  className={`flex items-center gap-2 px-3 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                    selectedRoleTab === 'volunteer'
                      ? 'bg-forest-900 text-cream-50 shadow-xs'
                      : 'text-forest-900 hover:text-forest-950'
                  }`}
                >
                  <Bike className="w-4 h-4" />
                  <span>Volunteers</span>
                </button>
              </div>
            </div>

            <div className="max-w-4xl mx-auto rounded-3xl border border-cream-300 bg-cream-50 p-8 sm:p-12 shadow-sm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-emerald-700 uppercase tracking-widest">
                      {rolePreviews[selectedRoleTab].stats}
                    </span>
                    <h3 className="font-serif text-2xl sm:text-3xl font-bold text-forest-950 leading-tight">
                      {rolePreviews[selectedRoleTab].title}
                    </h3>
                    <p className="text-sm text-forest-800/80 leading-relaxed">
                      {rolePreviews[selectedRoleTab].subtitle}
                    </p>
                  </div>

                  <ul className="space-y-3">
                    {rolePreviews[selectedRoleTab].features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-3 text-sm text-forest-900/90">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2 flex flex-wrap items-center gap-4">
                    <Link href={rolePreviews[selectedRoleTab].ctaHref}>
                      <Button size="lg" className="shadow-xs">
                        {rolePreviews[selectedRoleTab].ctaText}
                      </Button>
                    </Link>
                    <Link href={rolePreviews[selectedRoleTab].portalHref}>
                      <Button variant="outline" size="lg">
                        Open Portal
                      </Button>
                    </Link>
                  </div>
                </div>

                <div className="bg-cream-200/70 rounded-2xl p-6 border border-cream-300 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-forest-900/60">
                    Recent Verified Rescues (Live DB)
                  </p>
                  {ledger.length === 0 ? (
                    <p className="text-xs text-forest-800/70 py-6 text-center">
                      No completed deliveries recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {ledger.map((rescue) => (
                        <div
                          key={rescue.id}
                          className="p-3.5 rounded-xl bg-cream-50 border border-cream-300 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between font-semibold text-forest-950 gap-2">
                            <span className="truncate">
                              {rescue.donor} &rarr; {rescue.recipient}
                            </span>
                            <span className="text-emerald-700 shrink-0">
                              {rescue.portions} portions
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-forest-800/70 text-[11px]">
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-forest-600" />
                              {rescue.distance} via {rescue.volunteer}
                            </span>
                            <span>{rescue.carbonSaved}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Step Redistribution Protocol Section */}
        <section className="py-20 bg-cream-100/50 border-b border-cream-300">
          <div className="container">
            <div className="max-w-2xl mx-auto text-center space-y-3 mb-16">
              <Badge variant="forest">The Standard</Badge>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-forest-950">
                The Zero-Waste Closed Loop in 4 Steps
              </h2>
              <p className="text-sm text-forest-900/70 leading-relaxed">
                Every batch is tracked end-to-end to ensure safe storage temperature, rapid transfer,
                and immutable audit logs.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {[
                {
                  step: '01',
                  title: 'Publish Surplus',
                  desc: 'Donors log ready-to-dispatch surplus with portion estimates, cooking time, and storage temperature requirements.',
                },
                {
                  step: '02',
                  title: 'Smart Matching & Hold',
                  desc: 'Nearby verified NGOs are notified via algorithm based on dietary fit, beneficiary count, and radius distance.',
                },
                {
                  step: '03',
                  title: 'Insulated Dispatch',
                  desc: 'Trained volunteers or NGO logistics teams claim pickup, verify digital OTP codes, and ensure cold-chain transit.',
                },
                {
                  step: '04',
                  title: 'Verified Impact Audit',
                  desc: 'Platform computes exact diverted kilograms, CO2 offsets, and generates certified reporting for compliance.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-cream-300 bg-cream-50 p-6 space-y-3 relative overflow-hidden group hover:border-forest-700 transition-colors"
                >
                  <span className="font-serif text-4xl font-bold text-cream-400 group-hover:text-emerald-700 transition-colors">
                    {item.step}
                  </span>
                  <h3 className="font-serif text-xl font-bold text-forest-950">{item.title}</h3>
                  <p className="text-xs text-forest-900/75 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA Strip */}
        <section className="py-20 bg-forest-900 text-cream-50 text-center relative overflow-hidden">
          <div className="container max-w-3xl space-y-6 relative z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-800 text-emerald-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ready to Close the Loop?</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight">
              Join the cities turning food surplus into sustainable human nourishment.
            </h2>
            <p className="text-sm sm:text-base text-cream-200/80 max-w-xl mx-auto leading-relaxed">
              Register as a donor, claim verified nonprofit access, or drive zero-emission delivery in your
              neighborhood today.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/register">
                <Button size="lg" className="bg-cream-100 text-forest-950 hover:bg-cream-200 text-base px-8 py-6 rounded-xl font-bold">
                  Create Platform Account
                </Button>
              </Link>
              <Link href="/login">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-cream-300/40 text-cream-100 hover:bg-forest-800 hover:text-white text-base px-8 py-6 rounded-xl"
                >
                  Existing Member Sign In
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
