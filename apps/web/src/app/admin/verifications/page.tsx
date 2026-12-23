'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  LayoutDashboard,
  ListFilter,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { adminApi, uploadsApi } from '@/lib/api-services';

type StatusFilter = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'ALL';

export default function AdminVerificationsPage() {
  const { notify } = useAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('PENDING');
  const [queue, setQueue] = useState<any[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'User Directory', href: '/admin/users', icon: Users },
    { label: 'Food Listings Audit', href: '/admin/listings', icon: ListFilter },
    { label: 'Safety & Verifications', href: '/admin/verifications', icon: ShieldCheck },
  ];

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getVerifications({ status: statusFilter });
      setQueue(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load verification queue.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleDecision = async (item: any, approved: boolean) => {
    const customNote = (notesById[item.id] || '').trim();
    const auditNotes =
      customNote ||
      (approved
        ? `Approved ${item.orgName} credentials via Admin Trust Console`
        : `Rejected ${item.orgName}: additional regulatory documentation required`);

    setBusyId(item.id);
    try {
      await adminApi.verifyOrganization(item.id, {
        approved,
        auditNotes,
      });
      notify({
        type: approved ? 'success' : 'info',
        title: approved ? 'Organization verified' : 'Organization rejected',
        description: `${item.orgName} updated & logged in immutable audit trail.`,
      });
      await loadQueue();
    } catch (err: any) {
      notify({ type: 'error', title: 'Verification update failed', description: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardShell
      role="admin"
      title="Trust & Verification Queue"
      description="Review legal hygiene permits, FSSAI licenses, NGO registrations, and audit notes before authorizing participants."
      navItems={navItems}
      actions={
        <Button variant="outline" size="sm" onClick={loadQueue} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Queue</span>
        </Button>
      }
    >
      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(['PENDING', 'VERIFIED', 'REJECTED', 'ALL'] as StatusFilter[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              statusFilter === tab
                ? 'bg-forest-900 text-cream-50'
                : 'bg-cream-50 border border-cream-300 text-forest-900 hover:bg-cream-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <Card key={i} className="p-6 h-60 animate-pulse bg-cream-200/50" />
          ))}
        </div>
      ) : queue.length === 0 ? (
        <Card className="p-10 text-center space-y-2 bg-cream-50">
          <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
          <h3 className="font-serif text-xl font-bold text-forest-950">
            No {statusFilter === 'ALL' ? '' : statusFilter} Applications
          </h3>
          <p className="text-xs text-forest-800/70">
            All donor and NGO applications matching this filter have been reviewed.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {queue.map((item) => (
            <Card key={item.id} className="p-6 bg-cream-50 border-cream-300 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="forest">{item.type.replace('_', ' ')}</Badge>
                  <Badge
                    variant={
                      item.status === 'VERIFIED'
                        ? 'sage'
                        : item.status === 'REJECTED'
                          ? 'urgent'
                          : 'outline'
                    }
                  >
                    {item.status}
                  </Badge>
                </div>
                <span className="text-xs text-forest-800/60 font-medium">
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>
              </div>

              <div>
                <h3 className="font-serif text-xl font-bold text-forest-950">{item.orgName}</h3>
                <p className="text-xs font-mono text-emerald-800 font-semibold mt-1">
                  {item.license || 'Registration details pending'}
                  {item.darpanId ? ` • Darpan: ${item.darpanId}` : ''}
                </p>
                <p className="text-xs text-forest-800/75 mt-1">{item.address}</p>
                {item.type === 'NGO_SHELTER' && (
                  <p className="text-[11px] text-forest-800/75 mt-1">
                    Capacity: {item.beneficiaryCount ?? 0} meals/day • Radius: {item.serviceRadiusKm ?? 10} km
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-cream-100 border border-cream-200 space-y-1.5 text-xs">
                <span className="text-forest-800/60 font-bold uppercase tracking-wider block text-[10px]">
                  Submitted Documentation:
                </span>
                {Array.isArray(item.documents) && item.documents.length > 0 ? (
                  item.documents.map((doc: string, idx: number) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-forest-900 font-medium">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                        <span className="truncate font-mono text-[11px]">{doc}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          uploadsApi.openDocument(doc).catch((err) =>
                            notify({
                              type: 'error',
                              title: 'Cannot open document',
                              description: err.message,
                            }),
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-forest-800 hover:underline shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View</span>
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-forest-800/65 italic">No external document URLs attached</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-forest-900">
                  Admin Review / Rejection Notes (logged in audit_logs)
                </label>
                <Input
                  value={notesById[item.id] ?? ''}
                  onChange={(e) =>
                    setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                  placeholder="Enter FSSAI check result or rejection reason..."
                  className="text-xs bg-cream-100"
                />
              </div>

              <div className="pt-1 flex items-center gap-3">
                <Button
                  disabled={busyId === item.id || item.status === 'VERIFIED'}
                  onClick={() => handleDecision(item, true)}
                  className="flex-1 justify-center gap-1.5 text-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{busyId === item.id ? 'Processing...' : 'Approve & Authorize'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === item.id || item.status === 'REJECTED'}
                  onClick={() => handleDecision(item, false)}
                  className="border-cream-400 text-xs text-terracotta-700 hover:bg-cream-200 gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
