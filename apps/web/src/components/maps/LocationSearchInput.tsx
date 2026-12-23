'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MapPin, LocateFixed, Search, AlertCircle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { isGoogleMapsConfigured, loadGoogleMapsLibraries } from '@/lib/google-maps';

interface LocationSearchInputProps {
  latitude: number;
  longitude: number;
  addressLabel: string;
  onSelectLocation: (loc: { latitude: number; longitude: number; label: string }) => void;
  onAddressChange?: (address: string) => void;
  placeholder?: string;
}

const JAIPUR_PRESETS = [
  { label: 'C-Scheme Central, Jaipur', latitude: 26.911, longitude: 75.801 },
  { label: 'MI Road, Jaipur', latitude: 26.9154, longitude: 75.8095 },
  { label: 'Malviya Nagar, Jaipur', latitude: 26.8549, longitude: 75.8243 },
  { label: 'Vaishali Nagar, Jaipur', latitude: 26.9124, longitude: 75.7438 },
];

export function LocationSearchInput({
  latitude,
  longitude,
  addressLabel,
  onSelectLocation,
  onAddressChange,
  placeholder,
}: LocationSearchInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  const [query, setQuery] = useState(addressLabel);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [placesReady, setPlacesReady] = useState(false);

  useEffect(() => {
    setQuery(addressLabel);
  }, [addressLabel]);

  useEffect(() => {
    let active = true;
    let listener: google.maps.MapsEventListener | null = null;

    if (!isGoogleMapsConfigured() || !inputRef.current) return;

    loadGoogleMapsLibraries()
      .then((libs) => {
        if (!active || !libs || !inputRef.current) return;
        const autocomplete = new libs.places.Autocomplete(inputRef.current, {
          fields: ['formatted_address', 'geometry', 'name'],
          types: ['geocode', 'establishment'],
        });
        setPlacesReady(true);

        listener = autocomplete.addListener('place_changed', () => {
          const place = autocomplete.getPlace();
          const loc = place.geometry?.location;
          if (loc) {
            const label = place.formatted_address || place.name || 'Selected Location';
            setQuery(label);
            setGeoError(null);
            onSelectRef.current({
              latitude: Number(loc.lat().toFixed(6)),
              longitude: Number(loc.lng().toFixed(6)),
              label,
            });
          }
        });
      })
      .catch(() => {
        if (active) setPlacesReady(false);
      });

    return () => {
      active = false;
      if (listener) listener.remove();
    };
  }, []);

  const handleUseMyLocation = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const label = `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        setQuery(label);
        onSelectRef.current({
          latitude: lat,
          longitude: lng,
          label,
        });
      },
      (err) => {
        setLocating(false);
        setGeoError(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleManualResolve = () => {
    setGeoError(null);
    const trimmed = query.trim();
    if (!trimmed) return;

    const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        onSelectRef.current({ latitude: lat, longitude: lng, label: `${lat}, ${lng}` });
        return;
      }
    }

    const preset = JAIPUR_PRESETS.find((p) =>
      p.label.toLowerCase().includes(trimmed.toLowerCase()),
    );
    if (preset) {
      setQuery(preset.label);
      onSelectRef.current(preset);
    } else if (!placesReady) {
      setGeoError(
        'Enter "lat, lng", click a hub preset below, or configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY for Places Autocomplete.',
      );
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Input
            ref={inputRef}
            value={query}
            aria-label="Address search with Google Places Autocomplete"
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              onAddressChange?.(val);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !placesReady) {
                e.preventDefault();
                handleManualResolve();
              }
            }}
            placeholder={
              placeholder ||
              (placesReady
                ? 'Search address via Google Places Autocomplete or enter lat, lng...'
                : 'Search hub (e.g. C-Scheme, MI Road, Malviya Nagar) or enter lat, lng...')
            }
            className="pl-9 bg-cream-50"
          />
          <Search className="w-4 h-4 text-forest-700/60 absolute left-3 top-3 pointer-events-none" />
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="gap-1.5 border-cream-400 bg-cream-50 shrink-0"
        >
          <LocateFixed className="w-4 h-4 text-forest-700" />
          <span>{locating ? 'Locating...' : 'My Location'}</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-forest-800/60 font-semibold flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            <span>Quick Hubs:</span>
          </span>
          {JAIPUR_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setQuery(preset.label);
                setGeoError(null);
                onSelectRef.current(preset);
              }}
              className="px-2 py-0.5 rounded-md bg-cream-200/80 hover:bg-cream-300 text-forest-900 font-medium transition-colors"
            >
              {preset.label.replace(', Jaipur', '')}
            </button>
          ))}
        </div>

        <span className="font-mono text-forest-800/75" data-testid="pinned-coords">
          {placesReady ? 'Places Active • ' : ''}Pinned: {latitude.toFixed(4)},{' '}
          {longitude.toFixed(4)}
        </span>
      </div>

      {geoError && (
        <p className="text-[11px] text-amber-800 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{geoError}</span>
        </p>
      )}
    </div>
  );
}
