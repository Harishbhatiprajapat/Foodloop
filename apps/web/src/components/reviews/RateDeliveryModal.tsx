'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { ApiRatingReview, ratingsApi } from '@/lib/api-services';

interface RateDeliveryModalProps {
  open: boolean;
  reservationId: string | null;
  existingReview?: ApiRatingReview | null;
  batchTitle?: string;
  subjectLabel?: string;
  showFoodRatings?: boolean;
  showFreshnessRating?: boolean;
  onClose: () => void;
  onSubmitted?: (review: ApiRatingReview) => void;
}

function StarSelector({
  label,
  value,
  onChange,
  testIdPrefix,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  testIdPrefix: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-forest-900">{label}</span>
        <span className="font-mono text-forest-700">{value}/5</span>
      </div>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((score) => {
          const active = score <= value;
          return (
            <button
              key={score}
              type="button"
              data-testid={`${testIdPrefix}-${score}`}
              aria-label={`${label}: ${score} star${score === 1 ? '' : 's'}`}
              onClick={() => onChange(score)}
              className="p-1.5 rounded-lg border border-cream-300 bg-cream-100 hover:bg-cream-200 transition-colors focus:outline-none focus:ring-2 focus:ring-forest-700"
            >
              <Star
                className={`w-4 h-4 transition-colors ${
                  active ? 'fill-amber-500 text-amber-500' : 'text-forest-800/30'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RateDeliveryModal({
  open,
  reservationId,
  existingReview = null,
  batchTitle,
  subjectLabel,
  showFoodRatings,
  showFreshnessRating = true,
  onClose,
  onSubmitted,
}: RateDeliveryModalProps) {
  const { notify } = useAuth();
  const isEditing = Boolean(existingReview?.id);
  const includeFoodCriteria = showFoodRatings ?? showFreshnessRating;

  const [rating, setRating] = useState(5);
  const [foodFreshnessRating, setFoodFreshnessRating] = useState(5);
  const [foodQualityRating, setFoodQualityRating] = useState(5);
  const [pickupExperienceRating, setPickupExperienceRating] = useState(5);
  const [deliveryExperienceRating, setDeliveryExperienceRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRating(existingReview?.rating ?? 5);
      setFoodFreshnessRating(existingReview?.foodFreshnessRating ?? 5);
      setFoodQualityRating(existingReview?.foodQualityRating ?? 5);
      setPickupExperienceRating(existingReview?.pickupExperienceRating ?? 5);
      setDeliveryExperienceRating(
        existingReview?.deliveryExperienceRating ?? existingReview?.timelinessRating ?? 5,
      );
      setComment(existingReview?.comment ?? '');
      setError(null);
    }
  }, [open, reservationId, existingReview]);

  if (!open || !reservationId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const basePayload = {
        rating,
        ...(includeFoodCriteria ? { foodFreshnessRating, foodQualityRating } : {}),
        pickupExperienceRating,
        deliveryExperienceRating,
        timelinessRating: deliveryExperienceRating,
        comment: comment.trim() || undefined,
      };

      const res =
        isEditing && existingReview
          ? await ratingsApi.update(existingReview.id, basePayload)
          : await ratingsApi.create({ reservationId, ...basePayload });

      notify({
        type: 'success',
        title: isEditing ? 'Review updated' : 'Thank you for rating this rescue',
        description: 'Your verified feedback has updated partner trust scores.',
      });
      onSubmitted?.(res.data);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Unable to submit rating. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/60 backdrop-blur-xs overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rate-delivery-title"
        className="w-full max-w-lg rounded-2xl bg-cream-50 border border-cream-300 shadow-2xl overflow-hidden my-auto"
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 bg-forest-900 text-cream-50">
          <div className="min-w-0">
            <h2 id="rate-delivery-title" className="font-serif text-lg font-semibold truncate">
              {isEditing ? 'Edit Your Rescue Review' : 'Rate Completed Rescue'}
            </h2>
            {batchTitle && (
              <p className="text-xs text-cream-200/80 truncate mt-0.5">{batchTitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rating modal"
            className="p-1 rounded-lg hover:bg-forest-800 text-cream-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {subjectLabel && (
            <div className="px-3 py-2 rounded-xl bg-cream-100 border border-cream-300 text-xs text-forest-800">
              Reviewing: <span className="font-semibold text-forest-950">{subjectLabel}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <StarSelector
            label="Overall Rescue Experience"
            value={rating}
            onChange={setRating}
            testIdPrefix="overall-star"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            {includeFoodCriteria && (
              <>
                <StarSelector
                  label="Food Freshness"
                  value={foodFreshnessRating}
                  onChange={setFoodFreshnessRating}
                  testIdPrefix="freshness-star"
                />
                <StarSelector
                  label="Food Quality"
                  value={foodQualityRating}
                  onChange={setFoodQualityRating}
                  testIdPrefix="quality-star"
                />
              </>
            )}
            <StarSelector
              label="Pickup Experience"
              value={pickupExperienceRating}
              onChange={setPickupExperienceRating}
              testIdPrefix="pickup-star"
            />
            <StarSelector
              label="Delivery Experience"
              value={deliveryExperienceRating}
              onChange={setDeliveryExperienceRating}
              testIdPrefix="delivery-star"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rating-comment" className="block text-xs font-semibold text-forest-900">
              Written Feedback (optional)
            </label>
            <textarea
              id="rating-comment"
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share food freshness, quality, pickup coordination, or delivery handoff feedback..."
              className="w-full rounded-xl border border-cream-300 bg-white px-3 py-2 text-xs text-forest-950 placeholder:text-forest-800/45 focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
            <p className="text-[11px] text-forest-800/55 text-right">{comment.length}/500</p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-cream-200">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting} className="gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {submitting ? 'Saving...' : isEditing ? 'Update Review' : 'Submit Review'}
              </span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
