'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  History,
  LayoutDashboard,
  PackageOpen,
  PlusCircle,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { DonorCategory } from '@foodloop/shared-types';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { AccountProfileCard, VerificationDocumentsEditor } from '@/components/profile/AccountProfileCard';
import { LocationSearchInput } from '@/components/maps/LocationSearchInput';
import { ReviewsSection } from '@/components/reviews/ReviewsSection';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { ApiRatingsListResponse, donorsApi, ratingsApi } from '@/lib/api-services';

export default function DonorProfilePage() {
  const { user, loading: authLoading, refreshProfile, notify } = useAuth();
  const [donorId, setDonorId] = useState<string | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('UNREGISTERED');
  const [organizationName, setOrganizationName] = useState('');
  const [category, setCategory] = useState<DonorCategory>('HOTEL');
  const [fssaiLicense, setFssaiLicense] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('Bhawani Singh Road, C-Scheme, Jaipur');
  const [latitude, setLatitude] = useState(26.8979);
  const [longitude, setLongitude] = useState(75.808);
  const [documents, setDocuments] = useState<string[]>([]);
  const [resubmitForVerification, setResubmitForVerification] = useState(false);
  const [donorReviews, setDonorReviews] = useState<ApiRatingsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const navItems = [
    { label: 'Overview', href: '/donor/dashboard', icon: LayoutDashboard },
    { label: 'Create Listing', href: '/donor/create-listing', icon: PlusCircle },
    { label: 'Active Listings', href: '/donor/listings', icon: PackageOpen },
    { label: 'Rescue History', href: '/donor/history', icon: History },
    { label: 'Profile & Verification', href: '/donor/profile', icon: UserCog },
  ];

  const loadDonor = useCallback(async () => {
    if (authLoading) return;
    const existingId = user?.profiles?.donor?.id;
    if (!existingId) {
      setDonorId(null);
      setVerificationStatus('UNREGISTERED');
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await donorsApi.getById(existingId);
      const d = res.data;
      setDonorId(d.id);
      setVerificationStatus(d.verificationStatus || 'PENDING');
      setOrganizationName(d.businessName || '');
      setCategory((d.businessType as DonorCategory) || 'HOTEL');
      setFssaiLicense(d.fssaiLicenseNumber || '');
      setDescription(d.description || '');
      setAddress(d.address || '');
      if (d.location?.latitude && d.location?.longitude) {
        setLatitude(d.location.latitude);
        setLongitude(d.location.longitude);
      }
      setDocuments(Array.isArray(d.verificationDocumentUrls) ? d.verificationDocumentUrls : []);
      ratingsApi
        .getByDonor(existingId)
        .then((r) => setDonorReviews(r.data))
        .catch(() => setDonorReviews(null));
    } catch (err: any) {
      notify({ type: 'error', title: 'Could not load donor profile', description: err.message });
    } finally {
      setLoading(false);
    }
  }, [authLoading, user?.profiles?.donor?.id, notify]);

  useEffect(() => {
    loadDonor();
  }, [loadDonor]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationName.trim() || !address.trim()) {
      notify({ type: 'error', title: 'Business name and address are required' });
      return;
    }

    setSaving(true);
    try {
      if (donorId) {
        await donorsApi.update(donorId, {
          organizationName: organizationName.trim(),
          category,
          fssaiLicense: fssaiLicense.trim() || undefined,
          description: description.trim() || undefined,
          address: address.trim(),
          latitude,
          longitude,
          verificationDocumentUrls: documents,
          resubmitForVerification,
        });
        notify({
          type: 'success',
          title: resubmitForVerification
            ? 'Credentials submitted for Admin review'
            : 'Donor profile updated',
        });
        setResubmitForVerification(false);
      } else {
        await donorsApi.create({
          organizationName: organizationName.trim(),
          category,
          fssaiLicense: fssaiLicense.trim() || undefined,
          description: description.trim() || undefined,
          address: address.trim(),
          latitude,
          longitude,
          verificationDocumentUrls: documents,
        });
        notify({
          type: 'success',
          title: 'Donor organization submitted',
          description: 'Administrators have been alerted for FSSAI verification.',
        });
      }
      await refreshProfile();
      await loadDonor();
    } catch (err: any) {
      notify({ type: 'error', title: 'Save failed', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      role="donor"
      title="Donor Profile & FSSAI Verification"
      description="Update your personal contact details, kitchen address, FSSAI license, and compliance documentation."
      navItems={navItems}
    >
      <AccountProfileCard />

      <Card className="p-6 bg-cream-50 border-cream-300 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-cream-200">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-forest-800" />
            <div>
              <h2 className="font-serif text-xl font-bold text-forest-950">
                Commercial Kitchen &amp; Regulatory Verification
              </h2>
              <p className="text-xs text-forest-800/70">
                Verified kitchens can publish live surplus batches to NGOs across the network.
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
                <label className="block font-semibold text-forest-900 mb-1">Business Name</label>
                <Input
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Rambagh Heritage Banquets"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">Organization Type</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DonorCategory)}
                  className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
                >
                  <option value="HOTEL">Hotel</option>
                  <option value="RESTAURANT">Restaurant</option>
                  <option value="CATERER">Caterer</option>
                  <option value="HOSTEL">Hostel Dining</option>
                  <option value="CAMPUS_MESS">Campus Mess</option>
                  <option value="EVENT_ORGANIZER">Event Organizer</option>
                  <option value="BAKERY">Bakery</option>
                  <option value="SUPERMARKET">Supermarket</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">
                  FSSAI License / Food Permit Number
                </label>
                <Input
                  value={fssaiLicense}
                  onChange={(e) => setFssaiLicense(e.target.value)}
                  placeholder="FSSAI-12224027000101"
                />
              </div>

              <div>
                <label className="block font-semibold text-forest-900 mb-1">Kitchen Address</label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Locality, City, PIN"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-forest-900 mb-1">
                Kitchen Bio &amp; Food Safety Notes
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe food handling standards, packaging, and typical surplus schedule..."
                className="flex w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-semibold text-forest-900">
                Kitchen Location Coordinates (PostGIS Pin)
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
              placeholder="https://docs.example.com/fssai-certificate.pdf"
            />

            {donorId && verificationStatus !== 'PENDING' && (
              <label className="flex items-center gap-2 pt-1 font-semibold text-forest-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resubmitForVerification}
                  onChange={(e) => setResubmitForVerification(e.target.checked)}
                  className="rounded border-cream-400"
                />
                <span>Submit updated FSSAI &amp; documents for fresh Admin re-verification</span>
              </label>
            )}

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving}>
                {saving
                  ? 'Saving Donor Profile...'
                  : donorId
                    ? 'Save Business & Verification Details'
                    : 'Register Kitchen & Request Verification'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {donorId && (
        <ReviewsSection
          title="Kitchen Reputation &amp; Verified Reviews"
          subtitle="Ratings submitted by NGOs and volunteer couriers after completed food rescues."
          data={donorReviews}
          loading={loading}
          emptyText="No partner reviews submitted for your kitchen yet."
        />
      )}
    </DashboardShell>
  );
}
