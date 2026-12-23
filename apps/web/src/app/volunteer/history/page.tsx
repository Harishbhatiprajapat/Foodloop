'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  MapPin,
  History,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Star,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { RateDeliveryModal } from '@/components/reviews/RateDeliveryModal';
import { useAuth } from '@/contexts/AuthContext';
import { ApiPickup, ApiRatingReview, pickupsApi, ratingsApi } from '@/lib/api-services';

export default function VolunteerHistoryPage() {
  const { user } = useAuth();
  const [completed, setCompleted] = useState<ApiPickup[]>([]);
  const [myReviewsByReservation, setMyReviewsByReservation] = useState<
    Record<string, ApiRatingReview>
  >({});
  const [ratingTarget, setRatingTarget] = useState<ApiPickup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/volunteer/dashboard', icon: LayoutDashboard },
    { label: 'Available Tasks', href: '/volunteer/tasks', icon: MapPin },
    { label: 'Rescue History', href: '/volunteer/history', icon: History },
  ];

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, reviewsRes] = await Promise.all([
        pickupsApi.getAll(),
        ratingsApi.getMyReviews().catch(() => ({ data: [] as ApiRatingReview[] })),
      ]);
      const rows = (res.data || []).filter(
        (p) =>
          p.pickupStatus === 'COMPLETED' &&
          (!user || user.role === 'ADMIN' || p.volunteerUserId === user.id),
      );
      setCompleted(rows);
      const reviewMap: Record<string, ApiRatingReview> = {};
      for (const review of reviewsRes.data || []) {
        reviewMap[review.reservationId] = review;
      }
      setMyReviewsByReservation(reviewMap);
    } catch (err: any) {
      setError(err.message || 'Unable to load rescue history.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <DashboardShell
      role="volunteer"
      title="Personal Rescue Milestones"
      description="Verified record of your completed food rescue deliveries, route metrics, and post-delivery reviews."
      navItems={navItems}
      actions={
        <Button variant="outline" size="sm" onClick={loadHistory} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-2xl border border-cream-300 bg-cream-50 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-200/70 border-b border-cream-300 text-forest-800 font-semibold uppercase tracking-wider">
              <tr>
                <th className="p-4">Completed Date</th>
                <th className="p-4">Route Traveled</th>
                <th className="p-4">Food Batch</th>
                <th className="p-4">Distance</th>
                <th className="p-4">Status</th>
                <th className="p-4">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200 text-forest-900">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-forest-800/60">
                    Loading delivery milestones...
                  </td>
                </tr>
              ) : completed.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-forest-800/60">
                    No completed rescue deliveries recorded yet.
                  </td>
                </tr>
              ) : (
                completed.map((rescue) => {
                  const existingReview = myReviewsByReservation[rescue.reservationId];
                  return (
                    <tr key={rescue.id} className="hover:bg-cream-100/50 transition-colors">
                      <td className="p-4 font-mono text-forest-800">
                        {rescue.completedAt
                          ? new Date(rescue.completedAt).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="p-4 font-semibold text-forest-950">
                        {rescue.donorName} &rarr; {rescue.ngoName}
                      </td>
                      <td className="p-4">{rescue.listingTitle}</td>
                      <td className="p-4">{rescue.estimatedDistanceKm ?? 0} km</td>
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Verified Delivery</span>
                        </span>
                      </td>
                      <td className="p-4">
                        {existingReview ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRatingTarget(rescue)}
                            className="text-xs gap-1 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          >
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            <span>Rated {existingReview.rating}/5 (Edit)</span>
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRatingTarget(rescue)}
                            className="text-xs gap-1"
                          >
                            <Star className="w-3 h-3 text-amber-500" />
                            <span>Rate Rescue</span>
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <RateDeliveryModal
        open={Boolean(ratingTarget)}
        reservationId={ratingTarget?.reservationId ?? null}
        existingReview={
          ratingTarget ? (myReviewsByReservation[ratingTarget.reservationId] ?? null) : null
        }
        batchTitle={ratingTarget?.listingTitle}
        subjectLabel={
          ratingTarget ? `${ratingTarget.donorName} & ${ratingTarget.ngoName}` : undefined
        }
        showFoodRatings={true}
        onClose={() => setRatingTarget(null)}
        onSubmitted={(review) =>
          setMyReviewsByReservation((prev) => ({ ...prev, [review.reservationId]: review }))
        }
      />
    </DashboardShell>
  );
}
