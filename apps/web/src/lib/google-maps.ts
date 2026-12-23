'use client';

import { importLibrary, setOptions } from '@googlemaps/js-api-loader';

let configured = false;
let loadError: string | null = null;
let loadPromise: Promise<{
  maps: google.maps.MapsLibrary;
  places: google.maps.PlacesLibrary;
} | null> | null = null;

export function getGoogleMapsApiKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();
}

export function isGoogleMapsConfigured(): boolean {
  const key = getGoogleMapsApiKey();
  return Boolean(key && !key.toLowerCase().startsWith('your_'));
}

export async function loadGoogleMapsLibraries(): Promise<{
  maps: google.maps.MapsLibrary;
  places: google.maps.PlacesLibrary;
} | null> {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey || apiKey.toLowerCase().startsWith('your_')) {
    return null;
  }

  if (loadError) {
    throw new Error(loadError);
  }

  if (!configured) {
    setOptions({
      key: apiKey,
      v: 'weekly',
      libraries: ['places'],
    });
    configured = true;
  }

  if (!loadPromise) {
    loadPromise = Promise.all([importLibrary('maps'), importLibrary('places')])
      .then(([maps, places]) => ({ maps, places }))
      .catch((err: any) => {
        const message: string = err?.message || 'Failed to load Google Maps JavaScript API.';
        loadError = message;
        loadPromise = null;
        throw new Error(message);
      });
  }

  return loadPromise;
}
