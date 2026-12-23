'use client';

import React, { useState } from 'react';
import { Building2, HeartHandshake, Bike, CheckCircle2, AlertCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { donorsApi, ngosApi, volunteersApi } from '@/lib/api-services';
import { DonorCategory, FoodCategory } from '@foodloop/shared-types';

interface ProfileOnboardingCardProps {
  role: 'donor' | 'ngo' | 'volunteer';
  onCompleted?: () => void;
}

export function ProfileOnboardingCard({ role, onCompleted }: ProfileOnboardingCardProps) {
  const { user, refreshProfile, notify } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Donor state
  const [donorOrg, setDonorOrg] = useState('');
  const [donorCategory, setDonorCategory] = useState<DonorCategory>('HOTEL');
  const [fssaiLicense, setFssaiLicense] = useState('');
  const [address, setAddress] = useState('MI Road, Jaipur, Rajasthan');
  const [latitude, setLatitude] = useState('26.9124');
  const [longitude, setLongitude] = useState('75.7873');

  // NGO state
  const [ngoOrg, setNgoOrg] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [beneficiaryCount, setBeneficiaryCount] = useState('120');
  const [serviceRadiusKm, setServiceRadiusKm] = useState('12');

  // Volunteer state
  const [vehicleType, setVehicleType] = useState<
    'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN'
  >('E_BIKE');
  const [thermalCapable, setThermalCapable] = useState(true);

  if (!user) return null;

  const needsDonorProfile = role === 'donor' && user.role === 'DONOR' && !user.profiles?.donor;
  const needsNgoProfile = role === 'ngo' && user.role === 'NGO' && !user.profiles?.ngo;
  const needsVolunteerProfile =
    role === 'volunteer' && user.role === 'VOLUNTEER' && !user.profiles?.volunteer;

  if (!needsDonorProfile && !needsNgoProfile && !needsVolunteerProfile) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const lat = parseFloat(latitude) || 26.9124;
      const lng = parseFloat(longitude) || 75.7873;

      if (needsDonorProfile) {
        await donorsApi.create({
          organizationName: donorOrg.trim(),
          category: donorCategory,
          fssaiLicense: fssaiLicense.trim() || undefined,
          address: address.trim(),
          latitude: lat,
          longitude: lng,
        });
      } else if (needsNgoProfile) {
        await ngosApi.create({
          organizationName: ngoOrg.trim(),
          registrationNumber: regNumber.trim(),
          beneficiaryCount: parseInt(beneficiaryCount, 10) || 100,
          serviceRadiusKm: parseFloat(serviceRadiusKm) || 10,
          foodRequirements: ['COOKED_MEALS', 'BAKERY'] as FoodCategory[],
          address: address.trim(),
          latitude: lat,
          longitude: lng,
        });
      } else if (needsVolunteerProfile) {
        await volunteersApi.create({
          vehicleType,
          thermalTransportCapable: thermalCapable,
          latitude: lat,
          longitude: lng,
        });
      }

      await refreshProfile();
      notify({
        type: 'success',
        title: 'Organization profile saved',
        description: 'Your station profile is now connected to PostgreSQL & PostGIS.',
      });
      if (onCompleted) onCompleted();
    } catch (err: any) {
      setError(err.message || 'Unable to save profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-6 bg-cream-50 border-amber-300 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-forest-900 text-cream-50 flex items-center justify-center shrink-0">
          {role === 'donor' ? (
            <Building2 className="w-5 h-5 text-emerald-300" />
          ) : role === 'ngo' ? (
            <HeartHandshake className="w-5 h-5 text-emerald-300" />
          ) : (
            <Bike className="w-5 h-5 text-emerald-300" />
          )}
        </div>
        <div>
          <h3 className="font-serif text-lg font-bold text-forest-950">
            Complete Your {role.toUpperCase()} Station Onboarding
          </h3>
          <p className="text-xs text-forest-800/75 mt-0.5">
            Register your geographic coordinates and credentials to unlock publishing, reservations, and dispatch.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        {needsDonorProfile && (
          <>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">Organization Name</label>
              <Input
                required
                value={donorOrg}
                onChange={(e) => setDonorOrg(e.target.value)}
                placeholder="e.g. Royal Jaipur Banquets"
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">Category</label>
              <select
                value={donorCategory}
                onChange={(e) => setDonorCategory(e.target.value as DonorCategory)}
                className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
              >
                <option value="HOTEL">Hotel</option>
                <option value="RESTAURANT">Restaurant</option>
                <option value="CATERER">Caterer</option>
                <option value="CAMPUS_MESS">Campus Mess</option>
                <option value="BAKERY">Bakery</option>
                <option value="HOSTEL">Hostel</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">FSSAI License (optional)</label>
              <Input
                value={fssaiLicense}
                onChange={(e) => setFssaiLicense(e.target.value)}
                placeholder="FSSAI-12224027000101"
              />
            </div>
          </>
        )}

        {needsNgoProfile && (
          <>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">NGO / Shelter Name</label>
              <Input
                required
                value={ngoOrg}
                onChange={(e) => setNgoOrg(e.target.value)}
                placeholder="e.g. Asha Shelter Foundation"
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">Registration Number</label>
              <Input
                required
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="NGO/RJ/2026/001"
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">Daily Meal Capacity</label>
              <Input
                type="number"
                required
                min={1}
                value={beneficiaryCount}
                onChange={(e) => setBeneficiaryCount(e.target.value)}
              />
            </div>
            <div>
              <label className="block font-semibold text-forest-900 mb-1">Service Radius (km)</label>
              <Input
                type="number"
                required
                min={1}
                max={200}
                value={serviceRadiusKm}
                onChange={(e) => setServiceRadiusKm(e.target.value)}
              />
            </div>
          </>
        )}

        {needsVolunteerProfile && (
          <>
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
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 font-semibold text-forest-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={thermalCapable}
                  onChange={(e) => setThermalCapable(e.target.checked)}
                  className="rounded border-cream-400"
                />
                <span>Equipped with Insulated Thermal Bag</span>
              </label>
            </div>
          </>
        )}

        {!needsVolunteerProfile && (
          <div>
            <label className="block font-semibold text-forest-900 mb-1">Street Address</label>
            <Input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, Area, City"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-forest-900 mb-1">Latitude</label>
            <Input
              type="number"
              step="0.0001"
              required
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
            />
          </div>
          <div>
            <label className="block font-semibold text-forest-900 mb-1">Longitude</label>
            <Input
              type="number"
              step="0.0001"
              required
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
            />
          </div>
        </div>

        <div className="sm:col-span-2 flex justify-end pt-2">
          <Button type="submit" disabled={submitting} className="gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Saving Station Profile...' : 'Save & Activate Station'}</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
