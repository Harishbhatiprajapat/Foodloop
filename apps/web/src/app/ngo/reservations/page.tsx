'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Compass,
  BookmarkCheck,
  Truck,
  Bike,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  XCircle,
  Navigation,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { ApiPickup, ApiReservation, pickupsApi, reservationsApi } from '@/lib/api-services';

export default function NgoReservationsPage() {
  const { notify } = useAuth();
  const [reservations, setReservations] = useState<ApiReservation[]>([]);
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [issuedOtps, setIssuedOtps] = useState<Record<string, string>>({});

  const navItems = [
    { label: 'Overview', href: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Discover Food', href: '/ngo/discover', icon: Compass },
    { label: 'Active Reservations', href: '/ngo/reservations', icon: BookmarkCheck },
    { label: 'Pickup Logs', href: '/ngo/pickups', icon: Truck },
  ];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resRes, pickupsRes] = await Promise.all([
        reservationsApi.getAll(),
        pickupsApi.getAll(),
      ]);
      setReservations(resRes.data || []);
      setPickups(pickupsRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load reservations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pickupByReservation = new Map(pickups.map((p) => [p.reservationId, p]));

  const handleSchedulePickup = async (reservationId: string) => {
    setBusyId(reservationId);
    try {
      const res = await pickupsApi.create({ reservationId });
      if (res.data.deliveryOtp) {
        setIssuedOtps((prev) => ({ ...prev, [reservationId]: res.data.deliveryOtp! }));
      }
      notify({
        type: 'success',
        title: 'Pickup dispatch scheduled',
        description: res.data.deliveryOtp
          ? `Shelter Delivery OTP: ${res.data.deliveryOtp}`
          : 'Awaiting volunteer courier assignment.',
      });
      await loadData();
    } catch (err: any) {
      notify({
        type: 'error',
        title: 'Cannot schedule pickup',
        description: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (reservationId: string) => {
    setBusyId(reservationId);
    try {
      await reservationsApi.cancel(reservationId, 'Cancelled from NGO reservation console');
      notify({
        type: 'info',
        title: 'Reservation cancelled',
        description: 'Reserved quantity was atomically restored to the listing.',
      });
      await loadData();
    } catch (err: any) {
      notify({
        type: 'error',
        title: 'Cancellation failed',
        description: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardShell
      role="ngo"
      title="Food Reservations & Dispatch"
      description="Track claimed batches, schedule volunteer pickups, view delivery OTPs, or release unclaimed allocations."
      navItems={navItems}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>
          <Link href="/ngo/discover">
            <Button variant="outline" size="sm" className="gap-2 border-cream-400 bg-cream-50">
              <Compass className="w-4 h-4" />
              <span>Discover More</span>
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
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <Card key={i} className="p-6 h-44 animate-pulse bg-cream-200/50" />
          ))}
        </div>
      ) : reservations.length === 0 ? (
        <Card className="p-10 text-center space-y-3 bg-cream-50">
          <BookmarkCheck className="w-10 h-10 text-forest-700/50 mx-auto" />
          <h3 className="font-serif text-xl font-bold text-forest-950">No Reservations Yet</h3>
          <p className="text-xs text-forest-800/70">
            Browse available surplus meals in Food Discovery to reserve your shelter allocation.
          </p>
          <Link href="/ngo/discover">
            <Button size="sm">Open Food Discovery</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-6">
          {reservations.map((res) => {
            const pickup = pickupByReservation.get(res.id);
            const deliveryOtp = issuedOtps[res.id];
            const canCancel = ['PENDING', 'CONFIRMED', 'ASSIGNED_TO_VOLUNTEER'].includes(res.status);

            return (
              <Card key={res.id} className="p-6 bg-cream-50 border-cream-300 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-cream-200 gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={res.status === 'COMPLETED' ? 'forest' : 'urgent'}>
                        {res.status}
                      </Badge>
                      {pickup && (
                        <Badge variant="sage">Pickup: {pickup.pickupStatus}</Badge>
                      )}
                      <span className="text-xs font-mono text-forest-800/70">
                        {res.id.slice(0, 8)}
                      </span>
                    </div>
                    <h3 className="font-serif text-xl font-bold text-forest-950 mt-1">
                      {res.donorName || 'Donor'} &rarr; {res.listingTitle || 'Food Batch'}
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-forest-800 bg-cream-200 px-3 py-1.5 rounded-xl shrink-0">
                    {res.reservedQuantity} Portions
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                  <div className="space-y-1">
                    <span className="text-forest-800/60 font-semibold uppercase tracking-wider block">
                      Reserved &amp; Expiry
                    </span>
                    <p className="font-semibold text-forest-950">
                      Reserved: {new Date(res.reservedAt).toLocaleString()}
                    </p>
                    <p className="text-forest-800/80">
                      Expires: {new Date(res.expiresAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-forest-800/60 font-semibold uppercase tracking-wider block">
                      Courier Dispatch
                    </span>
                    {pickup ? (
                      <>
                        <p className="font-semibold text-forest-950 flex items-center gap-1.5">
                          <Bike className="w-4 h-4 text-emerald-700" />
                          <span>
                            {pickup.volunteerId ? 'Volunteer Assigned' : 'Awaiting Volunteer'}
                          </span>
                        </p>
                        <p className="text-forest-800/80">
                          {pickup.estimatedDistanceKm ?? 0} km • ~{pickup.estimatedDurationMin ?? 15} mins
                        </p>
                      </>
                    ) : (
                      <p className="text-forest-800/70">Pickup not yet scheduled</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <span className="text-forest-800/60 font-semibold uppercase tracking-wider block">
                      Shelter Delivery OTP
                    </span>
                    {deliveryOtp ? (
                      <>
                        <p className="font-mono text-lg font-bold text-emerald-800">{deliveryOtp}</p>
                        <p className="text-forest-800/80">Share with courier at intake dock</p>
                      </>
                    ) : pickup?.deliveryVerifiedAt ? (
                      <p className="font-semibold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Delivery Verified</span>
                      </p>
                    ) : (
                      <p className="text-forest-800/70">
                        {pickup ? 'OTP generated securely on creation' : 'Issued when scheduling pickup'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-cream-200">
                  {!pickup && res.status === 'CONFIRMED' && (
                    <Button
                      size="sm"
                      disabled={busyId === res.id}
                      onClick={() => handleSchedulePickup(res.id)}
                      className="gap-1.5 text-xs"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>{busyId === res.id ? 'Scheduling...' : 'Schedule Courier Pickup'}</span>
                    </Button>
                  )}

                  {pickup && (
                    <>
                      <Link href={`/track/${pickup.id}`}>
                        <Button size="sm" className="text-xs gap-1.5">
                          <Navigation className="w-3.5 h-3.5" />
                          <span>Live Track</span>
                        </Button>
                      </Link>
                      <Link href="/ngo/pickups">
                        <Button size="sm" variant="outline" className="text-xs border-cream-400">
                          Pickup Telemetry
                        </Button>
                      </Link>
                    </>
                  )}

                  {canCancel && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === res.id}
                      onClick={() => handleCancel(res.id)}
                      className="text-xs text-terracotta-700 hover:bg-terracotta-50 gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Reservation</span>
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
