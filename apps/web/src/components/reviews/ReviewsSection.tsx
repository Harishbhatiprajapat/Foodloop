'use client';

import React from 'react';
import { MessageSquareQuote, Star } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ApiRatingsListResponse } from '@/lib/api-services';

interface ReviewsSectionProps {
  title?: string;
  subtitle?: string;
  data: ApiRatingsListResponse | null;
  loading?: boolean;
  emptyText?: string;
  headerActions?: React.ReactNode;
}

export function ReviewsSection({
  title = 'Verified Rescue Reviews',
  subtitle = 'Post-delivery feedback submitted after verified rescue completions.',
  data,
  loading = false,
  emptyText = 'No verified post-delivery reviews recorded yet.',
  headerActions,
}: ReviewsSectionProps) {
  const summary = data?.summary;
  const reviews = data?.reviews || [];

  return (
    <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream-200 pb-3">
        <div>
          <h3 className="font-serif text-xl font-bold text-forest-950">{title}</h3>
          <p className="text-xs text-forest-800/70">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {summary && summary.totalReviews > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              <span className="text-sm font-bold text-forest-950">
                {summary.averageRating.toFixed(1)}
              </span>
              <span className="text-xs text-forest-800/70">
                ({summary.totalReviews} {summary.totalReviews === 1 ? 'review' : 'reviews'})
              </span>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-24 rounded-xl bg-cream-200/50 animate-pulse" />
      ) : summary && summary.totalReviews > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-xs">
            {summary.averageFreshnessRating !== null && (
              <Badge variant="outline">
                Freshness: {summary.averageFreshnessRating.toFixed(1)}/5
              </Badge>
            )}
            {summary.averageQualityRating !== null && (
              <Badge variant="outline">
                Quality: {summary.averageQualityRating.toFixed(1)}/5
              </Badge>
            )}
            {summary.averagePickupExperienceRating !== null && (
              <Badge variant="outline">
                Pickup: {summary.averagePickupExperienceRating.toFixed(1)}/5
              </Badge>
            )}
            {(summary.averageDeliveryExperienceRating !== null ||
              summary.averageTimelinessRating !== null) && (
              <Badge variant="outline">
                Delivery:{' '}
                {(
                  summary.averageDeliveryExperienceRating ??
                  summary.averageTimelinessRating ??
                  0
                ).toFixed(1)}
                /5
              </Badge>
            )}
          </div>

          <div className="space-y-2.5">
            {reviews.slice(0, 6).map((rev) => (
              <div
                key={rev.id}
                className="p-3.5 rounded-xl bg-cream-100/70 border border-cream-200 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-forest-950">
                      {rev.reviewerName || 'Verified Partner'}
                    </span>
                    {rev.reviewerRole && (
                      <Badge variant="sage" className="text-[10px]">
                        {rev.reviewerRole}
                      </Badge>
                    )}
                    {rev.listingTitle && (
                      <span className="text-forest-800/65">• {rev.listingTitle}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-forest-800/55">
                      {new Date(rev.createdAt).toLocaleDateString()}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{rev.rating}/5</span>
                    </span>
                  </div>
                </div>

                {(rev.foodFreshnessRating ||
                  rev.foodQualityRating ||
                  rev.pickupExperienceRating ||
                  rev.deliveryExperienceRating ||
                  rev.timelinessRating) && (
                  <div className="flex flex-wrap gap-2 text-[11px] text-forest-800/75">
                    {rev.foodFreshnessRating ? (
                      <span>Freshness: {rev.foodFreshnessRating}/5</span>
                    ) : null}
                    {rev.foodQualityRating ? (
                      <span>Quality: {rev.foodQualityRating}/5</span>
                    ) : null}
                    {rev.pickupExperienceRating ? (
                      <span>Pickup: {rev.pickupExperienceRating}/5</span>
                    ) : null}
                    {rev.deliveryExperienceRating || rev.timelinessRating ? (
                      <span>
                        Delivery: {rev.deliveryExperienceRating ?? rev.timelinessRating}/5
                      </span>
                    ) : null}
                  </div>
                )}

                {rev.comment && (
                  <p className="text-xs text-forest-800/85 leading-relaxed flex items-start gap-1.5">
                    <MessageSquareQuote className="w-3.5 h-3.5 text-forest-700/60 shrink-0 mt-0.5" />
                    <span>{rev.comment}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-xs text-forest-800/65">{emptyText}</p>
      )}
    </Card>
  );
}
