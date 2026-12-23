'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Compass,
  HeartHandshake,
  LayoutDashboard,
  ShieldAlert,
  Truck,
  UserCog,
} from 'lucide-react';
import { FoodCategory } from '@foodloop/shared-types';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AccountProfileCard, VerificationDocumentsEditor } from '@/components/profile/AccountProfileCard';
import { LocationSearchInput } from '@/components/maps/LocationSearchInput';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { ngosApi } from '@/lib/api-services';

const FOOD_CATEGORIES: { value: FoodCategory; label: string }[] = [
  { value: 'COOKED_MEALS', label: 'Cooked Meals' },
  { value: 'RAW_PRODUCE', label: 'Raw Produce' },
  { value: 'BAKERY', label: 'Bakery' },
  { value: 'PACKAGED_GOODS', label: 'Packaged Goods' },
  { value: 'DAIRY', label: 'Dairy' },
  { value: 'BEVERAGES', label: 'Beverages' },
];

export default function NgoProfilePage() {
  const { user, loading: authLoading, refreshProfile, notify } = useAuth();
  const [ngoId, setNgoId] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('UNREGISTERED');
  const [organizationName, setOrganizationName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [darpanId, setDarpanId] = useState('');
  const [description, setDescription] = useState('');
  const [beneficiaryCount, setBeneficiaryCount] = useState(150);
  const [serviceRadiusKm, setServiceRadiusKm] = useState(10);
  const [foodRequirements, setFoodRequirements] = useState<FoodCategory[]>(['COOKED_MEALS']);
  const [address, setAddress] = useState('Subhash Marg, C-Scheme, Jaipur');
  const [latitude, setLatitude] = useState(26.911);
  const [longitude, setLongitude] = useState(75.801);
  const [documents, setDocuments] = useState<string[]>([]);
  const [resubmitForVerification, setResubmitForVerification] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const navItems = [
    { label: 'Overview', href: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Discover Food', href: '/ngo/discover', icon: Compass },
    { label: 'Active Reservations', href: '/ngo/reservations', icon: BookmarkCheck },
    { label: 'Pickup Logs', href: '/ngo/pickups', icon: Truck },
    { label: 'Profile & Verification', href: '/ngo/profile', icon: UserCog },
  ];

  const loadNgo = useCallback(async () => {
    if (authLoading) return;
    const existingId = user?.profiles?.ngo?.id;
    if (!existingId) {
      setNgoId(null);
      setVerificationStatus('UNREGISTERED');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await ngosApi.getById(existingId);
      const n = res.data;
      setNgoId(n.id);
      setVerificationStatus(n.verificationStatus || 'PENDING');
      setOrganizationName(n.organizationName || '');
      setRegistrationNumber(n.registrationNumber || '');
      setDarpanId(n.darpanId || '');
      setDescription(n.description || '');
      setBeneficiaryCount(Number(n.ngoCapacityMealsPerDay ?? 100));
      setServiceRadiusKm(Number(n.serviceRadiusKm ?? 10));
      setFoodRequirements(
        Array.isArray(n.foodRequirements) && n.foodRequirements.length > 0
          ? n.foodRequirements
          : ['COOKED_MEALS'],
      );
      setAddress(n.address || '');
      if (n.location?.latitude && n.location?.longitude) {
        setLatitude(n.location.latitude);
        setLongitude(n.location.longitude);
      }
      setDocuments(Array.isArray(n.verificationDocumentUrls) ? n.verificationDocumentUrls : []);
    } catch (err: any) {
      notify({ type: 'error', title: 'Unable to load NGO profile', description: err.message });
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.profiles?.ngo?.id, notify]);

  useEffect(() => {
    loadNgo();
  }, [loadNgo]);

  const toggleRequirement = (cat: FoodCategory) => {
    setFoodRequirements((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationName.trim() || !registrationNumber.trim() || !address.trim()) {
      notify({
        type: 'error',
        title: 'Organization name, registration number, and address are required',
      });
      return;
    }
    if (foodRequirements.length === 0) {
      notify({ type: 'error', title: 'Select at least one accepted food category' });
      return;
    }

    setSaving(true);
    try {
      if (ngoId) {
        await ngosApi.update(ngoId, {
          organizationName: organizationName.trim(),
          registrationNumber: registrationNumber.trim(),
          darpanId: darpanId.trim() || undefined,
          description: description.trim() || undefined,
          beneficiaryCount: Number(beneficiaryCount),
          serviceRadiusKm: Number(serviceRadiusKm),
          foodRequirements,
          address: address.trim(),
          latitude,
          longitude,
          verificationDocumentUrls: documents,
          resubmitForVerification,
        });
        notify({
          type: 'success',
          title: resubmitForVerification
            ? 'NGO verification resubmitted'
            : 'NGO organization profile updated',
        });
        setResubmitForVerification(false);
      } else {
        await ngosApi.create({
          organizationName: organizationName.trim(),
          registrationNumber: registrationNumber.trim(),
          darpanId: darpanId.trim() || undefined,
          description: description.trim() || undefined,
          beneficiaryCount: Number(beneficiaryCount),
          serviceRadiusKm: Number(serviceRadiusKm),
          foodRequirements,
          address: address.trim(),
          latitude,
          longitude,
          verificationDocumentUrls: documents,
        });
        notify({
          type: 'success',
          title: 'NGO profile registered',
          description: 'Administrators notified to review your NGO registration documents.',
        });
      }
      await refreshProfile();
      await loadNgo();
    } catch (err: any) {
      notify({ type: 'error', title: 'Save failed', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      role="ngo"
      title="NGO Profile & Verification Credentials"
      description="Manage personal contact info, shelter registration documents, daily capacity, dietary needs, and service radius."
      navItems={navItems}
    >
      <AccountProfileCard />

      <Card className="p-6 bg-cream-50 border-cream-300 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-cream-200">
          <div className="flex items-center gap-2.5">
            <HeartHandshake className="w-5 h-5 text-forest-800" />
            <div>
              <h2 className="font-serif text-xl font-bold text-forest-950">
                NGO Registration &amp; Redistribution Preferences
              </h2>
              <p className="text-xs text-forest-800/70">
                Configure service radius and food requirements used for PostGIS matching alerts.
              </p>
            </div>
          </div>

          <Badge
            variant={
              verificationStatus === 'VERIFIED'
                ? 'forest'
                : verificationStatus === 'REJECTED'
                  ? 'urgent'
                  : 'sage'
            }
            className="gap-1 self-start sm:self-center"
          >
            {verificationStatus === 'VERIFIED' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : verificationStatus === 'REJECTED' ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>{verificationStatus}</span>
          </Badge>
        </div>

        {loading ? (
          <div className="h-44 rounded-2xl bg-cream-200/50 animate-pulse" />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Organization Name
                </label>
                <Input
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Asha Community Shelter Foundation"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Trust / Society Registration Number
                </label>
                <Input
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="RJ/2021/TRUST/04812"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  NITI Aayog Darpan ID (Optional)
                </label>
                <Input
                  value={darpanId}
                  onChange={(e) => setDarpanId(e.target.value)}
                  placeholder="RJ/2021/028491"
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Shelter / Kitchen Address
                </label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Locality, City, PIN"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Daily Beneficiary Capacity (Meals/Day)
                </label>
                <Input
                  type="number"
                  min={1}
                  value={beneficiaryCount}
                  onChange={(e) => setBeneficiaryCount(Number(e.target.value))}
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  Discovery Service Radius (KM): <strong>{serviceRadiusKm} km</strong>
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

            <div>
              <label className="block font-semibold text-forest-900 mb-1.5">
                Food Categories Required
              </label>
              <div className="flex flex-wrap gap-2">
                {FOOD_CATEGORIES.map((cat) => {
                  const selected = foodRequirements.includes(cat.value);
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => toggleRequirement(cat.value)}
                      className={`px-3 py-1.5 rounded-xl border font-semibold transition-colors ${
                        selected
                          ? 'bg-forest-900 text-cream-50 border-forest-900'
                          : 'bg-cream-100 text-forest-900 border-cream-300 hover:bg-cream-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-forest-900 mb-1">
                Organization Mission &amp; Intake Hours
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe shelter meal schedules, cold storage availability, and delivery gate instructions..."
                className="flex w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-forest-900">
                Shelter Drop-Off Coordinates (PostGIS Pin)
              </label>
              <LocationSearchInput
                latitude={latitude}
                longitude={longitude}
                addressLabel={address}
                onAddressChange={setAddress}
                onSelectLocation={(loc) => {
                  setLatitude(loc.latitude);
                  setLongitude(loc.longitude);
                  if (loc.label) setAddress(loc.label);
                }}
              />
            </div>

            <VerificationDocumentsEditor
              documents={documents}
              onChange={setDocuments}
              placeholder="https://docs.example.com/ngo-80g-registration.pdf"
            />

            {ngoId && verificationStatus !== 'PENDING' && (
              <label className="flex items-center gap-2 pt-1 font-semibold text-forest-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resubmitForVerification}
                  onChange={(e) => setResubmitForVerification(e.target.checked)}
                  className="rounded border-cream-400"
                />
                <span>Submit updated registration &amp; documents for Admin verification</span>
              </label>
            )}

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving}>
                {saving
                  ? 'Saving NGO Profile...'
                  : ngoId
                    ? 'Save NGO Details & Preferences'
                    : 'Submit NGO Registration'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </DashboardShell>
  );
}
