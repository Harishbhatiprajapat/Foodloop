'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  PlusCircle,
  PackageOpen,
  History,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Navigation,
  Star,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RateDeliveryModal } from '@/components/reviews/RateDeliveryModal';
import {
  ApiPickup,
  ApiRatingReview,
  ApiReservation,
  pickupsApi,
  ratingsApi,
  reservationsApi,
} from '@/lib/api-services';

export default function DonorHistoryPage() {
  const [reservations, setReservations] = useState<ApiReservation[]>([]);
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [myReviewsByReservation, setMyReviewsByReservation] = useState<
    Record<string, ApiRatingReview>
  >({});
  const [ratingTarget, setRatingTarget] = useState<ApiReservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/donor/dashboard', icon: LayoutDashboard },
    { label: 'Create Listing', href: '/donor/create-listing', icon: PlusCircle },
    { label: 'Active Listings', href: '/donor/listings', icon: PackageOpen },
    { label: 'Rescue History', href: '/donor/history', icon: History },
  ];

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resRes, pickupsRes, reviewsRes] = await Promise.all([
        reservationsApi.getAll(),
        pickupsApi.getAll(),
        ratingsApi.getMyReviews().catch(() => ({ data: [] as ApiRatingReview[] })),
      ]);
      setReservations(resRes.data || []);
      setPickups(pickupsRes.data || []);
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
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const pickupByReservation = new Map(pickups.map((p) => [p.reservationId, p]));

  return (
    <DashboardShell
      role="donor"
      title="Surplus Redistribution Ledger"
      description="Auditable log of food reservations, recipient shelter claims, and completed dispatches."
      navItems={navItems}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={loadHistory}
          className="gap-2 border-cream-400 bg-cream-50"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh Ledger</span>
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
                <th className="p-4">Reserved Date</th>
                <th className="p-4">Batch Title</th>
                <th className="p-4">Recipient Shelter</th>
                <th className="p-4">Portions Claimed</th>
                <th className="p-4">Pickup Status</th>
                <th className="p-4">Reservation Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200 text-forest-900">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-forest-800/60">
                    Loading donor redistribution ledger...
                  </td>
                </tr>
              ) : reservations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-forest-800/60">
                    No reservations or dispatches recorded for your kitchen yet.
                  </td>
                </tr>
              ) : (
                reservations.map((item) => {
                  const pickup = pickupByReservation.get(item.id);
                  return (
                    <tr key={item.id} className="hover:bg-cream-100/50 transition-colors">
                      <td className="p-4 font-mono text-forest-800">
                        {new Date(item.reservedAt).toLocaleDateString()}
                      </td>
                      <td className="p-4 font-semibold text-forest-950">
                        {item.listingTitle || item.listingId}
                      </td>
                      <td className="p-4">{item.ngoName || item.ngoId}</td>
                      <td className="p-4 font-bold text-forest-950">
                        {item.reservedQuantity} portions
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">
                            {pickup ? pickup.pickupStatus : 'AWAITING_DISPATCH'}
                          </Badge>
                          {pickup && (
                            <Link
                              href={`/track/${pickup.id}`}
                              className="inline-flex items-center gap-1 text-forest-800 font-semibold hover:underline"
                            >
                              <Navigation className="w-3 h-3" />
                              <span>Track</span>
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{item.status}</span>
                        </span>
                      </td>
                      <td className="p-4">
                        {item.status === 'COMPLETED' || pickup?.pickupStatus === 'COMPLETED' ? (
                          myReviewsByReservation[item.id] ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setRatingTarget(item)}
                              className="text-xs gap-1 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            >
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              <span>
                                Rated {myReviewsByReservation[item.id].rating}/5 (Edit)
                              </span>
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs gap-1"
                              onClick={() => setRatingTarget(item)}
                            >
                              <Star className="w-3 h-3 text-amber-500" />
                              <span>Rate Rescue</span>
                            </Button>
                          )
                        ) : (
                          <span className="text-forest-800/50">—</span>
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
        reservationId={ratingTarget?.id ?? null}
        existingReview={
          ratingTarget ? (myReviewsByReservation[ratingTarget.id] ?? null) : null
        }
        batchTitle={ratingTarget?.listingTitle}
        subjectLabel={ratingTarget?.ngoName || 'Recipient NGO'}
        showFoodRatings={false}
        onClose={() => setRatingTarget(null)}
        onSubmitted={(review) =>
          setMyReviewsByReservation((prev) => ({ ...prev, [review.reservationId]: review }))
        }
      />
    </DashboardShell>
  );
}
