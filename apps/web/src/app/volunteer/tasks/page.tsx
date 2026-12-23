'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  MapPin,
  History,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Thermometer,
  KeyRound,
  Navigation,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { LiveGpsBroadcaster } from '@/components/volunteer/LiveGpsBroadcaster';
import { useAuth } from '@/contexts/AuthContext';
import { ApiPickup, pickupsApi } from '@/lib/api-services';

export default function VolunteerTasksPage() {
  const { user, notify } = useAuth();
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [otpModal, setOtpModal] = useState<{
    pickupId: string;
    mode: 'pickup' | 'delivery' | 'temperature';
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [temperature, setTemperature] = useState('63.0');
  const [notes, setNotes] = useState('');

  const navItems = [
    { label: 'Overview', href: '/volunteer/dashboard', icon: LayoutDashboard },
    { label: 'Available Tasks', href: '/volunteer/tasks', icon: MapPin },
    { label: 'Rescue History', href: '/volunteer/history', icon: History },
  ];

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await pickupsApi.getAll();
      const active = (res.data || []).filter((p) => p.pickupStatus !== 'COMPLETED');
      setPickups(active);
    } catch (err: any) {
      setError(err.message || 'Unable to load volunteer pickup tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleAssignSelf = async (pickupId: string) => {
    setBusyId(pickupId);
    try {
      await pickupsApi.assignVolunteer(pickupId);
      notify({
        type: 'success',
        title: 'Task accepted',
        description: 'Open Live Track to share GPS and verify donor OTP.',
      });
      await loadTasks();
    } catch (err: any) {
      notify({ type: 'error', title: 'Could not claim task', description: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckpoint = async (
    pickupId: string,
    eventType: 'REACHED_DONOR' | 'IN_TRANSIT' | 'REACHED_NGO',
  ) => {
    setBusyId(pickupId);
    try {
      await pickupsApi.recordEvent(pickupId, {
        eventType,
        notes: `Checkpoint marked from volunteer tasks console`,
      });
      notify({ type: 'success', title: `Checkpoint: ${eventType.replace('_', ' ')}` });
      await loadTasks();
    } catch (err: any) {
      notify({ type: 'error', title: 'Checkpoint update failed', description: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModal) return;

    setBusyId(otpModal.pickupId);
    const tempNum = parseFloat(temperature) || 20;
    try {
      if (otpModal.mode === 'pickup') {
        await pickupsApi.verifyPickup(otpModal.pickupId, {
          otp: otpCode.trim(),
          temperatureCelsius: tempNum,
          notes: notes.trim() || undefined,
        });
        notify({ type: 'success', title: 'Pickup OTP & temperature verified', description: 'Batch is now in transit.' });
      } else if (otpModal.mode === 'delivery') {
        await pickupsApi.verifyDelivery(otpModal.pickupId, {
          otp: otpCode.trim(),
          temperatureCelsius: tempNum,
          notes: notes.trim() || undefined,
        });
        notify({
          type: 'success',
          title: 'Delivery completed!',
          description: 'Impact record & CO2 abatement updated.',
        });
      } else {
        const res = await pickupsApi.recordTemperature(otpModal.pickupId, {
          temperatureCelsius: tempNum,
          stage: 'TRANSIT',
          notes: notes.trim() || undefined,
        });
        notify({
          type: res.data.temperatureCompliant ? 'success' : 'error',
          title: res.data.temperatureCompliant
            ? 'Cold-chain temperature compliant'
            : 'Temperature out of safe range!',
          description: `Logged ${tempNum}°C for ${res.data.storageRequirement}.`,
        });
      }
      setOtpModal(null);
      setOtpCode('');
      setNotes('');
      await loadTasks();
    } catch (err: any) {
      notify({ type: 'error', title: 'Action failed', description: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const firstActiveId = pickups.find((p) => p.volunteerUserId === user?.id)?.id;

  return (
    <DashboardShell
      role="volunteer"
      title="Available &amp; Active Dispatch Tasks"
      description="Claim open pickup dispatches, broadcast live GPS location, verify OTPs, and validate food temperatures."
      navItems={navItems}
      actions={
        <Button variant="outline" size="sm" onClick={loadTasks} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Tasks</span>
        </Button>
      }
    >
      <LiveGpsBroadcaster pickupId={firstActiveId} />

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {otpModal && (
        <Card className="p-6 bg-cream-50 border-forest-800 space-y-4">
          <h3 className="font-serif text-lg font-bold text-forest-950">
            {otpModal.mode === 'pickup'
              ? 'Verify Donor Pickup OTP & Safe Temperature'
              : otpModal.mode === 'delivery'
                ? 'Verify Shelter Delivery OTP'
                : 'Log Transit Food Temperature'}
          </h3>
          <form onSubmit={handleActionSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            {otpModal.mode !== 'temperature' && (
              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  6-Digit OTP
                </label>
                <Input
                  required
                  minLength={6}
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit code"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Measured Temp (°C)
              </label>
              <Input
                type="number"
                step="0.1"
                required
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Notes (optional)
              </label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Sealed thermal container check"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOtpModal(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busyId === otpModal.pickupId}>
                {busyId === otpModal.pickupId ? 'Submitting...' : 'Submit Verification'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <Card key={i} className="p-6 h-56 animate-pulse bg-cream-200/50" />
          ))}
        </div>
      ) : pickups.length === 0 ? (
        <Card className="p-10 text-center space-y-2 bg-cream-50">
          <MapPin className="w-10 h-10 text-forest-700/50 mx-auto" />
          <h3 className="font-serif text-xl font-bold text-forest-950">No Active Pickup Tasks</h3>
          <p className="text-xs text-forest-800/70">
            All scheduled rescue tasks are currently completed or awaiting new reservations.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pickups.map((task) => {
            const isAssignedToMe = task.volunteerUserId === user?.id;
            return (
              <Card key={task.id} className="p-6 bg-cream-50 border-cream-300 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant={isAssignedToMe ? 'forest' : 'urgent'}>
                    {task.pickupStatus} &bull; {task.estimatedDistanceKm ?? 0} km
                  </Badge>
                  <span className="text-xs font-mono text-forest-800/70">
                    ~{task.estimatedDurationMin ?? 15} mins
                  </span>
                </div>

                <div>
                  <h3 className="font-serif text-lg font-bold text-forest-950">
                    {task.listingTitle || 'Food Rescue Batch'}
                  </h3>
                </div>

                <div className="space-y-2 text-xs p-3.5 bg-cream-100 rounded-xl">
                  <div>
                    <span className="text-forest-800/60 block uppercase font-bold text-[10px]">
                      Pickup Origin:
                    </span>
                    <p className="font-semibold text-forest-950">{task.donorName}</p>
                  </div>
                  <div className="pt-2 border-t border-cream-200">
                    <span className="text-forest-800/60 block uppercase font-bold text-[10px]">
                      NGO Destination:
                    </span>
                    <p className="font-semibold text-forest-950">{task.ngoName}</p>
                  </div>
                </div>

                {!task.volunteerId ? (
                  <Button
                    disabled={busyId === task.id}
                    onClick={() => handleAssignSelf(task.id)}
                    className="w-full justify-center text-xs gap-1.5"
                  >
                    <span>{busyId === task.id ? 'Accepting...' : 'Accept Task & Reserve Route'}</span>
                  </Button>
                ) : isAssignedToMe ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {!task.pickupVerifiedAt ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === task.id}
                            onClick={() => handleCheckpoint(task.id, 'REACHED_DONOR')}
                            className="text-xs"
                          >
                            Reached Donor
                          </Button>
                          <Button
                            size="sm"
                            className="flex-1 text-xs gap-1.5"
                            onClick={() => setOtpModal({ pickupId: task.id, mode: 'pickup' })}
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Verify Pickup OTP</span>
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === task.id}
                            onClick={() => handleCheckpoint(task.id, 'REACHED_NGO')}
                            className="text-xs"
                          >
                            Reached NGO
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs gap-1"
                            onClick={() => setOtpModal({ pickupId: task.id, mode: 'temperature' })}
                          >
                            <Thermometer className="w-3.5 h-3.5" />
                            <span>Temp</span>
                          </Button>
                          <Button
                            size="sm"
                            className="flex-1 text-xs gap-1.5"
                            onClick={() => setOtpModal({ pickupId: task.id, mode: 'delivery' })}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Deliver OTP</span>
                          </Button>
                        </>
                      )}
                    </div>

                    <Link href={`/track/${task.id}`} className="block">
                      <Button size="sm" variant="outline" className="w-full text-xs gap-1.5 border-cream-400">
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Open Live Tracking Map</span>
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <p className="text-xs text-forest-800/60 italic">Assigned to another courier</p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
