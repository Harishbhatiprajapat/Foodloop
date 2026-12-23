'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  PlusCircle,
  PackageOpen,
  History,
  Thermometer,
  Trash2,
  AlertCircle,
  RefreshCw,
  Pencil,
  Lock,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CountdownTimer } from '@/components/food/CountdownTimer';
import { EditFoodListingModal } from '@/components/food/EditFoodListingModal';
import { useAuth } from '@/contexts/AuthContext';
import { ApiFoodListing, foodListingsApi } from '@/lib/api-services';

export default function DonorListingsPage() {
  const { user, notify } = useAuth();
  const [listings, setListings] = useState<ApiFoodListing[]>([]);
  const [editingListing, setEditingListing] = useState<ApiFoodListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/donor/dashboard', icon: LayoutDashboard },
    { label: 'Create Listing', href: '/donor/create-listing', icon: PlusCircle },
    { label: 'Active Listings', href: '/donor/listings', icon: PackageOpen },
    { label: 'Rescue History', href: '/donor/history', icon: History },
  ];

  const loadListings = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await foodListingsApi.getAll({ limit: 50 });
      const donorId = user.profiles?.donor?.id;
      const items = donorId
        ? (res.data || []).filter((l) => l.donorId === donorId)
        : res.data || [];
      setListings(items);
    } catch (err: any) {
      setError(err.message || 'Unable to load food listings.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await foodListingsApi.remove(id);
      notify({
        type: 'success',
        title: 'Listing removed',
        description: 'The surplus batch was removed or cancelled.',
      });
      await loadListings();
    } catch (err: any) {
      notify({
        type: 'error',
        title: 'Cannot remove listing',
        description: err.message,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardShell
      role="donor"
      title="Active Kitchen Batches"
      description="Manage ongoing food donations, inspect real-time NGO claims, and monitor remaining portions."
      navItems={navItems}
      actions={
        <Link href="/donor/create-listing">
          <Button className="gap-2">
            <PlusCircle className="w-4 h-4" />
            <span>New Batch</span>
          </Button>
        </Link>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button size="sm" variant="outline" onClick={loadListings} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <Card key={i} className="p-6 h-52 animate-pulse bg-cream-200/50" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <Card className="p-10 text-center space-y-3 bg-cream-50">
          <PackageOpen className="w-10 h-10 text-forest-700/50 mx-auto" />
          <h3 className="font-serif text-xl font-bold text-forest-950">No Food Listings Found</h3>
          <p className="text-xs text-forest-800/70">
            Create your first surplus listing to make it available for nearby shelters.
          </p>
          <Link href="/donor/create-listing">
            <Button size="sm">Publish Surplus Batch</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {listings.map((listing) => (
            <Card key={listing.id} className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Badge variant={listing.status === 'AVAILABLE' ? 'forest' : 'urgent'}>
                    {listing.status}
                  </Badge>
                  <h3 className="font-serif text-xl font-bold text-forest-950 mt-2">
                    {listing.title}
                  </h3>
                </div>
                <span className="text-xs font-mono font-bold text-forest-700 bg-cream-200 px-2.5 py-1 rounded shrink-0">
                  {listing.remainingQuantity} / {listing.quantity} {listing.quantityUnit}
                </span>
              </div>

              <p className="text-xs text-forest-800/80 leading-relaxed">{listing.description}</p>

              <div className="grid grid-cols-2 gap-2 p-3 bg-cream-100 rounded-xl text-xs">
                <div>
                  <span className="text-forest-800/60 block text-[11px]">Storage &amp; Temp</span>
                  <span className="font-semibold text-forest-950 flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {listing.initialTemperatureCelsius !== null &&
                      listing.initialTemperatureCelsius !== undefined
                        ? `${listing.initialTemperatureCelsius}°C`
                        : listing.storageRequirement.replace('_', ' ')}
                    </span>
                  </span>
                </div>
                <div className="flex flex-col items-start">
                  <span className="text-forest-800/60 block text-[11px] mb-1">Expiry Countdown</span>
                  <CountdownTimer expiryAt={listing.expiryAt} compact />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between border-t border-cream-200 gap-2">
                <div className="flex items-center gap-2">
                  <Link href={`/ngo/discover/${listing.id}`}>
                    <Button size="sm" variant="outline" className="text-xs border-cream-400">
                      Inspect Public View
                    </Button>
                  </Link>
                  {['AVAILABLE', 'RESERVED'].includes(listing.status) &&
                  new Date(listing.expiryAt).getTime() > Date.now() ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingListing(listing)}
                      className="text-xs gap-1 border-forest-700/30 text-forest-900 hover:bg-forest-50"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </Button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-forest-800/55 px-2">
                      <Lock className="w-3 h-3" />
                      <span>
                        {listing.status === 'EXPIRED' || new Date(listing.expiryAt).getTime() <= Date.now()
                          ? 'Expired'
                          : listing.status === 'PICKUP_ASSIGNED' || listing.status === 'PICKED_UP'
                            ? 'Pickup Active'
                            : 'Locked'}
                      </span>
                    </span>
                  )}
                </div>

                {['AVAILABLE', 'EXPIRED'].includes(listing.status) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === listing.id}
                    onClick={() => handleDelete(listing.id)}
                    className="text-xs text-terracotta-700 hover:bg-terracotta-50 gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{busyId === listing.id ? 'Removing...' : 'Remove'}</span>
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <EditFoodListingModal
        listing={editingListing}
        open={Boolean(editingListing)}
        onClose={() => setEditingListing(null)}
        onSaved={(updated) => {
          setListings((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        }}
      />
    </DashboardShell>
  );
}
