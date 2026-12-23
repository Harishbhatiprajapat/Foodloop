'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Compass,
  BookmarkCheck,
  Truck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Thermometer,
  Navigation,
  Star,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { RateDeliveryModal } from '@/components/reviews/RateDeliveryModal';
import { useAuth } from '@/contexts/AuthContext';
import { ApiPickup, ApiRatingReview, pickupsApi, ratingsApi } from '@/lib/api-services';

export default function NgoPickupsPage() {
  const { notify } = useAuth();
  const [pickups, setPickups] = useState<ApiPickup[]>([]);
  const [myReviewsByReservation, setMyReviewsByReservation] = useState<
    Record<string, ApiRatingReview>
  >({});
  const [ratingTarget, setRatingTarget] = useState<ApiPickup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [tempInput, setTempInput] = useState('4.5');
  const [submitting, setSubmitting] = useState(false);

  const navItems = [
    { label: 'Overview', href: '/ngo/dashboard', icon: LayoutDashboard },
    { label: 'Discover Food', href: '/ngo/discover', icon: Compass },
    { label: 'Active Reservations', href: '/ngo/reservations', icon: BookmarkCheck },
    { label: 'Pickup Logs', href: '/ngo/pickups', icon: Truck },
  ];

  const loadPickups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, reviewsRes] = await Promise.all([
        pickupsApi.getAll(),
        ratingsApi.getMyReviews().catch(() => ({ data: [] as ApiRatingReview[] })),
      ]);
      setPickups(res.data || []);
      const reviewMap: Record<string, ApiRatingReview> = {};
      for (const review of reviewsRes.data || []) {
        reviewMap[review.reservationId] = review;
      }
      setMyReviewsByReservation(reviewMap);
    } catch (err: any) {
      setError(err.message || 'Unable to load pickup logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPickups();
  }, [loadPickups]);

  const handleVerifyDelivery = async (e: React.FormEvent, pickupId: string) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await pickupsApi.verifyDelivery(pickupId, {
        otp: otpInput.trim(),
        temperatureCelsius: parseFloat(tempInput) || 4.5,
      });
      notify({
        type: 'success',
        title: 'Delivery confirmed & impact recorded',
        description: 'Environmental impact metrics have been updated in the ledger.',
      });
      setVerifyingId(null);
      setOtpInput('');
      await loadPickups();
    } catch (err: any) {
      notify({
        type: 'error',
        title: 'Verification failed',
        description: err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      role="ngo"
      title="Pickup & Intake Verification Logs"
      description="Monitor incoming food dispatches, verify delivery OTPs at intake, and audit historical deliveries."
      navItems={navItems}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={loadPickups}
          className="gap-2 border-cream-400 bg-cream-50"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh Logs</span>
        </Button>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {verifyingId && (
        <Card className="p-5 bg-cream-50 border-forest-700 space-y-3">
          <h3 className="font-serif text-lg font-bold text-forest-950">
            Confirm Shelter Intake (Delivery OTP &amp; Temperature)
          </h3>
          <form
            onSubmit={(e) => handleVerifyDelivery(e, verifyingId)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                6-Digit Delivery OTP
              </label>
              <Input
                required
                maxLength={6}
                minLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="6-digit code"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Intake Temperature (°C)
              </label>
              <Input
                type="number"
                step="0.1"
                required
                value={tempInput}
                onChange={(e) => setTempInput(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={submitting} className="flex-1">
                {submitting ? 'Verifying...' : 'Complete Delivery'}
              </Button>
              <Button type="button" variant="outline" onClick={() => setVerifyingId(null)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="rounded-2xl border border-cream-300 bg-cream-50 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-200/70 border-b border-cream-300 text-forest-800 font-semibold uppercase tracking-wider">
              <tr>
                <th className="p-4">Updated</th>
                <th className="p-4">Donor &amp; Food Batch</th>
                <th className="p-4">Distance / ETA</th>
                <th className="p-4">Handoff Status</th>
                <th className="p-4">Pickup Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200 text-forest-900">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-forest-800/60">
                    Loading pickup records...
                  </td>
                </tr>
              ) : pickups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-forest-800/60">
                    No pickups scheduled for your shelter yet.
                  </td>
                </tr>
              ) : (
                pickups.map((p) => (
                  <tr key={p.id} className="hover:bg-cream-100/50 transition-colors">
                    <td className="p-4 font-mono text-forest-800">
                      {p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="p-4">
                      <p className="font-semibold text-forest-950">{p.donorName}</p>
                      <p className="text-forest-800/70">{p.listingTitle}</p>
                    </td>
                    <td className="p-4">
                      {p.estimatedDistanceKm ?? 0} km ({p.estimatedDurationMin ?? 15} mins)
                    </td>
                    <td className="p-4">
                      {p.deliveryVerifiedAt ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Delivered</span>
                        </span>
                      ) : p.pickupVerifiedAt ? (
                        <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                          <Thermometer className="w-3.5 h-3.5 text-amber-600" />
                          <span>Picked Up &bull; In Transit</span>
                        </span>
                      ) : (
                        <span className="text-forest-800/70">Awaiting Donor Handoff</span>
                      )}
                    </td>
                    <td className="p-4">
                      <Badge variant={p.pickupStatus === 'COMPLETED' ? 'forest' : 'urgent'}>
                        {p.pickupStatus}
                      </Badge>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <Link href={`/track/${p.id}`}>
                          <Button size="sm" variant="outline" className="text-xs gap-1">
                            <Navigation className="w-3 h-3" />
                            <span>Track</span>
                          </Button>
                        </Link>
                        {p.pickupVerifiedAt && !p.deliveryVerifiedAt && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs"
                            onClick={() => setVerifyingId(p.id)}
                          >
                            Verify Delivery OTP
                          </Button>
                        )}
                        {p.pickupStatus === 'COMPLETED' &&
                          (myReviewsByReservation[p.reservationId] ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setRatingTarget(p)}
                              className="text-xs gap-1 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            >
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              <span>
                                Rated {myReviewsByReservation[p.reservationId].rating}/5 (Edit)
                              </span>
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs gap-1 border-forest-700/30 text-forest-900 hover:bg-forest-50"
                              onClick={() => setRatingTarget(p)}
                            >
                              <Star className="w-3 h-3 text-amber-500" />
                              <span>Rate &amp; Review</span>
                            </Button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))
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
          ratingTarget
            ? `${ratingTarget.donorName || 'Donor'}${ratingTarget.volunteerName ? ` & ${ratingTarget.volunteerName}` : ''}`
            : undefined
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
