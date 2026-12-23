'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { X, CheckCircle2, AlertCircle, BookmarkCheck, ShieldCheck, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { useAuth } from '@/contexts/AuthContext';
import { ApiFoodListing, ApiPickup, ApiReservation, reservationsApi } from '@/lib/api-services';

interface ReservationModalProps {
  listing: ApiFoodListing | null;
  open: boolean;
  onClose: () => void;
  onReserved?: (reservation: ApiReservation, listing: ApiFoodListing) => void;
}

export function ReservationModal({
  listing,
  open,
  onClose,
  onReserved,
}: ReservationModalProps) {
  const { notify } = useAuth();
  const [requestedPortions, setRequestedPortions] = useState<string>('1');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedReservation, setConfirmedReservation] = useState<
    (ApiReservation & { pickup?: ApiPickup }) | null
  >(null);

  useEffect(() => {
    if (listing) {
      const defaultQty = Math.min(listing.remainingQuantity, Math.max(1, Math.min(25, listing.remainingQuantity)));
      setRequestedPortions(String(defaultQty));
      setNotes('');
      setError(null);
      setConfirmedReservation(null);
    }
  }, [listing, open]);

  if (!open || !listing) return null;

  const parsedQty = parseFloat(requestedPortions);
  const isInvalidQty =
    !Number.isFinite(parsedQty) || parsedQty < 0.5 || parsedQty > listing.remainingQuantity;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isInvalidQty) {
      setError(
        `Please enter a quantity between 0.5 and ${listing.remainingQuantity} ${listing.quantityUnit.toLowerCase()}.`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await reservationsApi.create({
        listingId: listing.id,
        requestedPortions: parsedQty,
        notes: notes.trim() || undefined,
      });

      setConfirmedReservation(res.data);
      notify({
        type: 'success',
        title: 'Reservation confirmed',
        description: `Reserved ${parsedQty} ${listing.quantityUnit.toLowerCase()} from ${listing.donorName}.`,
      });
      if (onReserved) {
        onReserved(res.data, listing);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to confirm reservation. Another NGO may have claimed it.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-3xl border border-cream-300 bg-cream-50 p-6 sm:p-8 shadow-2xl space-y-5 animate-in zoom-in-95"
      >
        <div className="flex items-start justify-between gap-4 border-b border-cream-200 pb-4">
          <div>
            <Badge variant="forest" className="mb-1.5">
              {listing.category.replace('_', ' ')}
            </Badge>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-forest-950 leading-snug">
              {confirmedReservation ? 'Reservation Confirmed' : 'Reserve Surplus Food Batch'}
            </h3>
            <p className="text-xs text-forest-800/70 mt-0.5">{listing.donorName}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close reservation modal"
            className="p-1.5 rounded-lg text-forest-800 hover:bg-cream-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedReservation ? (
          <div className="space-y-5">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1 text-emerald-950">
                <p className="font-bold">Atomic Row-Locked Reservation Complete</p>
                <p>
                  Claimed <strong>{confirmedReservation.reservedQuantity}</strong>{' '}
                  {listing.quantityUnit.toLowerCase()} of <strong>{listing.title}</strong>.
                </p>
                <p className="font-mono text-[11px] text-emerald-800">
                  Reservation ID: {confirmedReservation.id} &bull; Status: {confirmedReservation.status}
                </p>
                {confirmedReservation.pickup && (
                  <p className="text-[11px] text-emerald-900 font-semibold pt-1">
                    {confirmedReservation.pickup.volunteerId
                      ? 'Nearby volunteer courier automatically assigned!'
                      : 'Pickup dispatch scheduled awaiting volunteer claim.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              {confirmedReservation.pickup ? (
                <Link href={`/track/${confirmedReservation.pickup.id}`} className="flex-1">
                  <Button className="w-full justify-center gap-2">
                    <Navigation className="w-4 h-4" />
                    <span>Track Live Dispatch</span>
                  </Button>
                </Link>
              ) : (
                <Link href="/ngo/reservations" className="flex-1">
                  <Button className="w-full justify-center gap-2">
                    <BookmarkCheck className="w-4 h-4" />
                    <span>Open Active Reservations</span>
                  </Button>
                </Link>
              )}
              <Button variant="outline" onClick={onClose}>
                Continue Discovering
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-cream-100 border border-cream-200 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-forest-950 truncate pr-2">{listing.title}</span>
                <CountdownTimer expiryAt={listing.expiryAt} compact />
              </div>
              <div className="flex items-center justify-between text-forest-800/80 pt-1 border-t border-cream-200">
                <span>Available / Remaining:</span>
                <span className="font-bold text-forest-950">
                  {listing.remainingQuantity} / {listing.quantity} {listing.quantityUnit.toLowerCase()}
                </span>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-forest-900">
                  Quantity to Reserve ({listing.quantityUnit.toLowerCase()})
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setRequestedPortions(
                        String(Math.max(0.5, Math.round((listing.remainingQuantity / 2) * 10) / 10)),
                      )
                    }
                    className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cream-200 text-forest-900 hover:bg-cream-300"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestedPortions(String(listing.remainingQuantity))}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cream-200 text-forest-900 hover:bg-cream-300"
                  >
                    Full ({listing.remainingQuantity})
                  </button>
                </div>
              </div>
              <Input
                type="number"
                step="0.5"
                min="0.5"
                max={listing.remainingQuantity}
                required
                value={requestedPortions}
                onChange={(e) => setRequestedPortions(e.target.value)}
              />
              {isInvalidQty && (
                <p className="text-[11px] text-red-700 mt-1">
                  Enter a value between 0.5 and {listing.remainingQuantity}.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Shelter Pickup &amp; Handling Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Bringing insulated food crates; dispatch requested by 19:30."
                className="w-full rounded-lg border border-cream-400 bg-cream-50 p-2.5 text-xs text-forest-950 focus:outline-none focus:ring-2 focus:ring-forest-700"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-cream-200 gap-3">
              <span className="text-[11px] text-forest-800/70 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Row-locked transaction</span>
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || isInvalidQty}>
                  {submitting ? 'Reserving...' : 'Confirm Reservation'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
