'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Plus,
  Minus,
  LocateFixed,
  Navigation,
  Bike,
  Building2,
  HeartHandshake,
  AlertCircle,
  Loader2,
  Clock,
  Route,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { isGoogleMapsConfigured, loadGoogleMapsLibraries } from '@/lib/google-maps';
import { ApiComputedRoutesResponse, ApiFoodListing } from '@/lib/api-services';

export interface MapDonorPin {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
}

export interface MapVolunteerPin {
  id: string;
  name: string;
  vehicleType?: string;
  thermalTransportCapable?: boolean;
  latitude: number;
  longitude: number;
}

interface FoodDiscoveryMapProps {
  ngoLocation: { latitude: number; longitude: number; label: string };
  radiusKm: number;
  listings: ApiFoodListing[];
  donors?: MapDonorPin[];
  volunteers?: MapVolunteerPin[];
  selectedListing: ApiFoodListing | null;
  routeData: ApiComputedRoutesResponse | null;
  routeLoading?: boolean;
  onSelectListing: (listing: ApiFoodListing) => void;
  onReserveListing: (listing: ApiFoodListing) => void;
  onPinLocation: (loc: { latitude: number; longitude: number; label: string }) => void;
  onCenterUserLocation: () => void;
}

export function FoodDiscoveryMap({
  ngoLocation,
  radiusKm,
  listings,
  donors = [],
  volunteers = [],
  selectedListing,
  routeData,
  routeLoading = false,
  onSelectListing,
  onReserveListing,
  onPinLocation,
  onCenterUserLocation,
}: FoodDiscoveryMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const onPinRef = useRef(onPinLocation);
  const onSelectListingRef = useRef(onSelectListing);
  onPinRef.current = onPinLocation;
  onSelectListingRef.current = onSelectListing;

  const mapsConfigured = isGoogleMapsConfigured();
  const [mapState, setMapState] = useState<'loading' | 'ready' | 'fallback' | 'error'>(
    mapsConfigured ? 'loading' : 'fallback',
  );
  const [mapError, setMapError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(13);

  // Initialize Google Map when API key is configured
  useEffect(() => {
    if (!mapsConfigured) {
      setMapState('fallback');
      return;
    }

    let cancelled = false;
    setMapState('loading');
    setMapError(null);

    loadGoogleMapsLibraries()
      .then((libs) => {
        if (cancelled || !libs || !mapContainerRef.current) return;

        const map = new libs.maps.Map(mapContainerRef.current, {
          center: { lat: ngoLocation.latitude, lng: ngoLocation.longitude },
          zoom: 13,
          disableDefaultUI: true,
          clickableIcons: false,
          styles: [
            { elementType: 'geometry', stylers: [{ color: '#f5f2ea' }] },
            { elementType: 'labels.text.fill', stylers: [{ color: '#143423' }] },
            { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#cde4db' }] },
            { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
            { featureType: 'park', elementType: 'geometry', stylers: [{ color: '#dcebe1' }] },
          ],
        });

        infoWindowRef.current = new google.maps.InfoWindow();

        map.addListener('click', (e: google.maps.MapMouseEvent) => {
          infoWindowRef.current?.close();
          if (e.latLng) {
            const lat = Number(e.latLng.lat().toFixed(6));
            const lng = Number(e.latLng.lng().toFixed(6));
            onPinRef.current({
              latitude: lat,
              longitude: lng,
              label: `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
            });
          }
        });

        map.addListener('zoom_changed', () => {
          const nextZoom = map.getZoom();
          if (typeof nextZoom === 'number') setZoom(nextZoom);
        });

        mapInstanceRef.current = map;
        setMapState('ready');
      })
      .catch((err: any) => {
        if (cancelled) return;
        setMapError(err?.message || 'Google Maps failed to load.');
        setMapState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [mapsConfigured]);

  // Sync NGO center, radius circle, markers & route polylines on Google Map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (mapState !== 'ready' || !map || typeof google === 'undefined') return;

    map.panTo({ lat: ngoLocation.latitude, lng: ngoLocation.longitude });

    // Clear previous markers, circle, polylines
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    if (circleRef.current) circleRef.current.setMap(null);
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    // Radius Circle
    circleRef.current = new google.maps.Circle({
      map,
      center: { lat: ngoLocation.latitude, lng: ngoLocation.longitude },
      radius: radiusKm * 1000,
      fillColor: '#225437',
      fillOpacity: 0.08,
      strokeColor: '#1c442d',
      strokeWeight: 1.5,
      clickable: false,
    });

    // 1. NGO Location Marker
    const ngoMarker = new google.maps.Marker({
      map,
      position: { lat: ngoLocation.latitude, lng: ngoLocation.longitude },
      title: `NGO Search Center: ${ngoLocation.label}`,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 10,
        fillColor: '#143423',
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 3,
      },
      zIndex: 100,
    });
    ngoMarker.addListener('click', () => {
      infoWindowRef.current?.setContent(
        `<div style="font-size:12px;color:#143423"><strong>NGO Location</strong><br/>${ngoLocation.label}</div>`,
      );
      infoWindowRef.current?.open(map, ngoMarker);
    });
    markersRef.current.push(ngoMarker);

    // 2. Donor Markers
    donors.forEach((donor) => {
      const donorMarker = new google.maps.Marker({
        map,
        position: { lat: donor.latitude, lng: donor.longitude },
        title: `Donor: ${donor.name}`,
        icon: {
          path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
          scale: 5,
          fillColor: '#5da477',
          fillOpacity: 0.9,
          strokeColor: '#143423',
          strokeWeight: 1.5,
        },
        zIndex: 40,
      });
      donorMarker.addListener('click', () => {
        infoWindowRef.current?.setContent(
          `<div style="font-size:12px;color:#143423"><strong>Verified Donor</strong><br/>${donor.name}${donor.address ? `<br/><span style="color:#4a6b57">${donor.address}</span>` : ''}</div>`,
        );
        infoWindowRef.current?.open(map, donorMarker);
      });
      markersRef.current.push(donorMarker);
    });

    // 3. Food Listing Markers
    listings.forEach((listing) => {
      if (!listing.location) return;
      const isSelected = selectedListing?.id === listing.id;
      const marker = new google.maps.Marker({
        map,
        position: { lat: listing.location.latitude, lng: listing.location.longitude },
        title: `${listing.title} (${listing.remainingQuantity} ${listing.quantityUnit})`,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: isSelected ? 11 : 8,
          fillColor: isSelected ? '#be4326' : '#2b6b44',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2.5,
        },
        zIndex: isSelected ? 90 : 70,
      });
      marker.addListener('click', () => onSelectListingRef.current(listing));
      markersRef.current.push(marker);
    });

    // 4. Volunteer Locations (when authorized)
    volunteers.forEach((vol) => {
      const volMarker = new google.maps.Marker({
        map,
        position: { lat: vol.latitude, lng: vol.longitude },
        title: `Volunteer: ${vol.name} (${vol.vehicleType || 'Courier'})`,
        icon: {
          path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 5,
          fillColor: '#0284c7',
          fillOpacity: 0.95,
          strokeColor: '#ffffff',
          strokeWeight: 1.5,
        },
        zIndex: 60,
      });
      volMarker.addListener('click', () => {
        infoWindowRef.current?.setContent(
          `<div style="font-size:12px;color:#0c4a6e"><strong>Authorized Courier</strong><br/>${vol.name} (${vol.vehicleType || 'Courier'})</div>`,
        );
        infoWindowRef.current?.open(map, volMarker);
      });
      markersRef.current.push(volMarker);
    });

    // 5. Route Polylines (Pickup & Delivery)
    if (routeData?.pickupRoute?.path?.length) {
      polylinesRef.current.push(
        new google.maps.Polyline({
          map,
          path: routeData.pickupRoute.path,
          strokeColor: '#0284c7',
          strokeOpacity: 0.8,
          strokeWeight: 3,
        }),
      );
    }
    if (routeData?.deliveryRoute?.path?.length) {
      polylinesRef.current.push(
        new google.maps.Polyline({
          map,
          path: routeData.deliveryRoute.path,
          strokeColor: '#1c442d',
          strokeOpacity: 0.95,
          strokeWeight: 4,
        }),
      );
    }
  }, [mapState, ngoLocation, radiusKm, listings, donors, volunteers, selectedListing, routeData]);

  const handleZoom = (delta: number) => {
    const next = Math.max(8, Math.min(18, zoom + delta));
    setZoom(next);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setZoom(next);
    }
  };

  // Coordinate projection helper for interactive spatial fallback radar
  const spanDeg = Math.max(0.03, (radiusKm / 111) * 2.4) / Math.pow(1.2, zoom - 13);
  const projectPoint = (lat: number, lng: number) => {
    const x = 50 + ((lng - ngoLocation.longitude) / spanDeg) * 44;
    const y = 50 - ((lat - ngoLocation.latitude) / spanDeg) * 44;
    return {
      x: Math.max(6, Math.min(94, x)),
      y: Math.max(8, Math.min(92, y)),
    };
  };

  const handleFallbackCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pctX = ((e.clientX - rect.left) / rect.width) * 100;
    const pctY = ((e.clientY - rect.top) / rect.height) * 100;
    const lng = Number((ngoLocation.longitude + ((pctX - 50) / 44) * spanDeg).toFixed(6));
    const lat = Number((ngoLocation.latitude - ((pctY - 50) / 44) * spanDeg).toFixed(6));
    onPinLocation({
      latitude: lat,
      longitude: lng,
      label: `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    });
  };

  return (
    <div className="space-y-3">
      <div className="relative h-[420px] w-full rounded-2xl overflow-hidden border border-cream-300 bg-forest-950 shadow-sm">
        {/* Top Overlay Status Pill */}
        <div className="absolute top-3 left-3 right-14 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-forest-950/90 border border-forest-700 px-3 py-1.5 text-[11px] text-cream-50 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-semibold">
              {mapState === 'ready'
                ? 'Google Maps + PostGIS Live'
                : 'PostGIS Spatial Radar (Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY for Street Tiles)'}
            </span>
          </div>

          <Badge variant="outline" className="bg-forest-950/85 text-cream-100 border-forest-700 text-[11px]">
            {listings.length} Listings &bull; {donors.length} Donors &bull; {volunteers.length} Volunteers ({radiusKm} km)
          </Badge>
        </div>

        {/* Zoom & Center Controls */}
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Zoom in"
            className="w-8 h-8 rounded-lg bg-cream-50 border border-cream-300 text-forest-950 flex items-center justify-center shadow hover:bg-cream-200"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Zoom out"
            className="w-8 h-8 rounded-lg bg-cream-50 border border-cream-300 text-forest-950 flex items-center justify-center shadow hover:bg-cream-200"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCenterUserLocation}
            aria-label="Center on NGO or user location"
            className="w-8 h-8 rounded-lg bg-cream-50 border border-cream-300 text-forest-950 flex items-center justify-center shadow hover:bg-cream-200"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>

        {/* Map Canvas */}
        {mapsConfigured && mapState !== 'error' ? (
          <>
            <div ref={mapContainerRef} className="w-full h-full" />
            {mapState === 'loading' && (
              <div className="absolute inset-0 bg-forest-950/75 flex items-center justify-center gap-2 text-cream-100 text-xs">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-300" />
                <span>Loading Google Maps JavaScript API...</span>
              </div>
            )}
          </>
        ) : (
          <div
            onClick={handleFallbackCanvasClick}
            title="Click anywhere to move search pin"
            className="relative w-full h-full cursor-crosshair select-none bg-[radial-gradient(circle_at_center,rgba(43,107,68,0.28)_0%,rgba(10,29,19,0.98)_70%)]"
          >
            {mapState === 'error' && mapError && (
              <div className="absolute top-14 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg bg-amber-950/90 border border-amber-500/40 px-2.5 py-1 text-[10px] text-amber-200">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>Google Maps fallback active ({mapError})</span>
              </div>
            )}
            {/* Coordinate grid */}
            <div className="absolute inset-0 opacity-20 pointer-events-none bg-[linear-gradient(to_right,#52b788_1px,transparent_1px),linear-gradient(to_bottom,#52b788_1px,transparent_1px)] [background-size:40px_40px]" />

            {/* Radius ring */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full border border-dashed border-emerald-400/50 bg-emerald-500/5 pointer-events-none" />

            {/* Route Line SVG overlay */}
            {selectedListing?.location && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                {(() => {
                  const start = projectPoint(ngoLocation.latitude, ngoLocation.longitude);
                  const end = projectPoint(
                    selectedListing.location.latitude,
                    selectedListing.location.longitude,
                  );
                  return (
                    <line
                      x1={`${start.x}%`}
                      y1={`${start.y}%`}
                      x2={`${end.x}%`}
                      y2={`${end.y}%`}
                      stroke="#34d399"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                    />
                  );
                })()}
              </svg>
            )}

            {/* Donor pins */}
            {donors.map((d) => {
              const pt = projectPoint(d.latitude, d.longitude);
              return (
                <div
                  key={`donor-${d.id}`}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  onClick={(e) => e.stopPropagation()}
                  title={`Donor: ${d.name}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-forest-700/90 border border-emerald-300 text-emerald-100 flex items-center justify-center shadow"
                >
                  <Building2 className="w-3 h-3" />
                </div>
              );
            })}

            {/* Volunteer pins */}
            {volunteers.map((v) => {
              const pt = projectPoint(v.latitude, v.longitude);
              return (
                <div
                  key={`vol-${v.id}`}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  onClick={(e) => e.stopPropagation()}
                  title={`Volunteer: ${v.name} (${v.vehicleType || 'Courier'})`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-sky-700 border border-sky-200 text-white flex items-center justify-center shadow"
                >
                  <Bike className="w-3 h-3" />
                </div>
              );
            })}

            {/* NGO Center Pin */}
            <div
              style={{ left: '50%', top: '50%' }}
              onClick={(e) => e.stopPropagation()}
              title={`NGO Search Pin: ${ngoLocation.label}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center"
            >
              <div className="w-9 h-9 rounded-full bg-cream-50 border-2 border-emerald-500 text-forest-950 flex items-center justify-center shadow-lg">
                <HeartHandshake className="w-4 h-4 text-forest-800" />
              </div>
              <span className="mt-0.5 px-1.5 py-0.5 rounded bg-forest-950/90 text-[10px] text-cream-100 font-semibold whitespace-nowrap">
                NGO Center
              </span>
            </div>

            {/* Listing Markers */}
            {listings.map((l) => {
              if (!l.location) return null;
              const pt = projectPoint(l.location.latitude, l.location.longitude);
              const active = selectedListing?.id === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectListing(l);
                  }}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 transition-transform ${
                    active ? 'scale-110 z-20' : 'hover:scale-105'
                  }`}
                >
                  <div
                    className={`px-2 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 shadow-md ${
                      active
                        ? 'bg-terracotta-600 text-white border-white'
                        : 'bg-emerald-600 text-white border-cream-50'
                    }`}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{l.remainingQuantity}</span>
                  </div>
                </button>
              );
            })}

            <div className="absolute bottom-3 left-3 text-[11px] text-cream-200/80 bg-forest-950/80 px-2.5 py-1 rounded-lg border border-forest-800 pointer-events-none">
              Click anywhere on radar to reposition search pin ({radiusKm} km PostGIS radius)
            </div>
          </div>
        )}

        {/* Selected Marker Info Card Overlay */}
        {selectedListing && (
          <div className="absolute bottom-3 right-3 left-3 sm:left-auto sm:w-96 z-20 rounded-2xl border border-cream-300 bg-cream-50/95 backdrop-blur-md p-4 shadow-xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-forest-700 truncate">
                  {selectedListing.donorName}
                </p>
                <h4 className="font-serif text-base font-bold text-forest-950 truncate">
                  {selectedListing.title}
                </h4>
              </div>
              <CountdownTimer expiryAt={selectedListing.expiryAt} compact />
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] bg-cream-100 p-2.5 rounded-xl border border-cream-200">
              <div className="flex items-center gap-1.5 text-forest-900">
                <Navigation className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {routeLoading
                    ? 'Calculating route...'
                    : routeData
                      ? `${routeData.deliveryRoute.distanceKm} km road`
                      : selectedListing.distanceKm !== undefined
                        ? `${selectedListing.distanceKm} km PostGIS`
                        : 'Nearby'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-forest-900">
                <Clock className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                <span>
                  {routeLoading
                    ? 'ETA...'
                    : routeData
                      ? `${routeData.deliveryRoute.durationText}`
                      : `${selectedListing.remainingQuantity} ${selectedListing.quantityUnit.toLowerCase()}`}
                </span>
              </div>
              {routeData && (
                <div className="col-span-2 flex items-center justify-between text-[10px] text-forest-800/75 pt-1 border-t border-cream-200">
                  <span className="flex items-center gap-1">
                    <Route className="w-3 h-3 text-emerald-700" />
                    <span>
                      {routeData.provider === 'GOOGLE_ROUTES_API'
                        ? 'Google Routes API'
                        : 'PostGIS Road Estimate'}
                    </span>
                  </span>
                  <span className="font-semibold">
                    Total round-trip: {routeData.totalDistanceKm} km ({routeData.totalDurationText})
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="flex-1 text-xs"
                onClick={() => onReserveListing(selectedListing)}
              >
                Reserve Batch
              </Button>
              <Link href={`/ngo/discover/${selectedListing.id}`}>
                <Button size="sm" variant="outline" className="text-xs border-cream-400">
                  Full Details
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Map Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-forest-800/80 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-forest-950 border border-emerald-400" />
          <span>NGO Location</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
          <span>Active Food Listings</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-forest-400" />
          <span>Verified Donors</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
          <span>Available Volunteers ({volunteers.length})</span>
        </span>
      </div>
    </div>
  );
}
