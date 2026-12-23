'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  LayoutDashboard,
  Compass,
  BookmarkCheck,
  Truck,
  ArrowLeft,
  MapPin,
  Thermometer,
  Clock,
  ShieldAlert,
  Utensils,
  Star,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { ReservationModal } from '@/components/food/ReservationModal';
import { ListingDetailMap } from '@/components/maps/ListingDetailMap';
import { ReviewsSection } from '@/components/reviews/ReviewsSection';
import {
  formatStorageLabel,
  getListingImageUrl,
  isVegetarianListing,
} from '@/lib/food-formatters';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiComputedRoutesResponse,
  ApiFoodListing,
  ApiRatingsListResponse,
  foodListingsApi,
  matchingApi,
  ngosApi,
  ratingsApi,
} from '@/lib/api-services';

export default function FoodListingDetailPage() {
  const params = useParams<{ id: string }>();
  const listingId = params?.id;
  const { user } = useAuth();

  const [listing, setListing] = useState<(ApiFoodListing & Record<string, any>) | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [donorReviews, setDonorReviews] = useState<ApiRatingsListResponse | null>(null);
  const [listingReviews, setListingReviews] = useState<ApiRatingsListResponse | null>(null);
  const [reviewScope, setReviewScope] = useState<'donor' | 'listing'>('donor');
  const [ngoPoint, setNgoPoint] = useState<{ latitude: number; longitude: number; label: string } | null>(
    null,
  );
  const [routeData, setRouteData] = useState<ApiComputedRoutesResponse | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const navItems = [
    { label: 'Overview', href: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Discover Food', href: '/ngo/discover', icon: Compass },
    { label: 'Active Reservations', href: '/ngo/reservations', icon: BookmarkCheck },
    { label: 'Pickup Logs', href: '/ngo/pickups', icon: Truck },
  ];

  const loadDetail = useCallback(async () => {
    if (!listingId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await foodListingsApi.getById(listingId);
      setListing(res.data);
      setActiveImageIndex(0);

      if (res.data?.donorId) {
        ratingsApi
          .getByDonor(res.data.donorId)
          .then((r) => setDonorReviews(r.data))
          .catch(() => setDonorReviews(null));
      }
      if (res.data?.id) {
        ratingsApi
          .getByListing(res.data.id)
          .then((r) => setListingReviews(r.data))
          .catch(() => setListingReviews(null));
      }

      const ngoId = user?.profiles?.ngo?.id;
      let deliveryPoint = {
        latitude: 26.911,
        longitude: 75.801,
        label: 'Asha Community Shelter, Jaipur',
      };
      if (ngoId) {
        const ngoRes = await ngosApi.getById(ngoId).catch(() => ({ data: null }));
        if (ngoRes.data?.location?.latitude && ngoRes.data?.location?.longitude) {
          deliveryPoint = {
            latitude: ngoRes.data.location.latitude,
            longitude: ngoRes.data.location.longitude,
            label: ngoRes.data.organizationName || ngoRes.data.address,
          };
        }
      }
      setNgoPoint(deliveryPoint);

      if (res.data?.location) {
        setRouteLoading(true);
        matchingApi
          .computeRoutes({
            pickupPoint: {
              latitude: res.data.location.latitude,
              longitude: res.data.location.longitude,
            },
            deliveryPoint: {
              latitude: deliveryPoint.latitude,
              longitude: deliveryPoint.longitude,
            },
            travelMode: 'TWO_WHEELER',
          })
          .then((r) => setRouteData(r.data))
          .catch(() => setRouteData(null))
          .finally(() => setRouteLoading(false));
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load food listing details.');
    } finally {
      setLoading(false);
    }
  }, [listingId, user?.profiles?.ngo?.id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const isExpired = listing ? new Date(listing.expiryAt).getTime() <= Date.now() : false;
  const canReserve =
    Boolean(listing) &&
    !isExpired &&
    ['AVAILABLE', 'RESERVED'].includes(listing!.status) &&
    listing!.remainingQuantity > 0;

  return (
    <DashboardShell
      role="ngo"
      title={listing?.title || 'Food Listing Details'}
      description={
        listing
          ? `Prepared by ${listing.donorName} • ${listing.pickupAddress}`
          : 'Full nutritional, cold-chain, allergen, and route details'
      }
      navItems={navItems}
      actions={
        <Link href="/ngo/discover">
          <Button variant="outline" size="sm" className="gap-1.5 border-cream-400 bg-cream-50">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Discovery</span>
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
          <Button size="sm" variant="outline" onClick={loadDetail} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 h-96 animate-pulse bg-cream-200/50" />
          <Card className="h-96 animate-pulse bg-cream-200/50" />
        </div>
      ) : listing ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Media, Description, Safety & Map */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="overflow-hidden bg-cream-50 border-cream-300">
              <div className="relative h-64 sm:h-80 w-full bg-forest-900">
                <img
                  src={listing.images?.[activeImageIndex] || getListingImageUrl(listing)}
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                  <Badge className="bg-forest-950/85 text-cream-50">
                    {listing.category.replace('_', ' ')}
                  </Badge>
                  <Badge
                    variant={isVegetarianListing(listing) ? 'forest' : 'urgent'}
                    className="backdrop-blur-sm"
                  >
                    {isVegetarianListing(listing) ? 'Vegetarian' : 'Non-Vegetarian'}
                  </Badge>
                  <Badge variant="sage">{listing.status}</Badge>
                </div>
                <div className="absolute bottom-4 right-4">
                  <CountdownTimer expiryAt={listing.expiryAt} />
                </div>
              </div>

              {Array.isArray(listing.images) && listing.images.length > 1 && (
                <div className="flex items-center gap-2 p-3 border-b border-cream-200 bg-cream-100/70 overflow-x-auto">
                  {listing.images.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`relative w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                        idx === activeImageIndex
                          ? 'border-forest-900 scale-105'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imgUrl}
                        alt={`${listing.title} photo ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="p-6 space-y-5">
                <div className="space-y-2">
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold text-forest-950">
                    {listing.title}
                  </h2>
                  <p className="text-sm text-forest-800/85 leading-relaxed">
                    {listing.description}
                  </p>
                </div>

                {/* Dietary & Allergen Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-cream-200 text-xs">
                  <div className="p-4 rounded-xl bg-cream-100 border border-cream-200 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-forest-800/60 block">
                      Dietary Profile
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(listing.dietaryTags || []).length > 0 ? (
                        listing.dietaryTags.map((tag) => (
                          <Badge key={tag} variant="forest">
                            {String(tag).replace('_', ' ')}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-forest-800/70">Standard kitchen preparation</span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-terracotta-50/70 border border-terracotta-200 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-terracotta-800 flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Allergen Declaration</span>
                    </span>
                    <p className="font-semibold text-terracotta-950">
                      {Array.isArray(listing.allergens) && listing.allergens.length > 0
                        ? listing.allergens.join(', ')
                        : 'No major allergens declared'}
                    </p>
                  </div>
                </div>

                {/* Storage & Preparation */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-cream-100 border border-cream-200">
                    <span className="text-[10px] font-bold uppercase text-forest-800/60 block">
                      Storage Requirement
                    </span>
                    <p className="font-semibold text-forest-950 mt-1 flex items-center gap-1.5">
                      <Thermometer className="w-4 h-4 text-emerald-700" />
                      <span>{formatStorageLabel(listing.storageRequirement)}</span>
                    </p>
                    {listing.initialTemperatureCelsius !== null &&
                      listing.initialTemperatureCelsius !== undefined && (
                        <p className="text-[11px] font-mono text-emerald-800 mt-0.5">
                          Measured: {listing.initialTemperatureCelsius}°C
                        </p>
                      )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-cream-100 border border-cream-200">
                    <span className="text-[10px] font-bold uppercase text-forest-800/60 block">
                      Preparation &amp; Expiry
                    </span>
                    <p className="font-semibold text-forest-950 mt-1 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-forest-700" />
                      <span>
                        {listing.preparationTime
                          ? new Date(listing.preparationTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Prepared Today'}
                      </span>
                    </p>
                    <p className="text-[11px] text-forest-800/70 mt-0.5">
                      Expires: {new Date(listing.expiryAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-cream-100 border border-cream-200">
                    <span className="text-[10px] font-bold uppercase text-forest-800/60 block">
                      Available / Remaining
                    </span>
                    <p className="font-bold text-lg text-forest-950 mt-0.5 flex items-center gap-1.5">
                      <Utensils className="w-4 h-4 text-emerald-700" />
                      <span>
                        {listing.remainingQuantity} / {listing.quantity}{' '}
                        {listing.quantityUnit.toLowerCase()}
                      </span>
                    </p>
                  </div>
                </div>

                {listing.storageInstructions && (
                  <div className="p-4 rounded-xl bg-cream-100 border border-cream-200 text-xs">
                    <span className="text-[10px] font-bold uppercase text-forest-800/60 block mb-1">
                      Handling &amp; Packaging Instructions
                    </span>
                    <p className="text-forest-900 leading-relaxed">
                      {listing.storageInstructions}
                    </p>
                  </div>
                )}
              </div>
            </Card>

            {/* Map Location & Route Card */}
            {listing.location && (
              <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
                <div>
                  <h3 className="font-serif text-xl font-bold text-forest-950">
                    Pickup Location &amp; Route Telemetry
                  </h3>
                  <p className="text-xs text-forest-800/75 mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-forest-700" />
                    <span>{listing.pickupAddress}</span>
                  </p>
                </div>

                <ListingDetailMap
                  pickupPoint={{
                    latitude: listing.location.latitude,
                    longitude: listing.location.longitude,
                    label: listing.pickupAddress,
                  }}
                  deliveryPoint={ngoPoint}
                  routeData={routeData}
                  routeLoading={routeLoading}
                />
              </Card>
            )}

            {/* Verified Donor & Listing Reviews Card */}
            <ReviewsSection
              title="Verified Rescue Reviews"
              subtitle={
                reviewScope === 'listing'
                  ? 'Verified feedback recorded specifically for reservations from this food batch.'
                  : 'Post-delivery feedback submitted by NGOs and volunteers for this commercial kitchen.'
              }
              data={reviewScope === 'listing' ? listingReviews : donorReviews}
              emptyText={
                reviewScope === 'listing'
                  ? 'No completed reservation reviews recorded for this batch yet.'
                  : 'No verified post-delivery reviews recorded for this donor yet.'
              }
              headerActions={
                <div className="inline-flex rounded-lg border border-cream-300 bg-cream-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setReviewScope('donor')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      reviewScope === 'donor'
                        ? 'bg-forest-900 text-cream-50'
                        : 'text-forest-800 hover:bg-cream-200'
                    }`}
                  >
                    Donor ({donorReviews?.summary.totalReviews ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewScope('listing')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      reviewScope === 'listing'
                        ? 'bg-forest-900 text-cream-50'
                        : 'text-forest-800 hover:bg-cream-200'
                    }`}
                  >
                    This Listing ({listingReviews?.summary.totalReviews ?? 0})
                  </button>
                </div>
              }
            />
          </div>

          {/* Right Column: Donor Details & Reservation CTA */}
          <div className="space-y-6">
            <Card className="p-6 bg-cream-50 border-cream-300 space-y-5 sticky top-24">
              <div className="space-y-2 border-b border-cream-200 pb-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-forest-800/60">
                  Verified Commercial Donor
                </span>
                <h3 className="font-serif text-xl font-bold text-forest-950">
                  {listing.donorName}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {listing.donorType && (
                    <Badge variant="forest">{listing.donorType.replace('_', ' ')}</Badge>
                  )}
                  {listing.donorVerificationStatus === 'VERIFIED' && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>FSSAI Verified</span>
                    </span>
                  )}
                  {listing.donorRating ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{Number(listing.donorRating).toFixed(1)}</span>
                    </span>
                  ) : null}
                </div>
                {listing.donorDescription && (
                  <p className="text-xs text-forest-800/75 leading-relaxed pt-1">
                    {listing.donorDescription}
                  </p>
                )}
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-forest-800/65">Remaining Quantity:</span>
                  <span className="font-bold text-forest-950">
                    {listing.remainingQuantity} {listing.quantityUnit.toLowerCase()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-forest-800/65">Total Batch Size:</span>
                  <span className="font-medium text-forest-900">
                    {listing.quantity} {listing.quantityUnit.toLowerCase()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-forest-800/65">Past Donor Rescues:</span>
                  <span className="font-medium text-forest-900">
                    {listing.donorTotalRescues ?? 0} dispatches
                  </span>
                </div>
              </div>

              <Button
                size="lg"
                disabled={!canReserve}
                onClick={() => setModalOpen(true)}
                className="w-full justify-center"
              >
                {canReserve
                  ? 'Reserve Full or Partial Batch'
                  : isExpired
                    ? 'Listing Expired'
                    : `Unavailable (${listing.status})`}
              </Button>

              <p className="text-[11px] text-center text-forest-800/65 leading-relaxed">
                Claims use atomic PostgreSQL row-level locking to guarantee zero double-booking.
              </p>
            </Card>
          </div>
        </div>
      ) : null}

      <ReservationModal
        listing={listing}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onReserved={() => loadDetail()}
      />
    </DashboardShell>
  );
}
