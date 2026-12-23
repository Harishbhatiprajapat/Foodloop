'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LocateFixed, Radio, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { getEventsSocket } from '@/lib/socket';
import { volunteersApi } from '@/lib/api-services';

interface LiveGpsBroadcasterProps {
  pickupId?: string;
  onLocationBroadcast?: (coords: { latitude: number; longitude: number; updatedAt: string }) => void;
}

export function LiveGpsBroadcaster({ pickupId, onLocationBroadcast }: LiveGpsBroadcasterProps) {
  const { user, notify } = useAuth();
  const [consentGranted, setConsentGranted] = useState(false);
  const [watching, setWatching] = useState(false);
  const [permissionState, setPermissionState] = useState<string>('prompt');
  const [lastCoords, setLastCoords] = useState<{
    latitude: number;
    longitude: number;
    updatedAt: string;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          setPermissionState(status.state);
          status.onchange = () => setPermissionState(status.state);
        })
        .catch(() => {
          // Permissions API not supported on all browsers
        });
    }

    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const broadcastCoordinates = async (latitude: number, longitude: number) => {
    const updatedAt = new Date().toISOString();
    const payload = { latitude, longitude, updatedAt };
    setLastCoords(payload);
    if (onLocationBroadcast) {
      onLocationBroadcast(payload);
    }

    const socket = getEventsSocket();
    if (socket?.connected) {
      socket.emit('volunteer:location_update', {
        pickupId,
        latitude,
        longitude,
      });
    }

    const volunteerId = user?.profiles?.volunteer?.id;
    if (volunteerId) {
      await volunteersApi
        .updateStatus(volunteerId, {
          isAvailable: true,
          latitude,
          longitude,
        })
        .catch(() => undefined);
    }
  };

  const handleStartLiveTracking = () => {
    setGpsError(null);
    if (!consentGranted) {
      setGpsError('Please check location sharing consent before enabling live GPS.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Browser Geolocation API is not supported on this device.');
      return;
    }

    setWatching(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPermissionState('granted');
        broadcastCoordinates(lat, lng);
      },
      (err) => {
        setWatching(false);
        setPermissionState('denied');
        setGpsError(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );

    notify({
      type: 'success',
      title: 'Live GPS tracking enabled',
      description: 'Broadcasting real-time courier location over Socket.IO.',
    });
  };

  const handleStopTracking = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setWatching(false);
  };

  const handleSinglePing = () => {
    setGpsError(null);
    if (!consentGranted) {
      setGpsError('Please grant location sharing consent first.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Browser Geolocation API is unavailable.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        broadcastCoordinates(lat, lng);
        notify({
          type: 'success',
          title: 'GPS coordinates updated',
          description: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        });
      },
      (err) => {
        setGpsError(err.message || 'Unable to acquire current position.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <Card className="p-4 sm:p-5 bg-cream-50 border-cream-300 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className={`w-4 h-4 ${watching ? 'text-emerald-600 animate-pulse' : 'text-forest-700'}`} />
          <span className="text-xs font-bold uppercase tracking-wider text-forest-950">
            Live Courier GPS Telemetry
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={permissionState === 'granted' ? 'forest' : 'outline'}>
            Permission: {permissionState}
          </Badge>
          {watching && (
            <Badge variant="sage" className="bg-emerald-100 text-emerald-800 border-emerald-300">
              Streaming Live
            </Badge>
          )}
        </div>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-forest-900 cursor-pointer bg-cream-100 p-3 rounded-xl border border-cream-200">
        <input
          type="checkbox"
          checked={consentGranted}
          onChange={(e) => setConsentGranted(e.target.checked)}
          className="mt-0.5 rounded border-cream-400"
        />
        <span>
          I consent to share my browser GPS coordinates in real time with the donor, recipient NGO,
          and platform operations while completing active rescue dispatches.
        </span>
      </label>

      {gpsError && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{gpsError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-forest-800/80">
          {lastCoords ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-emerald-800 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {lastCoords.latitude.toFixed(4)}, {lastCoords.longitude.toFixed(4)} at{' '}
                {new Date(lastCoords.updatedAt).toLocaleTimeString()}
              </span>
            </span>
          ) : (
            <span>No live GPS ping sent in this session yet.</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleSinglePing}
            className="text-xs gap-1.5 border-cream-400"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>Send Single Ping</span>
          </Button>
          {watching ? (
            <Button type="button" size="sm" variant="destructive" onClick={handleStopTracking} className="text-xs">
              Stop GPS Stream
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={handleStartLiveTracking} className="text-xs gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              <span>Start Live GPS Stream</span>
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
