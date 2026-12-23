'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  LayoutDashboard,
  ListFilter,
  RefreshCw,
  Search,
  ShieldCheck,
  Thermometer,
  Users,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { adminApi } from '@/lib/api-services';

export default function AdminListingsPage() {
  const { notify } = useAuth();
  const [listings, setListings] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'User Directory', href: '/admin/users', icon: Users },
    { label: 'Food Listings Audit', href: '/admin/listings', icon: ListFilter },
    { label: 'Safety & Verifications', href: '/admin/verifications', icon: ShieldCheck },
  ];

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getListings({
        limit: 100,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      setListings(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load platform listings.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const handleStatusChange = async (id: string, nextStatus: string) => {
    setBusyId(id);
    try {
      await adminApi.updateListingStatus(id, {
        status: nextStatus,
        reason: `Admin status update to ${nextStatus} via Listings Audit`,
      });
      notify({
        type: 'info',
        title: `Listing status set to ${nextStatus}`,
        description: 'Recorded in immutable audit logs.',
      });
      await loadListings();
    } catch (err: any) {
      notify({ type: 'error', title: 'Update failed', description: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = listings.filter((item) => {
    const q = searchTerm.trim().toLowerCase();
    return (
      !q ||
      String(item.title || '').toLowerCase().includes(q) ||
      String(item.donorName || '').toLowerCase().includes(q)
    );
  });

  return (
    <DashboardShell
      role="admin"
      title="Surplus Food Stream Audit"
      description="Real-time oversight of all published food batches, remaining quantities, and compliance status overrides."
      navItems={navItems}
      actions={
        <Button variant="outline" size="sm" onClick={loadListings} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </Button>
      }
    >
      {/* Search & Status Filters */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-cream-50 border border-cream-300">
        <div className="relative w-full md:w-72">
          <Input
            placeholder="Search by food title or donor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-cream-100"
          />
          <Search className="w-4 h-4 text-forest-700/60 absolute left-3 top-3 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {(['ALL', 'AVAILABLE', 'RESERVED', 'PICKED_UP', 'DELIVERED', 'EXPIRED', 'CANCELLED'] as const).map(
            (st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                  statusFilter === st
                    ? 'bg-forest-900 text-cream-50'
                    : 'bg-cream-100 hover:bg-cream-200 text-forest-900 border border-cream-300'
                }`}
              >
                {st}
              </button>
            ),
          )}
        </div>
      </div>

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
                <th className="p-4">Commercial Donor</th>
                <th className="p-4">Food Item</th>
                <th className="p-4">Remaining / Total</th>
                <th className="p-4">Storage &amp; Temp</th>
                <th className="p-4">Expiry</th>
                <th className="p-4">Status</th>
                <th className="p-4">Admin Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200 text-forest-900">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-forest-800/60">
                    Loading platform listings...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-forest-800/60">
                    No food listings match the active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-cream-100/50 transition-colors">
                    <td className="p-4 font-semibold text-forest-950">{item.donorName}</td>
                    <td className="p-4 max-w-xs truncate">{item.title}</td>
                    <td className="p-4 font-bold text-forest-950">
                      {item.remainingQuantity} / {item.quantity} {item.quantityUnit}
                    </td>
                    <td className="p-4">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <Thermometer className="w-3.5 h-3.5" />
                        <span>
                          {item.initialTemperatureCelsius !== null &&
                          item.initialTemperatureCelsius !== undefined
                            ? `${item.initialTemperatureCelsius}°C`
                            : item.storageRequirement}
                        </span>
                      </span>
                    </td>
                    <td className="p-4 font-mono text-forest-800/80">
                      {new Date(item.expiryAt).toLocaleString()}
                    </td>
                    <td className="p-4">
                      <Badge variant={item.status === 'AVAILABLE' ? 'forest' : 'urgent'}>
                        {item.status}
                      </Badge>
                    </td>
                    <td className="p-4">
                      {item.status === 'AVAILABLE' || item.status === 'RESERVED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === item.id}
                          onClick={() => handleStatusChange(item.id, 'CANCELLED')}
                          className="text-xs text-terracotta-700 border-terracotta-200 hover:bg-terracotta-50"
                        >
                          {busyId === item.id ? 'Updating...' : 'Cancel Batch'}
                        </Button>
                      ) : item.status === 'CANCELLED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === item.id}
                          onClick={() => handleStatusChange(item.id, 'EXPIRED')}
                          className="text-xs"
                        >
                          Mark Expired
                        </Button>
                      ) : (
                        <span className="text-forest-800/50">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}
