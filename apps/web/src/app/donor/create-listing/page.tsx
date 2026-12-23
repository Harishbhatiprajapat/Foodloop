'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  PlusCircle,
  PackageOpen,
  History,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { DietaryTag, FoodCategory, StorageRequirement } from '@foodloop/shared-types';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { LocationSearchInput } from '@/components/maps/LocationSearchInput';
import { MediaUploader } from '@/components/uploads/MediaUploader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { donorsApi, foodListingsApi } from '@/lib/api-services';

const AVAILABLE_DIETARY_TAGS: DietaryTag[] = [
  'VEGETARIAN',
  'VEGAN',
  'HALAL',
  'GLUTEN_FREE',
  'DAIRY_FREE',
  'NUT_FREE',
];

export default function CreateListingPage() {
  const { user, notify } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [donorName, setDonorName] = useState('Commercial Kitchen');

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'COOKED_MEALS' as FoodCategory,
    storageRequirement: 'HOT_HOLDING' as StorageRequirement,
    quantityValue: '40',
    quantityUnit: 'PORTIONS' as 'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS',
    temperatureCelsius: '65.0',
    expiryHours: '4',
    dietaryTags: ['VEGETARIAN'] as DietaryTag[],
    allergens: '',
    pickupAddress: 'Bhawani Singh Road, C-Scheme, Jaipur',
    latitude: '26.8979',
    longitude: '75.8080',
    handlingNotes: 'Maintained in sealed stainless catering trays.',
    images: [] as string[],
  });

  useEffect(() => {
    const donorId = user?.profiles?.donor?.id;
    if (!donorId) return;
    donorsApi
      .getById(donorId)
      .then((res) => {
        if (res.data) {
          setDonorName(res.data.businessName || donorName);
          if (res.data.address) {
            setFormData((prev) => ({
              ...prev,
              pickupAddress: res.data.address,
              latitude: res.data.location?.latitude
                ? String(res.data.location.latitude)
                : prev.latitude,
              longitude: res.data.location?.longitude
                ? String(res.data.location.longitude)
                : prev.longitude,
            }));
          }
        }
      })
      .catch(() => {
        // fallback to defaults
      });
  }, [user?.profiles?.donor?.id]);

  const navItems = [
    { label: 'Overview', href: '/donor/dashboard', icon: LayoutDashboard },
    { label: 'Create Listing', href: '/donor/create-listing', icon: PlusCircle },
    { label: 'Active Listings', href: '/donor/listings', icon: PackageOpen },
    { label: 'Rescue History', href: '/donor/history', icon: History },
  ];

  const toggleDietaryTag = (tag: DietaryTag) => {
    setFormData((prev) => ({
      ...prev,
      dietaryTags: prev.dietaryTags.includes(tag)
        ? prev.dietaryTags.filter((t) => t !== tag)
        : [...prev.dietaryTags, tag],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const qty = parseFloat(formData.quantityValue);
    const hrs = parseFloat(formData.expiryHours);
    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);

    if (!Number.isFinite(qty) || qty < 0.5) {
      setError('Quantity must be at least 0.5.');
      return;
    }
    if (!Number.isFinite(hrs) || hrs <= 0) {
      setError('Expiry window must be greater than 0 hours.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('Valid pickup latitude and longitude are required.');
      return;
    }

    setSubmitting(true);
    try {
      const expiresAt = new Date(Date.now() + hrs * 3600000).toISOString();
      const temp = formData.temperatureCelsius ? parseFloat(formData.temperatureCelsius) : undefined;
      const allergensList = formData.allergens
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await foodListingsApi.create({
        title: formData.title.trim(),
        description:
          formData.description.trim() ||
          'Prepared surplus batch following food safety storage controls.',
        category: formData.category,
        storageRequirement: formData.storageRequirement,
        quantityValue: qty,
        quantityUnit: formData.quantityUnit,
        dietaryTags: formData.dietaryTags,
        expiresAt,
        pickupAddress: formData.pickupAddress.trim(),
        latitude: lat,
        longitude: lng,
        temperatureCelsius: Number.isFinite(temp) ? temp : undefined,
        storageInstructions: formData.handlingNotes.trim() || undefined,
        allergens: allergensList,
        images: formData.images.length > 0 ? formData.images : undefined,
      });

      setCreatedId(res.data.id);
      notify({
        type: 'success',
        title: 'Food listing published',
        description: `${res.data.title} is now live in PostGIS discovery.`,
      });
    } catch (err: any) {
      setError(err.message || 'Failed to publish surplus food listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      role="donor"
      title="Publish Surplus Food Batch"
      description="Register ready-to-redistribute excess meals. Nearby verified NGOs are instantly notified."
      navItems={navItems}
    >
      {createdId ? (
        <Card className="p-8 sm:p-12 text-center max-w-xl mx-auto space-y-4 bg-cream-50 border-emerald-300">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-emerald-700" />
          </div>
          <h2 className="font-serif text-2xl font-bold text-forest-950">
            Batch Published to Redistribution Stream!
          </h2>
          <p className="text-sm text-forest-800/80 max-w-md mx-auto leading-relaxed">
            Your listing for{' '}
            <strong>
              {formData.quantityValue} {formData.quantityUnit.toLowerCase()}
            </strong>{' '}
            has been saved to PostgreSQL and is now discoverable by nearby verified NGOs.
          </p>
          <div className="pt-4 flex flex-wrap justify-center gap-3">
            <Link href="/donor/listings">
              <Button>View Active Listings</Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                setCreatedId(null);
                setFormData((prev) => ({ ...prev, title: '', description: '' }));
              }}
            >
              Publish Another Batch
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <form
              onSubmit={handleSubmit}
              className="space-y-6 bg-cream-50 p-6 sm:p-8 rounded-2xl border border-cream-300"
            >
              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  Food Item / Surplus Batch Title
                </label>
                <Input
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Rajasthani Dal Baati & Jeera Rice Banquet Surplus"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  Detailed Food Description
                </label>
                <textarea
                  rows={2}
                  required
                  className="w-full rounded-lg border border-cream-400 bg-cream-50 p-3 text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-700"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe preparation method, freshness, and packaging containers..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Food Category
                  </label>
                  <select
                    className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({ ...formData, category: e.target.value as FoodCategory })
                    }
                  >
                    <option value="COOKED_MEALS">Cooked Meals (Prepared Food)</option>
                    <option value="BAKERY">Fresh Bakery &amp; Pastries</option>
                    <option value="RAW_PRODUCE">Raw Fresh Produce &amp; Greens</option>
                    <option value="PACKAGED_GOODS">Packaged Sealed Groceries</option>
                    <option value="DAIRY">Dairy &amp; Milk Products</option>
                    <option value="BEVERAGES">Beverages</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Storage Requirement
                  </label>
                  <select
                    className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
                    value={formData.storageRequirement}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        storageRequirement: e.target.value as StorageRequirement,
                      })
                    }
                  >
                    <option value="HOT_HOLDING">Hot Holding (&ge; 60°C)</option>
                    <option value="REFRIGERATED">Refrigerated (0–4°C)</option>
                    <option value="ROOM_TEMPERATURE">Room Temperature (Dry)</option>
                    <option value="FROZEN">Frozen (&le; -18°C)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Quantity
                  </label>
                  <Input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    value={formData.quantityValue}
                    onChange={(e) => setFormData({ ...formData, quantityValue: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Unit
                  </label>
                  <select
                    className="flex h-10 w-full rounded-lg border border-cream-400 bg-cream-50 px-3 py-2 text-sm text-forest-950"
                    value={formData.quantityUnit}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        quantityUnit: e.target.value as any,
                      })
                    }
                  >
                    <option value="PORTIONS">Portions</option>
                    <option value="KG">Kilograms (kg)</option>
                    <option value="TRAYS">Catering Trays</option>
                    <option value="BOXES">Boxes</option>
                    <option value="LITERS">Liters</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Temp (°C)
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    value={formData.temperatureCelsius}
                    onChange={(e) =>
                      setFormData({ ...formData, temperatureCelsius: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Expires In (hrs)
                  </label>
                  <Input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="72"
                    required
                    value={formData.expiryHours}
                    onChange={(e) => setFormData({ ...formData, expiryHours: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-2">
                  Dietary Information Tags
                </label>
                <div className="flex flex-wrap gap-2">
                  {AVAILABLE_DIETARY_TAGS.map((tag) => {
                    const active = formData.dietaryTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleDietaryTag(tag)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-forest-900 text-cream-50 border-forest-900'
                            : 'bg-cream-100 text-forest-900 border-cream-300 hover:bg-cream-200'
                        }`}
                      >
                        {tag.replace('_', ' ')}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Allergens (comma-separated)
                  </label>
                  <Input
                    value={formData.allergens}
                    onChange={(e) => setFormData({ ...formData, allergens: e.target.value })}
                    placeholder="DAIRY, GLUTEN"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Pickup Address &amp; PostGIS Pin (Places Autocomplete)
                  </label>
                  <LocationSearchInput
                    latitude={parseFloat(formData.latitude) || 26.8979}
                    longitude={parseFloat(formData.longitude) || 75.808}
                    addressLabel={formData.pickupAddress}
                    onAddressChange={(val) =>
                      setFormData((prev) => ({ ...prev, pickupAddress: val }))
                    }
                    onSelectLocation={(loc) =>
                      setFormData((prev) => ({
                        ...prev,
                        pickupAddress: loc.label,
                        latitude: String(loc.latitude),
                        longitude: String(loc.longitude),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Latitude
                  </label>
                  <Input
                    type="number"
                    step="0.0001"
                    required
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-forest-900 mb-1">
                    Longitude
                  </label>
                  <Input
                    type="number"
                    step="0.0001"
                    required
                    value={formData.longitude}
                    onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                  />
                </div>
              </div>

              <MediaUploader
                mode="multiple"
                maxFiles={6}
                folder="listings"
                visibility="public"
                value={formData.images}
                onChange={(nextImages) => setFormData((prev) => ({ ...prev, images: nextImages }))}
                manualPlaceholder="https://images.unsplash.com/..."
                label="Food Batch Photos (Upload multiple images to Cloudinary / media store)"
                helperText="Select up to 6 photos (JPEG, PNG, WEBP, max 5 MB each). Saved in food_images."
                testId="listing-images-uploader"
              />

              <div>
                <label className="block text-xs font-semibold text-forest-900 mb-1">
                  Packaging &amp; Hand-Off Instructions
                </label>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-cream-400 bg-cream-50 p-3 text-sm text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-700"
                  value={formData.handlingNotes}
                  onChange={(e) => setFormData({ ...formData, handlingNotes: e.target.value })}
                />
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-cream-200">
                <div className="flex items-center gap-2 text-xs text-forest-800/70">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Protected by Good Samaritan Act</span>
                </div>
                <Button type="submit" disabled={submitting} className="gap-2">
                  <span>{submitting ? 'Publishing...' : 'Publish Surplus Batch'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>
          </div>

          {/* Live Preview Panel */}
          <div className="space-y-4">
            <h3 className="font-serif text-lg font-bold text-forest-950">
              Live Listing Preview
            </h3>
            <Card className="p-6 bg-cream-50 border-forest-800/30 space-y-4">
              <div className="flex items-center justify-between">
                <Badge variant="forest">{formData.category.replace('_', ' ')}</Badge>
                <Badge variant="urgent">Expires in {formData.expiryHours}h</Badge>
              </div>

              <div>
                <h4 className="font-serif text-xl font-bold text-forest-950 leading-snug">
                  {formData.title || 'Untitled Batch'}
                </h4>
                <p className="text-xs text-forest-800/70 mt-1">{donorName}</p>
              </div>

              {formData.images.length > 0 && (
                <div className="rounded-xl overflow-hidden border border-cream-200 bg-forest-950 h-36">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={formData.images[0]}
                    alt="Primary listing preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="p-3 rounded-xl bg-cream-100 border border-cream-200 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-forest-800/60">Quantity:</span>
                  <span className="font-bold text-forest-950">
                    {formData.quantityValue} {formData.quantityUnit}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-forest-800/60">Core Temp Log:</span>
                  <span className="font-semibold text-emerald-700">
                    {formData.temperatureCelsius || 'N/A'}°C
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-forest-800/60">Storage Mode:</span>
                  <span className="font-medium text-forest-950">
                    {formData.storageRequirement.replace('_', ' ')}
                  </span>
                </div>
              </div>

              <p className="text-xs text-forest-800/80 leading-relaxed italic">
                &ldquo;{formData.handlingNotes}&rdquo;
              </p>
            </Card>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
