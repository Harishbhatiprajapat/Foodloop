'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Navigation,
  Clock,
  Route,
  Loader2,
  Plus,
  Minus,
  LocateFixed,
} from 'lucide-react';
import { isGoogleMapsConfigured, loadGoogleMapsLibraries } from '@/lib/google-maps';
import { ApiComputedRoutesResponse } from '@/lib/api-services';

interface ListingDetailMapProps {
  pickupPoint: { latitude: number; longitude: number; label: string };
  deliveryPoint?: { latitude: number; longitude: number; label: string } | null;
  routeData: ApiComputedRoutesResponse | null;
  routeLoading?: boolean;
}

export function ListingDetailMap({
  pickupPoint,
  deliveryPoint,
  routeData,
  routeLoading = false,
}: ListingDetailMapProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const overlaysRef = useRef<Array<google.maps.Marker | google.maps.Polyline>>([]);

  const mapsConfigured = isGoogleMapsConfigured();
  const [mapState, setMapState] = useState<'loading' | 'ready' | 'fallback' | 'error'>(
    mapsConfigured ? 'loading' : 'fallback',
  );

  const fitRouteBounds = () => {
    const map = mapInstanceRef.current;
    if (!map || typeof google === 'undefined') return;
    const bounds = new google.maps.LatLngBounds();
    bounds.extend({ lat: pickupPoint.latitude, lng: pickupPoint.longitude });
    if (deliveryPoint) {
      bounds.extend({ lat: deliveryPoint.latitude, lng: deliveryPoint.longitude });
      map.fitBounds(bounds, 48);
    } else {
      map.setCenter({ lat: pickupPoint.latitude, lng: pickupPoint.longitude });
      map.setZoom(14);
    }
  };

  useEffect(() => {
    if (!mapsConfigured) {
      setMapState('fallback');
      return;
    }

    let cancelled = false;
    setMapState('loading');

    loadGoogleMapsLibraries()
      .then((libs) => {
        if (cancelled || !libs || !mapRef.current) return;
        const map = new libs.maps.Map(mapRef.current, {
          center: { lat: pickupPoint.latitude, lng: pickupPoint.longitude },
          zoom: 13,
          disableDefaultUI: true,
          clickableIcons: false,
        });
        mapInstanceRef.current = map;
        setMapState('ready');
      })
      .catch(() => {
        if (!cancelled) setMapState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [mapsConfigured]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (mapState !== 'ready' || !map || typeof google === 'undefined') return;

    overlaysRef.current.forEach((o) => o.setMap(null));
    overlaysRef.current = [];

    overlaysRef.current.push(
      new google.maps.Marker({
        map,
        position: { lat: pickupPoint.latitude, lng: pickupPoint.longitude },
        title: `Donor Pickup: ${pickupPoint.label}`,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: '#2b6b44',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2.5,
        },
        zIndex: 80,
      }),
    );

    if (deliveryPoint) {
      overlaysRef.current.push(
        new google.maps.Marker({
          map,
          position: { lat: deliveryPoint.latitude, lng: deliveryPoint.longitude },
          title: `NGO Drop-off: ${deliveryPoint.label}`,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: '#143423',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          },
          zIndex: 90,
        }),
      );
    }

    if (routeData?.pickupRoute?.path?.length) {
      overlaysRef.current.push(
        new google.maps.Polyline({
          map,
          path: routeData.pickupRoute.path,
          strokeColor: '#0284c7',
          strokeOpacity: 0.75,
          strokeWeight: 3,
        }),
      );
    }

    if (routeData?.deliveryRoute?.path?.length) {
      overlaysRef.current.push(
        new google.maps.Polyline({
          map,
          path: routeData.deliveryRoute.path,
          strokeColor: '#1c442d',
          strokeOpacity: 0.95,
          strokeWeight: 4,
        }),
      );
    }

    fitRouteBounds();
  }, [mapState, pickupPoint, deliveryPoint, routeData]);

  const handleZoom = (delta: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const current = map.getZoom() ?? 13;
    map.setZoom(Math.max(8, Math.min(18, current + delta)));
  };

  return (
    <div className="space-y-3">
      <div className="relative h-64 w-full rounded-2xl overflow-hidden border border-cream-300 bg-forest-950">
        {mapsConfigured && mapState !== 'error' && (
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
              onClick={fitRouteBounds}
              aria-label="Recenter route map"
              className="w-8 h-8 rounded-lg bg-cream-50 border border-cream-300 text-forest-950 flex items-center justify-center shadow hover:bg-cream-200"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          </div>
        )}

        {mapsConfigured && mapState !== 'error' ? (
          <>
            <div ref={mapRef} className="w-full h-full" />
            {mapState === 'loading' && (
              <div className="absolute inset-0 bg-forest-950/75 flex items-center justify-center gap-2 text-cream-100 text-xs">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-300" />
                <span>Loading route map...</span>
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full flex flex-col justify-between p-5 text-cream-50 bg-[radial-gradient(circle_at_center,rgba(43,107,68,0.28)_0%,rgba(10,29,19,0.98)_75%)]">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-mono text-emerald-300">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {pickupPoint.latitude.toFixed(4)}, {pickupPoint.longitude.toFixed(4)}
                </span>
              </span>
              <span className="text-[11px] text-cream-200/75">WGS-84 PostGIS Location</span>
            </div>

            <div className="flex items-center justify-center gap-6 my-auto">
              <div className="text-center">
                <div className="w-10 h-10 rounded-full bg-emerald-600/30 border-2 border-emerald-400 flex items-center justify-center mx-auto mb-1">
                  <MapPin className="w-4 h-4 text-emerald-300" />
                </div>
                <p className="text-[11px] font-semibold">Donor Pickup</p>
              </div>
              {deliveryPoint && (
                <>
                  <div className="w-24 border-t-2 border-dashed border-emerald-400/70" />
                  <div className="text-center">
                    <div className="w-10 h-10 rounded-full bg-cream-100/20 border-2 border-cream-200 flex items-center justify-center mx-auto mb-1">
                      <Navigation className="w-4 h-4 text-cream-100" />
                    </div>
                    <p className="text-[11px] font-semibold">NGO Shelter</p>
                  </div>
                </>
              )}
            </div>

            <p className="text-[11px] text-cream-200/70 text-center">{pickupPoint.label}</p>
          </div>
        )}
      </div>

      {/* Pickup & Delivery Route Summary */}
      <div className="p-3.5 rounded-xl bg-cream-100 border border-cream-200 text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="flex items-center gap-2">
          <Route className="w-4 h-4 text-forest-700 shrink-0" />
          <div>
            <p className="text-[10px] uppercase font-bold text-forest-800/60">Delivery Route</p>
            <p className="font-bold text-forest-950">
              {routeLoading
                ? 'Calculating...'
                : routeData
                  ? `${routeData.deliveryRoute.distanceKm} km`
                  : 'N/A'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
          <div>
            <p className="text-[10px] uppercase font-bold text-forest-800/60">Estimated Transit</p>
            <p className="font-bold text-forest-950">
              {routeLoading
                ? '...'
                : routeData
                  ? routeData.deliveryRoute.durationText
                  : 'N/A'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Navigation className="w-4 h-4 text-forest-700 shrink-0" />
          <div>
            <p className="text-[10px] uppercase font-bold text-forest-800/60">Route Engine</p>
            <p className="font-semibold text-forest-900">
              {routeData?.provider === 'GOOGLE_ROUTES_API'
                ? 'Google Routes API'
                : 'PostGIS Road Estimate'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
