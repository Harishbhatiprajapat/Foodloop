'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Navigation,
  Bike,
  Building2,
  HeartHandshake,
  Clock,
  Route,
  Loader2,
  Plus,
  Minus,
  LocateFixed,
} from 'lucide-react';
import { isGoogleMapsConfigured, loadGoogleMapsLibraries } from '@/lib/google-maps';
import { ApiComputedRoutesResponse } from '@/lib/api-services';

interface LiveTrackingMapProps {
  donorLocation: { latitude: number; longitude: number; label: string } | null;
  ngoLocation: { latitude: number; longitude: number; label: string } | null;
  volunteerLocation: { latitude: number; longitude: number; updatedAt?: string | null } | null;
  routeData: ApiComputedRoutesResponse | null;
  etaAt?: string | null;
  estimatedDistanceKm?: number | null;
  estimatedDurationMin?: number | null;
}

export function LiveTrackingMap({
  donorLocation,
  ngoLocation,
  volunteerLocation,
  routeData,
  etaAt,
  estimatedDistanceKm,
  estimatedDurationMin,
}: LiveTrackingMapProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const volunteerMarkerRef = useRef<google.maps.Marker | null>(null);
  const staticOverlaysRef = useRef<Array<google.maps.Marker | google.maps.Polyline>>([]);
  const hasFittedBoundsRef = useRef(false);

  const mapsConfigured = isGoogleMapsConfigured();
  const [mapState, setMapState] = useState<'loading' | 'ready' | 'fallback' | 'error'>(
    mapsConfigured ? 'loading' : 'fallback',
  );
  const [mapError, setMapError] = useState<string | null>(null);

  const centerPoint = volunteerLocation ||
    donorLocation ||
    ngoLocation || { latitude: 26.905, longitude: 75.805 };

  const recenterMap = () => {
    const map = mapInstanceRef.current;
    if (!map || typeof google === 'undefined') return;
    const bounds = new google.maps.LatLngBounds();
    let count = 0;
    if (donorLocation) {
      bounds.extend({ lat: donorLocation.latitude, lng: donorLocation.longitude });
      count++;
    }
    if (ngoLocation) {
      bounds.extend({ lat: ngoLocation.latitude, lng: ngoLocation.longitude });
      count++;
    }
    if (volunteerLocation) {
      bounds.extend({ lat: volunteerLocation.latitude, lng: volunteerLocation.longitude });
      count++;
    }
    if (count > 0) {
      map.fitBounds(bounds, 56);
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
          center: { lat: centerPoint.latitude, lng: centerPoint.longitude },
          zoom: 13,
          disableDefaultUI: true,
          clickableIcons: false,
        });
        mapInstanceRef.current = map;
        hasFittedBoundsRef.current = false;
        setMapState('ready');
      })
      .catch((err: any) => {
        if (!cancelled) {
          setMapError(err?.message || 'Google Maps failed to load.');
          setMapState('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mapsConfigured]);

  // Render static donor/NGO markers & road route polylines
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (mapState !== 'ready' || !map || typeof google === 'undefined') return;

    staticOverlaysRef.current.forEach((o) => o.setMap(null));
    staticOverlaysRef.current = [];

    if (donorLocation) {
      staticOverlaysRef.current.push(
        new google.maps.Marker({
          map,
          position: { lat: donorLocation.latitude, lng: donorLocation.longitude },
          title: `Donor Pickup: ${donorLocation.label}`,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: '#2b6b44',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          },
        }),
      );
    }

    if (ngoLocation) {
      staticOverlaysRef.current.push(
        new google.maps.Marker({
          map,
          position: { lat: ngoLocation.latitude, lng: ngoLocation.longitude },
          title: `NGO Drop-off: ${ngoLocation.label}`,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 9,
            fillColor: '#143423',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          },
        }),
      );
    }

    if (routeData?.pickupRoute?.path?.length) {
      staticOverlaysRef.current.push(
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
      staticOverlaysRef.current.push(
        new google.maps.Polyline({
          map,
          path: routeData.deliveryRoute.path,
          strokeColor: '#1c442d',
          strokeOpacity: 0.95,
          strokeWeight: 4,
        }),
      );
    }

    if (!hasFittedBoundsRef.current) {
      recenterMap();
      hasFittedBoundsRef.current = true;
    }
  }, [mapState, donorLocation, ngoLocation, routeData]);

  // Smoothly update volunteer courier marker on live Socket.IO GPS updates without resetting zoom/static pins
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (mapState !== 'ready' || !map || typeof google === 'undefined') return;

    if (!volunteerLocation) {
      if (volunteerMarkerRef.current) {
        volunteerMarkerRef.current.setMap(null);
        volunteerMarkerRef.current = null;
      }
      return;
    }

    const pos = { lat: volunteerLocation.latitude, lng: volunteerLocation.longitude };
    if (volunteerMarkerRef.current) {
      volunteerMarkerRef.current.setPosition(pos);
    } else {
      volunteerMarkerRef.current = new google.maps.Marker({
        map,
        position: pos,
        title: 'Volunteer Live GPS',
        icon: {
          path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 6,
          fillColor: '#0284c7',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
        zIndex: 100,
      });
    }
  }, [mapState, volunteerLocation]);

  const handleZoom = (delta: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const current = map.getZoom() ?? 13;
    map.setZoom(Math.max(8, Math.min(18, current + delta)));
  };

  // Projection for fallback radar when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is absent
  const points = [donorLocation, ngoLocation, volunteerLocation].filter(Boolean) as Array<{
    latitude: number;
    longitude: number;
  }>;
  const minLat = points.length ? Math.min(...points.map((p) => p.latitude)) : 26.88;
  const maxLat = points.length ? Math.max(...points.map((p) => p.latitude)) : 26.93;
  const minLng = points.length ? Math.min(...points.map((p) => p.longitude)) : 75.78;
  const maxLng = points.length ? Math.max(...points.map((p) => p.longitude)) : 75.83;
  const latSpan = Math.max(0.015, (maxLat - minLat) * 1.45);
  const lngSpan = Math.max(0.015, (maxLng - minLng) * 1.45);
  const midLat = (minLat + maxLat) / 2;
  const midLng = (minLng + maxLng) / 2;

  const project = (lat: number, lng: number) => ({
    x: Math.max(10, Math.min(90, 50 + ((lng - midLng) / lngSpan) * 70)),
    y: Math.max(14, Math.min(86, 50 - ((lat - midLat) / latSpan) * 68)),
  });

  const donorPt = donorLocation ? project(donorLocation.latitude, donorLocation.longitude) : null;
  const ngoPt = ngoLocation ? project(ngoLocation.latitude, ngoLocation.longitude) : null;
  const volPt = volunteerLocation
    ? project(volunteerLocation.latitude, volunteerLocation.longitude)
    : null;

  return (
    <div className="space-y-3">
      <div className="relative h-[380px] w-full rounded-2xl overflow-hidden border border-cream-300 bg-forest-950 shadow-sm">
        <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-2 rounded-full bg-forest-950/90 border border-forest-700 px-3 py-1 text-[11px] text-cream-50 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>
            {mapState === 'ready'
              ? 'Google Maps Live Courier Telemetry'
              : 'Live PostGIS Courier Tracking Radar'}
          </span>
        </div>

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
              onClick={recenterMap}
              aria-label="Recenter tracking map"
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
                <Loader2 className="w-5 h-5 animate-spin text-emerald-300" />
                <span>Loading Google Map...</span>
              </div>
            )}
          </>
        ) : (
          <div className="relative w-full h-full bg-[radial-gradient(circle_at_center,rgba(43,107,68,0.28)_0%,rgba(10,29,19,0.98)_75%)]">
            <div className="absolute inset-0 opacity-20 pointer-events-none bg-[linear-gradient(to_right,#52b788_1px,transparent_1px),linear-gradient(to_bottom,#52b788_1px,transparent_1px)] [background-size:40px_40px]" />

            {mapState === 'error' && mapError && (
              <div className="absolute top-12 left-3 z-20 rounded-lg bg-amber-950/90 border border-amber-500/40 px-2.5 py-1 text-[10px] text-amber-200">
                Google Maps fallback active ({mapError})
              </div>
            )}

            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {volPt && donorPt && (
                <line
                  x1={`${volPt.x}%`}
                  y1={`${volPt.y}%`}
                  x2={`${donorPt.x}%`}
                  y2={`${donorPt.y}%`}
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
              )}
              {donorPt && ngoPt && (
                <line
                  x1={`${donorPt.x}%`}
                  y1={`${donorPt.y}%`}
                  x2={`${ngoPt.x}%`}
                  y2={`${ngoPt.y}%`}
                  stroke="#34d399"
                  strokeWidth="3"
                />
              )}
            </svg>

            {donorPt && donorLocation && (
              <div
                style={{ left: `${donorPt.x}%`, top: `${donorPt.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
              >
                <div className="w-9 h-9 rounded-full bg-emerald-700 border-2 border-white text-white flex items-center justify-center shadow-lg">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-forest-950/90 text-[10px] text-cream-100 font-semibold whitespace-nowrap">
                  Donor: {donorLocation.label}
                </span>
              </div>
            )}

            {ngoPt && ngoLocation && (
              <div
                style={{ left: `${ngoPt.x}%`, top: `${ngoPt.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
              >
                <div className="w-9 h-9 rounded-full bg-forest-900 border-2 border-emerald-300 text-emerald-200 flex items-center justify-center shadow-lg">
                  <HeartHandshake className="w-4 h-4" />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-forest-950/90 text-[10px] text-cream-100 font-semibold whitespace-nowrap">
                  NGO: {ngoLocation.label}
                </span>
              </div>
            )}

            {volPt && volunteerLocation && (
              <div
                style={{ left: `${volPt.x}%`, top: `${volPt.y}%` }}
                data-testid="live-courier-marker"
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-20 transition-all duration-500"
              >
                <div className="w-10 h-10 rounded-full bg-sky-600 border-2 border-white text-white flex items-center justify-center shadow-xl animate-pulse">
                  <Bike className="w-5 h-5" />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-sky-950/95 text-[10px] text-sky-200 font-bold whitespace-nowrap">
                  Live Courier ({volunteerLocation.latitude.toFixed(4)},{' '}
                  {volunteerLocation.longitude.toFixed(4)})
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ETA & Route Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs p-4 rounded-2xl bg-cream-50 border border-cream-300">
        <div className="flex items-center gap-2.5">
          <Route className="w-4 h-4 text-forest-700 shrink-0" />
          <div>
            <p className="text-[10px] uppercase font-bold text-forest-800/60">Route Distance</p>
            <p className="font-bold text-forest-950">
              {routeData?.deliveryRoute?.distanceKm ?? estimatedDistanceKm ?? 0} km
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
          <div>
            <p className="text-[10px] uppercase font-bold text-forest-800/60">Estimated Arrival</p>
            <p className="font-bold text-forest-950">
              {routeData?.deliveryRoute?.durationText ||
                (estimatedDurationMin ? `~${estimatedDurationMin} min` : 'Calculating...')}
              {etaAt
                ? ` (${new Date(etaAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Navigation className="w-4 h-4 text-sky-700 shrink-0" />
          <div>
            <p className="text-[10px] uppercase font-bold text-forest-800/60">Last Courier GPS</p>
            <p className="font-mono font-semibold text-forest-950" data-testid="last-courier-gps">
              {volunteerLocation
                ? `${volunteerLocation.latitude.toFixed(4)}, ${volunteerLocation.longitude.toFixed(4)}`
                : 'Awaiting GPS ping'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
