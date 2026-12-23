'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertCircle,
  RefreshCw,
  Bike,
  Thermometer,
  KeyRound,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { LiveTrackingMap } from '@/components/maps/LiveTrackingMap';
import { LiveGpsBroadcaster } from '@/components/volunteer/LiveGpsBroadcaster';
import { useAuth } from '@/contexts/AuthContext';
import { getEventsSocket } from '@/lib/socket';
import {
  ApiComputedRoutesResponse,
  ApiPickup,
  matchingApi,
  pickupsApi,
} from '@/lib/api-services';

const WORKFLOW_STEPS = [
  { key: 'RESERVATION_CONFIRMED', label: '1. Reservation Confirmed' },
  { key: 'VOLUNTEER_ASSIGNED', label: '2. Volunteer Assigned' },
  { key: 'REACHED_DONOR', label: '3. Reached Donor' },
  { key: 'PICKUP_VERIFIED', label: '4. Pickup Verified (OTP + Temp)' },
  { key: 'IN_TRANSIT', label: '5. Food In Transit' },
  { key: 'REACHED_NGO', label: '6. Reached NGO' },
  { key: 'DELIVERY_VERIFIED', label: '7. Delivery Verified' },
  { key: 'ORDER_COMPLETED', label: '8. Order Completed' },
] as const;

export default function LivePickupTrackingPage() {
  const params = useParams<{ pickupId: string }>();
  const pickupId = params?.pickupId;
  const { user, notify } = useAuth();

  const [pickup, setPickup] = useState<ApiPickup | null>(null);
  const [routeData, setRouteData] = useState<ApiComputedRoutesResponse | null>(null);
  const [liveVolunteerLoc, setLiveVolunteerLoc] = useState<{
    latitude: number;
    longitude: number;
    updatedAt?: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pickupRef = useRef<ApiPickup | null>(null);
  pickupRef.current = pickup;
  const lastRouteRecalcRef = useRef<{ lat: number; lng: number; at: number } | null>(null);

  // OTP + Temp handoff form state
  const [otpInput, setOtpInput] = useState('');
  const [tempInput, setTempInput] = useState('63.0');
  const [notesInput, setNotesInput] = useState('');

  const shellRole = (user?.role?.toLowerCase() as 'donor' | 'ngo' | 'volunteer' | 'admin') || 'ngo';
  const navItemsByRole = {
    donor: [
      { label: 'Overview', href: '/donor/dashboard', icon: CheckCircle2 },
      { label: 'Active Listings', href: '/donor/listings', icon: MapPin },
      { label: 'Rescue History', href: '/donor/history', icon: Clock },
    ],
    ngo: [
      { label: 'Overview', href: '/ngo/dashboard', icon: CheckCircle2 },
      { label: 'Discover Food', href: '/ngo/discover', icon: MapPin },
      { label: 'Active Reservations', href: '/ngo/reservations', icon: Clock },
      { label: 'Pickup Logs', href: '/ngo/pickups', icon: Bike },
    ],
    volunteer: [
      { label: 'Overview', href: '/volunteer/dashboard', icon: CheckCircle2 },
      { label: 'Available Tasks', href: '/volunteer/tasks', icon: MapPin },
      { label: 'Rescue History', href: '/volunteer/history', icon: Clock },
    ],
    admin: [
      { label: 'Overview', href: '/admin/dashboard', icon: CheckCircle2 },
      { label: 'User Directory', href: '/admin/users', icon: MapPin },
      { label: 'Listings Audit', href: '/admin/listings', icon: Clock },
    ],
  }[shellRole];

  const loadPickup = useCallback(async () => {
    if (!pickupId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await pickupsApi.getById(pickupId);
      const data = res.data;
      setPickup(data);

      const initialVolLoc =
        data.currentLat && data.currentLng
          ? {
              latitude: data.currentLat,
              longitude: data.currentLng,
              updatedAt: data.updatedAt,
            }
          : data.volunteerLocation
            ? {
                latitude: data.volunteerLocation.latitude,
                longitude: data.volunteerLocation.longitude,
                updatedAt: data.volunteerLastLocationUpdatedAt,
              }
            : null;
      setLiveVolunteerLoc(initialVolLoc);

      if (data.storageRequirement === 'REFRIGERATED') setTempInput('3.8');
      else if (data.storageRequirement === 'FROZEN') setTempInput('-18.0');
      else if (data.storageRequirement === 'ROOM_TEMPERATURE') setTempInput('22.0');
      else setTempInput('63.0');

      if (data.donorLocation && data.ngoLocation) {
        matchingApi
          .computeRoutes({
            origin: initialVolLoc
              ? { latitude: initialVolLoc.latitude, longitude: initialVolLoc.longitude }
              : data.donorLocation,
            pickupPoint: data.donorLocation,
            deliveryPoint: data.ngoLocation,
            travelMode: 'TWO_WHEELER',
          })
          .then((r) => setRouteData(r.data))
          .catch(() => setRouteData(null));
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load pickup tracking data.');
    } finally {
      setLoading(false);
    }
  }, [pickupId]);

  useEffect(() => {
    loadPickup();
  }, [loadPickup]);

  // Subscribe to real-time Socket.IO room for this pickup
  useEffect(() => {
    if (!pickupId || !user?.id) return;
    const socket = getEventsSocket();
    if (!socket) return;

    const joinRoom = () => {
      socket.emit('subscribeToPickup', { pickupId });
    };
    if (socket.connected) {
      joinRoom();
    } else {
      socket.once('connect', joinRoom);
    }

    const handleLocation = (payload: any) => {
      if (payload?.pickupId && payload.pickupId !== pickupId) return;
      if (typeof payload?.latitude === 'number' && typeof payload?.longitude === 'number') {
        const nextLoc = {
          latitude: payload.latitude,
          longitude: payload.longitude,
          updatedAt: payload.updatedAt || new Date().toISOString(),
        };
        setLiveVolunteerLoc(nextLoc);

        const activePickup = pickupRef.current;
        if (activePickup?.donorLocation && activePickup?.ngoLocation) {
          const prev = lastRouteRecalcRef.current;
          const now = Date.now();
          const movedEnough =
            !prev ||
            Math.abs(prev.lat - nextLoc.latitude) > 0.002 ||
            Math.abs(prev.lng - nextLoc.longitude) > 0.002;
          if (!prev || (movedEnough && now - prev.at > 15000)) {
            lastRouteRecalcRef.current = {
              lat: nextLoc.latitude,
              lng: nextLoc.longitude,
              at: now,
            };
            matchingApi
              .computeRoutes({
                origin: { latitude: nextLoc.latitude, longitude: nextLoc.longitude },
                pickupPoint: activePickup.donorLocation,
                deliveryPoint: activePickup.ngoLocation,
                travelMode: 'TWO_WHEELER',
              })
              .then((r) => setRouteData(r.data))
              .catch(() => undefined);
          }
        }
      }
    };

    const handleStatusChange = (payload: any) => {
      if (payload?.pickupId && payload.pickupId !== pickupId && payload?.id !== pickupId) return;
      loadPickup();
    };

    socket.on('volunteer:location_updated', handleLocation);
    socket.on('pickup:location_updated', handleLocation);
    socket.on('pickup:status_changed', handleStatusChange);
    socket.on('pickup:assigned', handleStatusChange);

    return () => {
      socket.off('connect', joinRoom);
      socket.off('volunteer:location_updated', handleLocation);
      socket.off('pickup:location_updated', handleLocation);
      socket.off('pickup:status_changed', handleStatusChange);
      socket.off('pickup:assigned', handleStatusChange);
    };
  }, [pickupId, user?.id, loadPickup]);

  const handleCheckpoint = async (eventType: 'REACHED_DONOR' | 'IN_TRANSIT' | 'REACHED_NGO') => {
    if (!pickupId) return;
    setBusy(true);
    try {
      await pickupsApi.recordEvent(pickupId, {
        eventType,
        latitude: liveVolunteerLoc?.latitude,
        longitude: liveVolunteerLoc?.longitude,
        notes: `Courier marked checkpoint ${eventType.replace('_', ' ')}`,
      });
      notify({
        type: 'success',
        title: 'Checkpoint updated',
        description: `Status transitioned to ${eventType.replace('_', ' ')}.`,
      });
      await loadPickup();
    } catch (err: any) {
      notify({ type: 'error', title: 'Update failed', description: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (mode: 'pickup' | 'delivery') => {
    if (!pickupId) return;
    setBusy(true);
    try {
      const payload = {
        otp: otpInput.trim(),
        temperatureCelsius: parseFloat(tempInput) || 20,
        latitude: liveVolunteerLoc?.latitude,
        longitude: liveVolunteerLoc?.longitude,
        notes: notesInput.trim() || undefined,
      };
      if (mode === 'pickup') {
        await pickupsApi.verifyPickup(pickupId, payload);
        notify({ type: 'success', title: 'Pickup OTP & temperature verified!' });
      } else {
        await pickupsApi.verifyDelivery(pickupId, payload);
        notify({ type: 'success', title: 'Delivery verified & order completed!' });
      }
      setOtpInput('');
      setNotesInput('');
      await loadPickup();
    } catch (err: any) {
      notify({ type: 'error', title: 'Verification failed', description: err.message });
    } finally {
      setBusy(false);
    }
  };

  const currentStageIndex = pickup?.workflowStage
    ? Math.max(
        0,
        WORKFLOW_STEPS.findIndex((s) => s.key === pickup.workflowStage),
      )
    : 0;

  const isVolunteerActor =
    user?.role === 'VOLUNTEER' && (!pickup?.volunteerUserId || pickup.volunteerUserId === user.id);
  const canVerifyPickup =
    Boolean(pickup) &&
    !pickup!.pickupVerifiedAt &&
    (user?.role === 'ADMIN' || isVolunteerActor || pickup!.donorUserId === user?.id);
  const canVerifyDelivery =
    Boolean(pickup) &&
    Boolean(pickup!.pickupVerifiedAt) &&
    !pickup!.deliveryVerifiedAt &&
    (user?.role === 'ADMIN' || isVolunteerActor || pickup!.ngoUserId === user?.id);

  return (
    <DashboardShell
      role={shellRole}
      title="Live Pickup & Delivery Tracking"
      description={
        pickup
          ? `${pickup.donorName} -> ${pickup.ngoName} • ${pickup.listingTitle}`
          : 'Real-time Socket.IO courier telemetry, OTP handoff & cold-chain verification'
      }
      navItems={navItemsByRole}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadPickup} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </Button>
          <Link href={`/${shellRole}/dashboard`}>
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Console</span>
            </Button>
          </Link>
        </div>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Card className="p-10 h-96 animate-pulse bg-cream-200/50" />
      ) : pickup ? (
        <div className="space-y-6">
          {/* 8-Step Delivery Workflow Progress */}
          <Card className="p-5 bg-cream-50 border-cream-300 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant={pickup.pickupStatus === 'COMPLETED' ? 'forest' : 'urgent'}>
                  {pickup.pickupStatus}
                </Badge>
                <span className="text-xs font-mono font-bold text-forest-800">
                  Stage: {pickup.workflowStage?.replace(/_/g, ' ')}
                </span>
              </div>
              {pickup.storageRequirement && (
                <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5" />
                  <span>Required: {pickup.storageRequirement.replace('_', ' ')}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {WORKFLOW_STEPS.map((step, idx) => {
                const done = idx <= currentStageIndex;
                return (
                  <div
                    key={step.key}
                    className={`p-2.5 rounded-xl border text-[11px] font-semibold leading-tight transition-colors ${
                      done
                        ? 'bg-forest-900 text-cream-50 border-forest-900'
                        : 'bg-cream-100 text-forest-800/60 border-cream-200'
                    }`}
                  >
                    {step.label}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Google Map + Markers + Route Polyline */}
          <LiveTrackingMap
            donorLocation={
              pickup.donorLocation
                ? {
                    latitude: pickup.donorLocation.latitude,
                    longitude: pickup.donorLocation.longitude,
                    label: pickup.donorName || 'Donor',
                  }
                : null
            }
            ngoLocation={
              pickup.ngoLocation
                ? {
                    latitude: pickup.ngoLocation.latitude,
                    longitude: pickup.ngoLocation.longitude,
                    label: pickup.ngoName || 'NGO',
                  }
                : null
            }
            volunteerLocation={liveVolunteerLoc}
            routeData={routeData}
            etaAt={pickup.etaAt}
            estimatedDistanceKm={pickup.estimatedDistanceKm}
            estimatedDurationMin={pickup.estimatedDurationMin}
          />

          {/* Volunteer GPS Broadcaster (shown to volunteer) */}
          {user?.role === 'VOLUNTEER' && pickup.pickupStatus !== 'COMPLETED' && (
            <LiveGpsBroadcaster
              pickupId={pickup.id}
              onLocationBroadcast={(coords) => setLiveVolunteerLoc(coords)}
            />
          )}

          {/* Action Controls & Details Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 bg-cream-50 border-cream-300 space-y-4 lg:col-span-2">
              <h3 className="font-serif text-lg font-bold text-forest-950">
                Handoff Checkpoints &amp; OTP Verification
              </h3>

              {/* Volunteer Checkpoint Buttons */}
              {(user?.role === 'VOLUNTEER' || user?.role === 'ADMIN') &&
                pickup.pickupStatus !== 'COMPLETED' && (
                  <div className="flex flex-wrap gap-2">
                    {!pickup.pickupVerifiedAt && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => handleCheckpoint('REACHED_DONOR')}
                      >
                        Mark Reached Donor
                      </Button>
                    )}
                    {pickup.pickupVerifiedAt && !pickup.deliveryVerifiedAt && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => handleCheckpoint('IN_TRANSIT')}
                        >
                          Mark In Transit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => handleCheckpoint('REACHED_NGO')}
                        >
                          Mark Reached NGO
                        </Button>
                      </>
                    )}
                  </div>
                )}

              {(canVerifyPickup || canVerifyDelivery) && (
                <div className="p-4 rounded-2xl bg-cream-100 border border-cream-200 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-forest-950">
                    <KeyRound className="w-4 h-4 text-emerald-700" />
                    <span>
                      {canVerifyPickup
                        ? 'Verify Donor Pickup (6-Digit OTP + Food Temperature)'
                        : 'Verify NGO Delivery (6-Digit OTP + Intake Temperature)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-forest-900 mb-1">
                        6-Digit OTP
                      </label>
                      <Input
                        value={otpInput}
                        maxLength={6}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="6-digit OTP"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-forest-900 mb-1">
                        Food Temp (°C)
                      </label>
                      <Input
                        type="number"
                        step="0.1"
                        value={tempInput}
                        onChange={(e) => setTempInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-forest-900 mb-1">
                        Inspection Notes
                      </label>
                      <Input
                        value={notesInput}
                        onChange={(e) => setNotesInput(e.target.value)}
                        placeholder="Thermal seal intact"
                      />
                    </div>
                  </div>

                  <Button
                    disabled={busy || otpInput.trim().length !== 6}
                    onClick={() => handleVerifyOtp(canVerifyPickup ? 'pickup' : 'delivery')}
                    className="gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {busy
                        ? 'Verifying...'
                        : canVerifyPickup
                          ? 'Confirm Pickup & Temperature'
                          : 'Confirm Delivery & Complete Order'}
                    </span>
                  </Button>
                </div>
              )}

              {/* Telemetry Event Timeline */}
              <div className="space-y-2 pt-2">
                <p className="text-xs font-bold uppercase tracking-wider text-forest-800/60">
                  Cold-Chain &amp; Dispatch Audit Events ({pickup.events?.length ?? 0})
                </p>
                {!pickup.events?.length ? (
                  <p className="text-xs text-forest-800/60">No events logged yet.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {pickup.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-xl bg-cream-100 border border-cream-200 text-xs flex items-start justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono font-bold text-forest-950">{ev.eventType}</p>
                          {ev.notes && <p className="text-forest-800/80 mt-0.5">{ev.notes}</p>}
                        </div>
                        <div className="text-right shrink-0 text-[11px] text-forest-800/70">
                          {ev.temperatureCelsius !== null && ev.temperatureCelsius !== undefined && (
                            <p className="font-mono font-bold text-emerald-800">
                              {ev.temperatureCelsius}°C
                            </p>
                          )}
                          <p>{new Date(ev.createdAt).toLocaleTimeString()}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {/* Stakeholder Details Card */}
            <Card className="p-5 bg-cream-50 border-cream-300 space-y-4 text-xs">
              <h3 className="font-serif text-lg font-bold text-forest-950">Dispatch Metadata</h3>
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-cream-100 border border-cream-200">
                  <p className="text-[10px] font-bold uppercase text-forest-800/60">Donor Origin</p>
                  <p className="font-semibold text-forest-950 mt-0.5">{pickup.donorName}</p>
                  <p className="text-forest-800/75">{pickup.donorAddress}</p>
                </div>
                <div className="p-3 rounded-xl bg-cream-100 border border-cream-200">
                  <p className="text-[10px] font-bold uppercase text-forest-800/60">NGO Destination</p>
                  <p className="font-semibold text-forest-950 mt-0.5">{pickup.ngoName}</p>
                  <p className="text-forest-800/75">{pickup.ngoAddress}</p>
                </div>
                <div className="p-3 rounded-xl bg-cream-100 border border-cream-200">
                  <p className="text-[10px] font-bold uppercase text-forest-800/60">Assigned Courier</p>
                  <p className="font-semibold text-forest-950 mt-0.5">
                    {pickup.volunteerName || 'Awaiting volunteer claim'}
                  </p>
                  {pickup.volunteerVehicleType && (
                    <p className="text-forest-800/75">
                      {pickup.volunteerVehicleType} &bull;{' '}
                      {pickup.volunteerThermalCapable ? 'Thermal Equipped' : 'Ambient'}
                    </p>
                  )}
                </div>
              </div>
            </Card>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
