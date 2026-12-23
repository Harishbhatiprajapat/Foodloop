'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Pencil, X } from 'lucide-react';
import { DietaryTag, FoodCategory, StorageRequirement } from '@foodloop/shared-types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocationSearchInput } from '@/components/maps/LocationSearchInput';
import { MediaUploader } from '@/components/uploads/MediaUploader';
import { useAuth } from '@/contexts/AuthContext';
import { ApiFoodListing, foodListingsApi } from '@/lib/api-services';

const AVAILABLE_DIETARY_TAGS: DietaryTag[] = [
  'VEGETARIAN',
  'VEGAN',
  'HALAL',
  'GLUTEN_FREE',
  'DAIRY_FREE',
  'NUT_FREE',
];

function toDatetimeLocalValue(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

interface EditFoodListingModalProps {
  listing: ApiFoodListing | null;
  open: boolean;
  onClose: () => void;
  onSaved: (updated: ApiFoodListing) => void;
}

export function EditFoodListingModal({
  listing,
  open,
  onClose,
  onSaved,
}: EditFoodListingModalProps) {
  const { notify } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<FoodCategory>('COOKED_MEALS');
  const [storageRequirement, setStorageRequirement] =
    useState<StorageRequirement>('HOT_HOLDING');
  const [quantityValue, setQuantityValue] = useState('1');
  const [quantityUnit, setQuantityUnit] = useState<
    'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS'
  >('PORTIONS');
  const [temperatureCelsius, setTemperatureCelsius] = useState('');
  const [dietaryTags, setDietaryTags] = useState<DietaryTag[]>([]);
  const [allergensText, setAllergensText] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [latitude, setLatitude] = useState(26.8979);
  const [longitude, setLongitude] = useState(75.808);
  const [availableFrom, setAvailableFrom] = useState('');
  const [pickupWindowEnd, setPickupWindowEnd] = useState('');
  const [expiryAt, setExpiryAt] = useState('');
  const [storageInstructions, setStorageInstructions] = useState('');
  const [images, setImages] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && listing) {
      setTitle(listing.title || '');
      setDescription(listing.description || '');
      setCategory(listing.category);
      setStorageRequirement(listing.storageRequirement);
      setQuantityValue(String(listing.quantity));
      setQuantityUnit(listing.quantityUnit);
      setTemperatureCelsius(
        listing.initialTemperatureCelsius !== null &&
          listing.initialTemperatureCelsius !== undefined
          ? String(listing.initialTemperatureCelsius)
          : '',
      );
      setDietaryTags(Array.isArray(listing.dietaryTags) ? listing.dietaryTags : []);
      setAllergensText(
        Array.isArray(listing.allergens) ? listing.allergens.join(', ') : '',
      );
      setPickupAddress(listing.pickupAddress || '');
      setLatitude(listing.location?.latitude ?? 26.8979);
      setLongitude(listing.location?.longitude ?? 75.808);
      setAvailableFrom(toDatetimeLocalValue(listing.availableFrom));
      setPickupWindowEnd(toDatetimeLocalValue(listing.pickupWindowEnd));
      setExpiryAt(toDatetimeLocalValue(listing.expiryAt));
      setStorageInstructions(listing.storageInstructions || '');
      setImages(Array.isArray(listing.images) ? listing.images : []);
      setError(null);
    }
  }, [open, listing]);

  if (!open || !listing) return null;

  const reservedQty = Math.max(0, listing.quantity - listing.remainingQuantity);
  const parsedQty = parseFloat(quantityValue);
  const projectedRemaining = Number.isFinite(parsedQty)
    ? Math.max(0, Math.round((parsedQty - reservedQty) * 100) / 100)
    : listing.remainingQuantity;

  const toggleDietaryTag = (tag: DietaryTag) => {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim() || !description.trim() || !pickupAddress.trim()) {
      setError('Food title, description, and pickup address are required.');
      return;
    }

    if (!Number.isFinite(parsedQty) || parsedQty < 0.5) {
      setError('Available quantity must be at least 0.5.');
      return;
    }

    if (parsedQty < reservedQty) {
      setError(
        `Available quantity (${parsedQty}) cannot be lower than already reserved quantity (${reservedQty} ${listing.quantityUnit.toLowerCase()}).`,
      );
      return;
    }

    if (projectedRemaining > parsedQty) {
      setError('Remaining quantity cannot exceed total available quantity.');
      return;
    }

    const availableDate = availableFrom ? new Date(availableFrom) : new Date(listing.availableFrom);
    const expiryDate = expiryAt ? new Date(expiryAt) : new Date(listing.expiryAt);
    const windowEndDate = pickupWindowEnd ? new Date(pickupWindowEnd) : undefined;

    if (Number.isNaN(expiryDate.getTime()) || expiryDate <= new Date()) {
      setError('Expiry time must be in the future.');
      return;
    }

    if (expiryDate <= availableDate) {
      setError('Expiry time must be later than the pickup window start.');
      return;
    }

    if (
      windowEndDate &&
      (Number.isNaN(windowEndDate.getTime()) ||
        windowEndDate <= availableDate ||
        windowEndDate > expiryDate)
    ) {
      setError('Pickup window end must fall between pickup start and expiry time.');
      return;
    }

    setSaving(true);
    try {
      const parsedTemp = temperatureCelsius.trim() ? parseFloat(temperatureCelsius) : undefined;
      const allergens = allergensText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await foodListingsApi.update(listing.id, {
        title: title.trim(),
        description: description.trim(),
        category,
        storageRequirement,
        quantityValue: parsedQty,
        quantityUnit,
        dietaryTags,
        allergens,
        pickupAddress: pickupAddress.trim(),
        latitude,
        longitude,
        availableFrom: availableDate.toISOString(),
        ...(windowEndDate ? { pickupWindowEnd: windowEndDate.toISOString() } : {}),
        expiresAt: expiryDate.toISOString(),
        ...(parsedTemp !== undefined && Number.isFinite(parsedTemp)
          ? { temperatureCelsius: parsedTemp }
          : {}),
        storageInstructions: storageInstructions.trim() || undefined,
        images,
      });

      notify({
        type: 'success',
        title: 'Food listing updated',
        description: `"${res.data.title}" changes are live across discovery feeds.`,
      });
      onSaved(res.data);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to update food listing.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-listing-title"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-cream-50 border border-cream-300 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-forest-900 text-cream-50 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Pencil className="w-4 h-4 text-emerald-300 shrink-0" />
            <h2 id="edit-listing-title" className="font-serif text-lg font-semibold truncate">
              Edit Food Listing
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit listing modal"
            className="p-1 rounded-lg hover:bg-forest-800 text-cream-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div
              data-testid="edit-listing-error"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 rounded-xl bg-cream-100 border border-cream-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              Protected Reserved Quantity:{' '}
              <strong className="text-forest-950">
                {reservedQty} {listing.quantityUnit}
              </strong>
            </span>
            <span>
              Projected Remaining After Save:{' '}
              <strong className="text-emerald-700">
                {projectedRemaining} {quantityUnit}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="edit-title" className="block font-semibold text-forest-900 mb-1">
                Food Title
              </label>
              <Input
                id="edit-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="edit-description" className="block font-semibold text-forest-900 mb-1">
                Description
              </label>
              <textarea
                id="edit-description"
                rows={2}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-cream-400 bg-white p-2.5 text-xs text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
            </div>

            <div>
              <label htmlFor="edit-category" className="block font-semibold text-forest-900 mb-1">
                Food Category
              </label>
              <select
                id="edit-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as FoodCategory)}
                className="flex h-10 w-full rounded-lg border border-cream-400 bg-white px-3 text-xs text-forest-950"
              >
                <option value="COOKED_MEALS">Cooked Meals</option>
                <option value="BAKERY">Bakery &amp; Pastries</option>
                <option value="RAW_PRODUCE">Fresh Produce</option>
                <option value="PACKAGED_GOODS">Packaged Goods</option>
                <option value="DAIRY">Dairy &amp; Milk</option>
                <option value="BEVERAGES">Beverages</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-storage" className="block font-semibold text-forest-900 mb-1">
                Storage Requirements
              </label>
              <select
                id="edit-storage"
                value={storageRequirement}
                onChange={(e) => setStorageRequirement(e.target.value as StorageRequirement)}
                className="flex h-10 w-full rounded-lg border border-cream-400 bg-white px-3 text-xs text-forest-950"
              >
                <option value="HOT_HOLDING">Hot Holding (&gt;= 60°C)</option>
                <option value="REFRIGERATED">Refrigerated (0–4°C)</option>
                <option value="FROZEN">Frozen (&lt;= -18°C)</option>
                <option value="ROOM_TEMPERATURE">Room Temperature / Dry</option>
              </select>
            </div>

            <div>
              <label htmlFor="edit-quantity" className="block font-semibold text-forest-900 mb-1">
                Total Available Quantity
              </label>
              <div className="flex gap-2">
                <Input
                  id="edit-quantity"
                  type="number"
                  step="0.5"
                  min={Math.max(0.5, reservedQty)}
                  required
                  value={quantityValue}
                  onChange={(e) => setQuantityValue(e.target.value)}
                />
                <select
                  aria-label="Quantity unit"
                  value={quantityUnit}
                  onChange={(e) => setQuantityUnit(e.target.value as typeof quantityUnit)}
                  className="flex h-10 rounded-lg border border-cream-400 bg-white px-2.5 text-xs text-forest-950"
                >
                  <option value="PORTIONS">PORTIONS</option>
                  <option value="KG">KG</option>
                  <option value="LITERS">LITERS</option>
                  <option value="BOXES">BOXES</option>
                  <option value="TRAYS">TRAYS</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="edit-temp" className="block font-semibold text-forest-900 mb-1">
                Core Temperature (°C)
              </label>
              <Input
                id="edit-temp"
                type="number"
                step="0.1"
                value={temperatureCelsius}
                onChange={(e) => setTemperatureCelsius(e.target.value)}
                placeholder="65.0"
              />
            </div>

            <div>
              <label htmlFor="edit-available-from" className="block font-semibold text-forest-900 mb-1">
                Pickup Window Start
              </label>
              <Input
                id="edit-available-from"
                type="datetime-local"
                value={availableFrom}
                onChange={(e) => setAvailableFrom(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="edit-pickup-end" className="block font-semibold text-forest-900 mb-1">
                Pickup Window End
              </label>
              <Input
                id="edit-pickup-end"
                type="datetime-local"
                value={pickupWindowEnd}
                onChange={(e) => setPickupWindowEnd(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="edit-expiry" className="block font-semibold text-forest-900 mb-1">
                Food Expiry Time
              </label>
              <Input
                id="edit-expiry"
                type="datetime-local"
                required
                value={expiryAt}
                onChange={(e) => setExpiryAt(e.target.value)}
              />
            </div>
          </div>

          <div>
            <span className="block font-semibold text-forest-900 mb-1.5">Dietary Tags</span>
            <div className="flex flex-wrap gap-1.5">
              {AVAILABLE_DIETARY_TAGS.map((tag) => {
                const active = dietaryTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleDietaryTag(tag)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-forest-900 text-cream-50 border-forest-900'
                        : 'bg-cream-100 text-forest-800 border-cream-300 hover:bg-cream-200'
                    }`}
                  >
                    {tag.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-allergens" className="block font-semibold text-forest-900 mb-1">
                Allergens (comma-separated)
              </label>
              <Input
                id="edit-allergens"
                value={allergensText}
                onChange={(e) => setAllergensText(e.target.value)}
                placeholder="DAIRY, GLUTEN, NUTS"
              />
            </div>

            <div>
              <label htmlFor="edit-instructions" className="block font-semibold text-forest-900 mb-1">
                Storage &amp; Hand-Off Instructions
              </label>
              <Input
                id="edit-instructions"
                value={storageInstructions}
                onChange={(e) => setStorageInstructions(e.target.value)}
                placeholder="Insulated steel containers"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-forest-900 mb-1">
              Pickup Address &amp; PostGIS Location
            </label>
            <LocationSearchInput
              latitude={latitude}
              longitude={longitude}
              addressLabel={pickupAddress}
              onAddressChange={setPickupAddress}
              onSelectLocation={(loc) => {
                setPickupAddress(loc.label);
                setLatitude(loc.latitude);
                setLongitude(loc.longitude);
              }}
            />
          </div>

          <MediaUploader
            mode="multiple"
            maxFiles={6}
            folder="listings"
            visibility="public"
            value={images}
            onChange={setImages}
            manualPlaceholder="https://images.unsplash.com/..."
            label="Food Images (Upload or update gallery)"
            testId="edit-listing-images-uploader"
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-cream-200">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel Changes
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Changes...' : 'Save Changes'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
