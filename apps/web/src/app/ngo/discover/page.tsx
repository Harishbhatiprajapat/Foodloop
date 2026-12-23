'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Compass,
  BookmarkCheck,
  Truck,
  MapPin,
  Search,
  Thermometer,
  Clock,
  Utensils,
  Sparkles,
  Map as MapIcon,
  LayoutGrid,
  Columns2,
  AlertCircle,
  RefreshCw,
  ArrowRight,
  Star,
} from 'lucide-react';
import { FoodCategory } from '@foodloop/shared-types';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { ReservationModal } from '@/components/food/ReservationModal';
import { LocationSearchInput } from '@/components/maps/LocationSearchInput';
import {
  FoodDiscoveryMap,
  MapDonorPin,
  MapVolunteerPin,
} from '@/components/maps/FoodDiscoveryMap';
import {
  formatStorageLabel,
  getListingImageUrl,
  isVegetarianListing,
} from '@/lib/food-formatters';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiComputedRoutesResponse,
  ApiFoodListing,
  donorsApi,
  foodListingsApi,
  matchingApi,
  ngosApi,
  volunteersApi,
} from '@/lib/api-services';

const CATEGORIES: Array<{ value: 'ALL' | FoodCategory; label: string }> = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'COOKED_MEALS', label: 'Cooked Meals' },
  { value: 'BAKERY', label: 'Bakery' },
  { value: 'RAW_PRODUCE', label: 'Fresh Produce' },
  { value: 'PACKAGED_GOODS', label: 'Packaged' },
  { value: 'DAIRY', label: 'Dairy' },
  { value: 'BEVERAGES', label: 'Beverages' },
];

const RADIUS_OPTIONS = [3, 5, 10, 25] as const;

export default function NgoDiscoverPage() {
  const { user } = useAuth();

  // Location & Map state
  const [ngoLocation, setNgoLocation] = useState({
    latitude: 26.911,
    longitude: 75.801,
    label: 'C-Scheme Central, Jaipur',
  });
  const [radiusKm, setRadiusKm] = useState<number>(10);
  const [viewMode, setViewMode] = useState<'split' | 'map' | 'list'>('split');

  // Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'NON_VEG'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | FoodCategory>('ALL');
  const [minQuantity, setMinQuantity] = useState<number>(0);
  const [expiringSoonOnly, setExpiringSoonOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'distance' | 'quantity' | 'expiry'>('distance');

  // Data state
  const [listings, setListings] = useState<ApiFoodListing[]>([]);
  const [donors, setDonors] = useState<MapDonorPin[]>([]);
  const [volunteers, setVolunteers] = useState<MapVolunteerPin[]>([]);
  const [selectedListing, setSelectedListing] = useState<ApiFoodListing | null>(null);
  const [routeData, setRouteData] = useState<ApiComputedRoutesResponse | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalListing, setModalListing] = useState<ApiFoodListing | null>(null);

  const navItems = [
    { label: 'Overview', href: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Discover Food', href: '/ngo/discover', icon: Compass },
    { label: 'Active Reservations', href: '/ngo/reservations', icon: BookmarkCheck },
    { label: 'Pickup Logs', href: '/ngo/pickups', icon: Truck },
  ];

  // Hydrate initial search center from authenticated NGO's PostGIS profile
  useEffect(() => {
    const ngoId = user?.profiles?.ngo?.id;
    if (!ngoId) return;
    ngosApi
      .getById(ngoId)
      .then((res) => {
        if (res.data?.location?.latitude && res.data?.location?.longitude) {
          setNgoLocation({
            latitude: res.data.location.latitude,
            longitude: res.data.location.longitude,
            label: res.data.address || res.data.organizationName || 'NGO Location',
          });
        }
      })
      .catch(() => {
        // default Jaipur coordinates remain active
      });
  }, [user?.profiles?.ngo?.id]);

  // Debounce search text
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchDiscoveryData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listingsRes, donorsRes, volsRes] = await Promise.all([
        foodListingsApi.getAll({
          latitude: ngoLocation.latitude,
          longitude: ngoLocation.longitude,
          radiusKm,
          category: selectedCategory === 'ALL' ? undefined : selectedCategory,
          dietaryTag: dietFilter === 'VEG' ? 'VEGETARIAN' : undefined,
          search: debouncedSearch.trim() || undefined,
          minQuantity: minQuantity > 0 ? minQuantity : undefined,
          expiringSoonHours: expiringSoonOnly ? 3 : undefined,
          sortBy,
          limit: 50,
        }),
        donorsApi
          .getAll({
            latitude: ngoLocation.latitude,
            longitude: ngoLocation.longitude,
            radiusKm,
          })
          .catch(() => ({ data: [] })),
        volunteersApi
          .getAll({
            latitude: ngoLocation.latitude,
            longitude: ngoLocation.longitude,
            radiusKm,
          })
          .catch(() => ({ data: [] })),
      ]);

      const now = Date.now();
      const unexpired = (listingsRes.data || []).filter(
        (l) => new Date(l.expiryAt).getTime() > now && l.remainingQuantity > 0,
      );
      setListings(unexpired);

      // Parse donor pins from PostGIS response
      const donorPins: MapDonorPin[] = (donorsRes.data || [])
        .map((d: any) => {
          const match = String(d.location_wkt || '').match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
          const lat = d.location?.latitude ?? (match ? parseFloat(match[2]) : null);
          const lng = d.location?.longitude ?? (match ? parseFloat(match[1]) : null);
          if (!lat || !lng) return null;
          return {
            id: d.id,
            name: d.business_name || d.businessName,
            address: d.address,
            latitude: lat,
            longitude: lng,
          };
        })
        .filter(Boolean) as MapDonorPin[];
      setDonors(donorPins);

      // Parse authorized volunteer pins
      const volPins: MapVolunteerPin[] = (volsRes.data || [])
        .map((v: any) => {
          const match = String(v.location_wkt || '').match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
          const lat = v.currentLocation?.latitude ?? (match ? parseFloat(match[2]) : null);
          const lng = v.currentLocation?.longitude ?? (match ? parseFloat(match[1]) : null);
          if (!lat || !lng) return null;
          return {
            id: v.id,
            name: v.name || v.fullName || 'Volunteer',
            vehicleType: v.vehicle_type || v.vehicleType,
            thermalTransportCapable: v.thermal_transport_capable ?? v.thermalTransportCapable,
            latitude: lat,
            longitude: lng,
          };
        })
        .filter(Boolean) as MapVolunteerPin[];
      setVolunteers(volPins);
    } catch (err: any) {
      setError(err.message || 'Unable to fetch nearby food listings.');
    } finally {
      setLoading(false);
    }
  }, [
    ngoLocation.latitude,
    ngoLocation.longitude,
    radiusKm,
    selectedCategory,
    dietFilter,
    debouncedSearch,
    minQuantity,
    expiringSoonOnly,
    sortBy,
  ]);

  useEffect(() => {
    fetchDiscoveryData();
  }, [fetchDiscoveryData]);

  // Compute road route whenever a listing marker/card is focused
  useEffect(() => {
    if (!selectedListing?.location) {
      setRouteData(null);
      return;
    }

    let cancelled = false;
    setRouteLoading(true);
    const nearestVol = volunteers[0];

    matchingApi
      .computeRoutes({
        origin: nearestVol
          ? { latitude: nearestVol.latitude, longitude: nearestVol.longitude }
          : { latitude: ngoLocation.latitude, longitude: ngoLocation.longitude },
        pickupPoint: {
          latitude: selectedListing.location.latitude,
          longitude: selectedListing.location.longitude,
        },
        deliveryPoint: {
          latitude: ngoLocation.latitude,
          longitude: ngoLocation.longitude,
        },
        travelMode: 'TWO_WHEELER',
      })
      .then((res) => {
        if (!cancelled) setRouteData(res.data);
      })
      .catch(() => {
        if (!cancelled) setRouteData(null);
      })
      .finally(() => {
        if (!cancelled) setRouteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedListing, ngoLocation.latitude, ngoLocation.longitude, volunteers]);

  // Client-side NON_VEG and live expiry filtering
  const visibleListings = useMemo(() => {
    return listings.filter((item) => {
      if (dietFilter === 'NON_VEG' && isVegetarianListing(item)) {
        return false;
      }
      if (dietFilter === 'VEG' && !isVegetarianListing(item)) {
        return false;
      }
      return true;
    });
  }, [listings, dietFilter]);

  const handleListingExpired = useCallback((expiredId: string) => {
    setListings((prev) => prev.filter((item) => item.id !== expiredId));
    setSelectedListing((prev) => (prev?.id === expiredId ? null : prev));
  }, []);

  const handleCenterUserLocation = useCallback(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setNgoLocation({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          label: 'My Live GPS Location',
        });
      });
    }
  }, []);

  return (
    <DashboardShell
      role="ngo"
      title="Surplus Food Discovery"
      description="Explore verified excess meals near your shelter, inspect cold-chain telemetry, calculate pickup routes, and reserve full or partial batches."
      navItems={navItems}
      actions={
        <div className="flex items-center gap-1.5 bg-cream-200/80 p-1 rounded-xl border border-cream-300 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 font-medium transition-colors ${
              viewMode === 'split' ? 'bg-forest-900 text-cream-50' : 'text-forest-900'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Split</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 font-medium transition-colors ${
              viewMode === 'list' ? 'bg-forest-900 text-cream-50' : 'text-forest-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Feed</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 font-medium transition-colors ${
              viewMode === 'map' ? 'bg-forest-900 text-cream-50' : 'text-forest-900'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Map</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Location Search + Radius Bar */}
        <Card className="p-4 sm:p-5 bg-cream-50 border-cream-300 space-y-4">
          <LocationSearchInput
            latitude={ngoLocation.latitude}
            longitude={ngoLocation.longitude}
            addressLabel={ngoLocation.label}
            onSelectLocation={(loc) => setNgoLocation(loc)}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-cream-200 items-center">
            {/* Search by food name */}
            <div className="lg:col-span-4 relative">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search biryani, rotis, bakery, hotel..."
                className="pl-9 bg-cream-100/70"
              />
              <Search className="w-4 h-4 text-forest-700/60 absolute left-3 top-3 pointer-events-none" />
            </div>

            {/* Veg / Non-Veg + Expiring Soon */}
            <div className="lg:col-span-4 flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All Diets' },
                  { id: 'VEG', label: 'Pure Veg' },
                  { id: 'NON_VEG', label: 'Non-Veg' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDietFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    dietFilter === opt.id
                      ? 'bg-forest-900 text-cream-50 border-forest-900'
                      : 'bg-cream-100 text-forest-900 border-cream-300 hover:bg-cream-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setExpiringSoonOnly((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  expiringSoonOnly
                    ? 'bg-terracotta-600 text-white border-terracotta-600'
                    : 'bg-cream-100 text-forest-900 border-cream-300 hover:bg-cream-200'
                }`}
              >
                Expiring &lt; 3h
              </button>
            </div>

            {/* Radius & Sort */}
            <div className="lg:col-span-4 flex flex-wrap items-center justify-start lg:justify-end gap-2">
              <div className="flex items-center gap-1 bg-cream-100 p-1 rounded-lg border border-cream-300">
                {RADIUS_OPTIONS.map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setRadiusKm(km)}
                    className={`px-2 py-1 rounded text-xs font-semibold transition-colors ${
                      radiusKm === km
                        ? 'bg-forest-900 text-cream-50'
                        : 'text-forest-800 hover:bg-cream-200'
                    }`}
                  >
                    {km}km
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort listings"
                className="h-9 rounded-lg border border-cream-300 bg-cream-50 px-2.5 text-xs font-semibold text-forest-950"
              >
                <option value="distance">Nearest First</option>
                <option value="quantity">Most Quantity</option>
                <option value="expiry">Expiring Soonest</option>
              </select>
            </div>
          </div>

          {/* Category + Quantity Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-cream-200">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    selectedCategory === cat.value
                      ? 'bg-forest-800 text-cream-50'
                      : 'bg-cream-100 text-forest-900 border border-cream-300 hover:bg-cream-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-forest-800/70 font-semibold">Min Qty:</span>
              {[0, 10, 25, 50].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setMinQuantity(qty)}
                  className={`px-2 py-0.5 rounded border text-xs font-medium ${
                    minQuantity === qty
                      ? 'bg-forest-900 text-cream-50 border-forest-900'
                      : 'bg-cream-100 text-forest-900 border-cream-300'
                  }`}
                >
                  {qty === 0 ? 'Any' : `${qty}+`}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button size="sm" variant="outline" onClick={fetchDiscoveryData} className="gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {/* Map View (Shown in split or map mode) */}
        {viewMode !== 'list' && (
          <FoodDiscoveryMap
            ngoLocation={ngoLocation}
            radiusKm={radiusKm}
            listings={visibleListings}
            donors={donors}
            volunteers={volunteers}
            selectedListing={selectedListing}
            routeData={routeData}
            routeLoading={routeLoading}
            onSelectListing={(l) => setSelectedListing(l)}
            onReserveListing={(l) => setModalListing(l)}
            onPinLocation={(loc) => setNgoLocation(loc)}
            onCenterUserLocation={handleCenterUserLocation}
          />
        )}

        {/* Listings Discovery Feed (Shown in split or list mode) */}
        {viewMode !== 'map' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-forest-800/80 uppercase tracking-wider">
                {loading
                  ? 'Scanning PostGIS spatial index...'
                  : `${visibleListings.length} Surplus Batches Available Within ${radiusKm} km`}
              </p>
              <Button
                size="sm"
                variant="ghost"
                onClick={fetchDiscoveryData}
                className="text-xs gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Feed</span>
              </Button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {[0, 1, 2].map((i) => (
                  <Card key={i} className="overflow-hidden animate-pulse">
                    <div className="h-48 bg-cream-300" />
                    <div className="p-5 space-y-3">
                      <div className="h-4 bg-cream-200 rounded w-1/2" />
                      <div className="h-6 bg-cream-300 rounded w-3/4" />
                      <div className="h-16 bg-cream-200 rounded" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : visibleListings.length === 0 ? (
              <Card className="p-12 text-center space-y-3 bg-cream-50">
                <Sparkles className="w-10 h-10 text-forest-700/50 mx-auto" />
                <h3 className="font-serif text-xl font-bold text-forest-950">
                  No Surplus Food Batches Match Your Filters
                </h3>
                <p className="text-xs text-forest-800/70 max-w-md mx-auto">
                  Try increasing your PostGIS search radius to 25 km, clearing dietary filters, or resetting search terms.
                </p>
                <div className="pt-2 flex justify-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('ALL');
                      setDietFilter('ALL');
                      setMinQuantity(0);
                      setExpiringSoonOnly(false);
                      setRadiusKm(25);
                    }}
                  >
                    Reset All Filters (25 km)
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {visibleListings.map((listing) => {
                  const isVeg = isVegetarianListing(listing);
                  const isFocused = selectedListing?.id === listing.id;
                  return (
                    <Card
                      key={listing.id}
                      onClick={() => setSelectedListing(listing)}
                      className={`overflow-hidden bg-cream-50 border-cream-300 hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between ${
                        isFocused ? 'ring-2 ring-forest-800 border-forest-800' : ''
                      }`}
                    >
                      <div>
                        {/* Zomato/Swiggy-inspired Editorial Media Header */}
                        <div className="relative h-48 w-full overflow-hidden bg-forest-900">
                          <img
                            src={getListingImageUrl(listing)}
                            alt={listing.title}
                            className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-forest-950/80 via-transparent to-forest-950/30" />

                          {/* Top Badges: Category + Veg/Non-Veg */}
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                            <Badge className="bg-forest-950/85 text-cream-50 border-forest-700 backdrop-blur-sm">
                              {listing.category.replace('_', ' ')}
                            </Badge>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border backdrop-blur-sm ${
                                isVeg
                                  ? 'bg-emerald-950/85 text-emerald-300 border-emerald-500/60'
                                  : 'bg-terracotta-950/85 text-terracotta-200 border-terracotta-400/60'
                              }`}
                            >
                              {isVeg ? '● Veg' : '▲ Non-Veg'}
                            </span>
                          </div>

                          {/* Bottom Bar: Distance & Live Countdown */}
                          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-forest-950/85 text-cream-100 px-2.5 py-1 text-xs font-semibold backdrop-blur-sm">
                              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                              <span>
                                {listing.distanceKm !== undefined
                                  ? `${listing.distanceKm} km away`
                                  : 'Nearby'}
                              </span>
                            </span>
                            <CountdownTimer
                              expiryAt={listing.expiryAt}
                              compact
                              onExpire={() => handleListingExpired(listing.id)}
                            />
                          </div>
                        </div>

                        <CardContent className="p-5 space-y-3.5">
                          {/* Donor Name & Rating + Food Title */}
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700 truncate">
                                {listing.donorName}
                              </p>
                              {listing.donorRating ? (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-700 shrink-0">
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                                  <span>{Number(listing.donorRating).toFixed(1)}</span>
                                </span>
                              ) : null}
                            </div>
                            <Link
                              href={`/ngo/discover/${listing.id}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <h3 className="font-serif text-lg font-bold text-forest-950 leading-snug mt-0.5 line-clamp-2 hover:underline">
                                {listing.title}
                              </h3>
                            </Link>
                          </div>

                          {/* Quantity + Prep Time + Storage */}
                          <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-cream-100 border border-cream-200 text-xs">
                            <div>
                              <span className="text-[10px] uppercase font-bold text-forest-800/60 block">
                                Available / Remaining
                              </span>
                              <span className="font-bold text-forest-950 flex items-center gap-1">
                                <Utensils className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                <span>
                                  {listing.remainingQuantity} / {listing.quantity}{' '}
                                  {listing.quantityUnit.toLowerCase()}
                                </span>
                              </span>
                            </div>

                            <div>
                              <span className="text-[10px] uppercase font-bold text-forest-800/60 block">
                                Prepared At
                              </span>
                              <span className="font-semibold text-forest-900 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                                <span>
                                  {listing.preparationTime
                                    ? new Date(listing.preparationTime).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })
                                    : 'Fresh Today'}
                                </span>
                              </span>
                            </div>

                            <div className="col-span-2 pt-1.5 border-t border-cream-200 flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 text-forest-900 font-medium">
                                <Thermometer className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                <span>{formatStorageLabel(listing.storageRequirement)}</span>
                              </span>
                              {listing.initialTemperatureCelsius !== null &&
                                listing.initialTemperatureCelsius !== undefined && (
                                  <span className="font-mono font-bold text-emerald-800">
                                    {listing.initialTemperatureCelsius}°C
                                  </span>
                                )}
                            </div>
                          </div>

                          {/* Pickup Address & Dietary Tags */}
                          <div className="space-y-2 text-xs">
                            <p className="text-forest-800/80 flex items-start gap-1.5 line-clamp-1">
                              <MapPin className="w-3.5 h-3.5 text-forest-600 shrink-0 mt-0.5" />
                              <span>{listing.pickupAddress}</span>
                            </p>

                            <div className="flex flex-wrap gap-1.5">
                              {(listing.dietaryTags || []).map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-0.5 rounded-md bg-cream-200 text-forest-800 text-[10px] font-semibold"
                                >
                                  {String(tag).replace('_', ' ')}
                                </span>
                              ))}
                              <span className="px-2 py-0.5 rounded-md bg-cream-200 text-forest-800 text-[10px] font-medium">
                                Exp {new Date(listing.expiryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          </div>
                        </CardContent>
                      </div>

                      {/* Card Footer Actions */}
                      <div className="px-5 pb-5 pt-1 flex items-center gap-2">
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalListing(listing);
                          }}
                          className="flex-1 justify-center text-xs gap-1.5"
                        >
                          <span>Reserve Now</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                        <Link
                          href={`/ngo/discover/${listing.id}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button variant="outline" size="sm" className="text-xs border-cream-400">
                            Details
                          </Button>
                        </Link>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <ReservationModal
        listing={modalListing}
        open={Boolean(modalListing)}
        onClose={() => setModalListing(null)}
        onReserved={() => fetchDiscoveryData()}
      />
    </DashboardShell>
  );
}
