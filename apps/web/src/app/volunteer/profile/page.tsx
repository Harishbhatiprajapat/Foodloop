'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  History,
  LayoutDashboard,
  MapPin,
  Thermometer,
  UserCog,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AccountProfileCard } from '@/components/profile/AccountProfileCard';
import { LocationSearchInput } from '@/components/maps/LocationSearchInput';
import { ReviewsSection } from '@/components/reviews/ReviewsSection';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { ApiRatingsListResponse, ratingsApi, volunteersApi } from '@/lib/api-services';

type VehicleType = 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';

export default function VolunteerProfilePage() {
  const { user, loading: authLoading, refreshProfile, notify } = useAuth();
  const [volunteerId, setVolunteerId] = useState<string | null>(null);
  const [vehicleType, setVehicleType] = useState<VehicleType>('E_BIKE');
  const [isAvailable, setIsAvailable] = useState(true);
  const [thermalTransportCapable, setThermalTransportCapable] = useState(true);
  const [serviceArea, setServiceArea] = useState('Central & South Jaipur');
  const [serviceRadiusKm, setServiceRadiusKm] = useState(12);
  const [address, setAddress] = useState('C-Scheme, Jaipur, Rajasthan');
  const [latitude, setLatitude] = useState(26.905);
  const [longitude, setLongitude] = useState(75.805);
  const [totalRescues, setTotalRescues] = useState(0);
  const [volunteerReviews, setVolunteerReviews] = useState<ApiRatingsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const navItems = [
    { label: 'Overview', href: '/volunteer/dashboard', icon: LayoutDashboard },
    { label: 'Available Tasks', href: '/volunteer/tasks', icon: MapPin },
    { label: 'Rescue History', href: '/volunteer/history', icon: History },
    { label: 'Profile & Equipment', href: '/volunteer/profile', icon: UserCog },
  ];

  const loadVolunteer = useCallback(async () => {
    if (authLoading) return;
    const existingId = user?.profiles?.volunteer?.id;
    if (!existingId) {
      setVolunteerId(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await volunteersApi.getById(existingId);
      const v = res.data;
      setVolunteerId(v.id);
      setVehicleType((v.vehicleType as VehicleType) || 'E_BIKE');
      setIsAvailable(Boolean(v.isAvailable));
      setThermalTransportCapable(Boolean(v.thermalTransportCapable));
      setServiceArea(v.serviceArea || 'Central Jaipur');
      setServiceRadiusKm(Number(v.serviceRadiusKm ?? 10));
      setAddress(v.address || '');
      setTotalRescues(Number(v.totalRescues ?? 0));
      if (v.currentLocation?.latitude && v.currentLocation?.longitude) {
        setLatitude(v.currentLocation.latitude);
        setLongitude(v.currentLocation.longitude);
      }
      ratingsApi
        .getByVolunteer(existingId)
        .then((r) => setVolunteerReviews(r.data))
        .catch(() => setVolunteerReviews(null));
    } catch (err: any) {
      notify({ type: 'error', title: 'Unable to load volunteer profile', description: err.message });
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.profiles?.volunteer?.id, notify]);

  useEffect(() => {
    loadVolunteer();
  }, [loadVolunteer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (volunteerId) {
        await volunteersApi.update(volunteerId, {
          vehicleType,
          isAvailable,
          thermalTransportCapable,
          serviceArea: serviceArea.trim() || undefined,
          serviceRadiusKm: Number(serviceRadiusKm),
          address: address.trim() || undefined,
          latitude,
          longitude,
        });
        notify({
          type: 'success',
          title: 'Volunteer logistics profile saved',
          description: 'Vehicle, availability, thermal gear, and service area updated.',
        });
      } else {
        await volunteersApi.create({
          vehicleType,
          thermalTransportCapable,
          serviceArea: serviceArea.trim() || undefined,
          serviceRadiusKm: Number(serviceRadiusKm),
          address: address.trim() || undefined,
          latitude,
          longitude,
        });
        notify({
          type: 'success',
          title: 'Volunteer courier profile activated',
        });
      }
      await refreshProfile();
      await loadVolunteer();
    } catch (err: any) {
      notify({ type: 'error', title: 'Save failed', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      role="volunteer"
      title="Courier Profile & Equipment"
      description="Manage personal identity, address, vehicle fleet capabilities, thermal transport equipment, and service area."
      navItems={navItems}
    >
      <AccountProfileCard />

      <Card className="p-6 bg-cream-50 border-cream-300 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-cream-200">
          <div className="flex items-center gap-2.5">
            <Bike className="w-5 h-5 text-forest-800" />
            <div>
              <h2 className="font-serif text-xl font-bold text-forest-950">
                Dispatch Vehicle, Availability &amp; Service Area
              </h2>
              <p className="text-xs text-forest-800/70">
                Used by PostGIS courier matching to assign nearby pickups safely.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={isAvailable ? 'forest' : 'sage'}>
              {isAvailable ? 'Online & Available' : 'Offline Standby'}
            </Badge>
            <Badge variant="outline" className="gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-700" />
              {totalRescues} completed rescues
            </Badge>
          </div>
        </div>

        {loading ? (
          <div className="h-44 rounded-2xl bg-cream-200/50 animate-pulse" />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-forest-900 mb-1">Vehicle Type</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
                >
                  <option value="E_BIKE">Electric Cargo Bike</option>
                  <option value="BICYCLE">Bicycle</option>
                  <option value="SCOOTER">Scooter / Moped</option>
                  <option value="CAR">Car</option>
                  <option value="VAN">Insulated Van</option>
                  <option value="WALKING">Walking Courier</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Primary Service Area / Zone
                </label>
                <Input
                  value={serviceArea}
                  onChange={(e) => setServiceArea(e.target.value)}
                  placeholder="e.g., C-Scheme, MI Road & Malviya Nagar"
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Base Address
                </label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Your base locality or hub address"
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Service Radius (KM): <strong>{serviceRadiusKm} km</strong>
                </label>
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={serviceRadiusKm}
                  onChange={(e) => setServiceRadiusKm(Number(e.target.value))}
                  className="w-full accent-forest-800 mt-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center gap-2.5 p-3.5 rounded-xl border border-cream-300 bg-cream-100/70 cursor-pointer font-semibold text-forest-950">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="rounded border-cream-400"
                />
                <span>Available for immediate automatic pickup dispatch</span>
              </label>

              <label className="flex items-center gap-2.5 p-3.5 rounded-xl border border-cream-300 bg-cream-100/70 cursor-pointer font-semibold text-forest-950">
                <input
                  type="checkbox"
                  checked={thermalTransportCapable}
                  onChange={(e) => setThermalTransportCapable(e.target.checked)}
                  className="rounded border-cream-400"
                />
                <span className="inline-flex items-center gap-1.5">
                  <Thermometer className="w-3.5 h-3.5 text-emerald-700" />
                  Thermal Transport Capable (Insulated Carrier)
                </span>
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-forest-900">
                Starting Dispatch Coordinates (PostGIS Pin)
              </label>
              <LocationSearchInput
                latitude={latitude}
                longitude={longitude}
                addressLabel={address || serviceArea}
                onAddressChange={setAddress}
                onSelectLocation={(loc) => {
                  setLatitude(loc.latitude);
                  setLongitude(loc.longitude);
                  if (loc.label) setAddress(loc.label);
                }}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving}>
                {saving
                  ? 'Saving Courier Profile...'
                  : volunteerId
                    ? 'Save Courier & Service Area'
                    : 'Activate Volunteer Courier Profile'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {volunteerId && (
        <ReviewsSection
          title="Courier Reputation &amp; Delivery Feedback"
          subtitle="Verified feedback from commercial kitchens and partner NGOs after pickups and drop-offs."
          data={volunteerReviews}
          loading={loading}
          emptyText="No delivery feedback recorded for your courier profile yet."
        />
      )}
    </DashboardShell>
  );
}
