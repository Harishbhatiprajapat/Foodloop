'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  MapPin,
  History,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  Navigation,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LiveGpsBroadcaster } from '@/components/volunteer/LiveGpsBroadcaster';
import { useAuth } from '@/contexts/AuthContext';
import { ApiPickup, impactApi, pickupsApi, volunteersApi } from '@/lib/api-services';
import { VolunteerImpactDashboard } from '@foodloop/shared-types';
import { VolunteerDeliveryChart } from '@/components/charts/ImpactCharts';

export default function VolunteerDashboardPage() {
  const { user, refreshProfile, notify } = useAuth();
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [volunteerProfile, setVolunteerProfile] = useState<any>(null);
  const [volImpact, setVolImpact] = useState<VolunteerImpactDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [vehicleType, setVehicleType] = useState<
    'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN'
  >('E_BIKE');
  const [thermalCapable, setThermalCapable] = useState(true);

  const navItems = [
    { label: 'Overview', href: '/volunteer/dashboard', icon: LayoutDashboard },
    { label: 'Available Tasks', href: '/volunteer/tasks', icon: MapPin },
    { label: 'Rescue History', href: '/volunteer/history', icon: History },
  ];

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const volId = user.profiles?.volunteer?.id;
      const [pickupsRes, volRes, impactRes] = await Promise.all([
        pickupsApi.getAll(),
        volId ? volunteersApi.getById(volId).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
        impactApi.getVolunteerDashboard().catch(() => ({ data: null })),
      ]);
      setPickups(pickupsRes.data || []);
      setVolunteerProfile(volRes.data);
      setVolImpact(impactRes.data);
      if (volRes.data?.vehicleType) setVehicleType(volRes.data.vehicleType);
      if (typeof volRes.data?.thermalTransportCapable === 'boolean') {
        setThermalCapable(volRes.data.thermalTransportCapable);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load volunteer dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleAvailability = async () => {
    const volId = user?.profiles?.volunteer?.id;
    if (!volId || !volunteerProfile) return;
    setSaving(true);
    try {
      await volunteersApi.updateStatus(volId, {
        isAvailable: !volunteerProfile.isAvailable,
      });
      await refreshProfile();
      await loadData();
      notify({
        type: 'success',
        title: `Courier status: ${!volunteerProfile.isAvailable ? 'Online & Available' : 'Offline'}`,
      });
    } catch (err: any) {
      notify({ type: 'error', title: 'Update failed', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCapabilities = async (e: React.FormEvent) => {
    e.preventDefault();
    const volId = user?.profiles?.volunteer?.id;
    if (!volId || !volunteerProfile) return;
    setSaving(true);
    try {
      await volunteersApi.updateStatus(volId, {
        isAvailable: volunteerProfile.isAvailable,
        vehicleType,
        thermalTransportCapable: thermalCapable,
      });
      await loadData();
      notify({
        type: 'success',
        title: 'Volunteer transport profile updated',
      });
    } catch (err: any) {
      notify({ type: 'error', title: 'Update failed', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const openTasks = pickups.filter((p) => !p.volunteerId && p.pickupStatus !== 'COMPLETED');
  const myCompleted = pickups.filter(
    (p) => p.volunteerUserId === user?.id && p.pickupStatus === 'COMPLETED',
  );
  const myActive = pickups.filter(
    (p) => p.volunteerUserId === user?.id && p.pickupStatus !== 'COMPLETED',
  );

  return (
    <DashboardShell
      role="volunteer"
      title="Courier Logistics Command"
      description="Toggle availability, broadcast live GPS location, update thermal transport equipment, and manage active deliveries."
      navItems={navItems}
      actions={
        <div className="flex items-center gap-2">
          {volunteerProfile && (
            <Button
              variant={volunteerProfile.isAvailable ? 'outline' : 'default'}
              size="sm"
              disabled={saving}
              onClick={handleToggleAvailability}
            >
              {volunteerProfile.isAvailable ? 'Online (Switch Offline)' : 'Offline (Go Online)'}
            </Button>
          )}
          <Link href="/volunteer/tasks">
            <Button className="gap-2">
              <MapPin className="w-4 h-4" />
              <span>View {openTasks.length + myActive.length} Rescue Tasks</span>
            </Button>
          </Link>
        </div>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button size="sm" variant="outline" onClick={loadData} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Total Deliveries
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : (volImpact?.totalDeliveries ?? myCompleted.length)}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium mt-1">
            {volImpact?.totalMealsDelivered ?? 0} meals delivered • {volImpact?.co2AvoidedKg ?? 0} kg CO2e saved
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Total Distance Covered
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : `${volImpact?.totalDistanceCoveredKm ?? 0} km`}
          </p>
          <p className="text-[11px] text-forest-800/70 mt-1">
            Vehicle: {volunteerProfile?.vehicleType || 'Courier'} •{' '}
            {volunteerProfile?.thermalTransportCapable ? 'Thermal Equipped' : 'Ambient'}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Successful Pickups
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : (volImpact?.successfulPickups ?? myCompleted.length)}
          </p>
          <p className="text-[11px] text-forest-800/70 mt-1">
            {myActive.length} mine active / {openTasks.length} open tasks
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Courier Status
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {volunteerProfile?.isAvailable ? 'Online' : 'Offline'}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>
              {volunteerProfile?.currentLocation
                ? `${volunteerProfile.currentLocation.latitude.toFixed(3)}, ${volunteerProfile.currentLocation.longitude.toFixed(3)}`
                : 'Location pending'}
            </span>
          </p>
        </Card>
      </div>

      {/* Volunteer Delivery & Distance Trend */}
      <Card className="p-5 bg-cream-50 border-cream-300 space-y-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-forest-950">
            Delivery Distance &amp; Meals Delivered
          </h2>
          <p className="text-xs text-forest-800/70">
            Verified courier route distances and portion handoffs recorded in PostgreSQL
          </p>
        </div>
        <VolunteerDeliveryChart data={volImpact?.deliveryTrend || []} />
      </Card>

      {/* Live GPS Broadcaster + Vehicle & Thermal Preferences */}
      {volunteerProfile && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <LiveGpsBroadcaster onLocationBroadcast={() => loadData()} />

          <Card className="p-5 bg-cream-50 border-cream-300 space-y-4">
            <h3 className="font-serif text-lg font-bold text-forest-950">
              Vehicle &amp; Thermal Capability Settings
            </h3>
            <form onSubmit={handleSaveCapabilities} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-forest-900 mb-1">Vehicle Type</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as any)}
                  className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
                >
                  <option value="E_BIKE">Electric Cargo Bike</option>
                  <option value="BICYCLE">Bicycle</option>
                  <option value="SCOOTER">Scooter</option>
                  <option value="CAR">Car</option>
                  <option value="VAN">Insulated Van</option>
                  <option value="WALKING">Walking Courier</option>
                </select>
              </div>
              <label className="flex items-center gap-2 font-semibold text-forest-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={thermalCapable}
                  onChange={(e) => setThermalCapable(e.target.checked)}
                  className="rounded border-cream-400"
                />
                <span>Thermal Transport Capable (Insulated Hot/Cold Box)</span>
              </label>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save Courier Profile'}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* Spotlight Task */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold text-forest-950">
            Immediate Rescue Tasks in Your Corridor
          </h2>
          <Link href="/volunteer/tasks" className="text-xs font-semibold text-forest-800 hover:underline">
            All Tasks ({openTasks.length + myActive.length}) &rarr;
          </Link>
        </div>

        {loading ? (
          <Card className="p-6 h-44 animate-pulse bg-cream-200/50" />
        ) : openTasks.length === 0 && myActive.length === 0 ? (
          <Card className="p-8 text-center space-y-2 bg-cream-50">
            <p className="font-serif text-lg font-bold text-forest-950">
              No Pending Pickup Dispatches Right Now
            </p>
            <p className="text-xs text-forest-800/70">
              Keep your courier status online to receive automatic dispatch alerts when NGOs claim food.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...myActive, ...openTasks].slice(0, 2).map((task) => (
              <Card key={task.id} className="p-6 bg-cream-50 border-cream-300 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant={task.volunteerId ? 'forest' : 'urgent'}>
                      {task.volunteerId ? task.pickupStatus : 'Open Dispatch'} &bull;{' '}
                      {task.estimatedDistanceKm ?? 0} km
                    </Badge>
                    <h3 className="font-serif text-xl font-bold text-forest-950 mt-2">
                      {task.donorName} &rarr; {task.ngoName}
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-forest-800/80 font-medium">{task.listingTitle}</p>

                <div className="flex items-center justify-between pt-2 border-t border-cream-200 gap-2">
                  <span className="text-xs text-forest-800/70">
                    Est. transit: {task.estimatedDurationMin ?? 15} mins
                  </span>
                  <div className="flex items-center gap-2">
                    <Link href={`/track/${task.id}`}>
                      <Button size="sm" variant="outline" className="gap-1 text-xs">
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Live Track</span>
                      </Button>
                    </Link>
                    <Link href="/volunteer/tasks">
                      <Button size="sm" className="gap-1.5 text-xs">
                        <span>{task.volunteerId ? 'Manage' : 'Accept'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
