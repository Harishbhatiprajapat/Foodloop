'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Users,
  ListFilter,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { AdminImpactDashboard, PlatformImpactMetrics } from '@foodloop/shared-types';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MealsOverTimeChart, UserGrowthChart } from '@/components/charts/ImpactCharts';
import { adminApi, impactApi } from '@/lib/api-services';

export default function AdminDashboardPage() {
  const [telemetry, setTelemetry] = useState<any>(null);
  const [metrics, setMetrics] = useState<PlatformImpactMetrics | null>(null);
  const [adminImpact, setAdminImpact] = useState<AdminImpactDashboard | null>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'User Directory', href: '/admin/users', icon: Users },
    { label: 'Food Listings Audit', href: '/admin/listings', icon: ListFilter },
    { label: 'Safety & Verifications', href: '/admin/verifications', icon: ShieldCheck },
  ];

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [telRes, metricsRes, adminImpactRes, queueRes, auditRes] = await Promise.all([
        adminApi.getTelemetry(),
        impactApi.getMetrics(),
        impactApi.getAdminDashboard().catch(() => ({ data: null })),
        adminApi.getVerifications(),
        adminApi.getAuditLogs({ limit: 8 }),
      ]);
      setTelemetry(telRes.data);
      setMetrics(metricsRes.data);
      setAdminImpact(adminImpactRes.data);
      setQueue(queueRes.data || []);
      setAuditLogs(auditRes.data || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load platform telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <DashboardShell
      role="admin"
      title="Platform Operations & Trust Command"
      description="System-wide health monitoring, participant verification audits, safety adherence, and compliance."
      navItems={navItems}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>
          <Link href="/admin/verifications">
            <Button variant="default" size="sm" className="gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>{queue.length} Pending Verifications</span>
            </Button>
          </Link>
        </div>
      }
    >
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Total Rescued Meals &amp; Mass
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : (metrics?.totalMealsSaved ?? 0).toLocaleString()}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" />
            <span>
              {metrics?.redistributedWeightKg ?? 0} kg rescued • {metrics?.totalSuccessfulPickups ?? 0} pickups
            </span>
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Platform Users &amp; Listings
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : (adminImpact?.platformStats?.totalUsers ?? telemetry?.totalUsers ?? 0)}
          </p>
          <p className="text-[11px] text-forest-800/70 mt-1">
            {adminImpact?.platformStats?.totalListings ?? 0} listings • {telemetry?.verifiedDonors ?? 0} donors
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Verified NGOs &amp; Claims
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : telemetry?.verifiedNgos ?? 0}
          </p>
          <p className="text-[11px] text-forest-800/70 mt-1">
            {adminImpact?.platformStats?.totalReservations ?? 0} total reservations logged
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-semibold text-forest-800/60 uppercase tracking-wider">
            Available Volunteers
          </p>
          <p className="font-serif text-3xl font-bold text-forest-950 mt-1">
            {loading ? '...' : telemetry?.availableVolunteers ?? 0}
          </p>
          <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>{telemetry?.activeTransitCorridors ?? 0} active transits • {metrics?.co2OffsetMetricTons ?? 0} MT CO2e</span>
          </p>
        </Card>
      </div>

      {/* Admin Platform Charts: User Growth & Food Rescue Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 bg-cream-50 border-cream-300 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-forest-950">
              Platform User Growth by Role
            </h2>
            <p className="text-xs text-forest-800/70">
              PostgreSQL account registrations across Donors, NGOs, and Volunteers
            </p>
          </div>
          <UserGrowthChart data={adminImpact?.userGrowth || []} />
        </Card>

        <Card className="p-6 bg-cream-50 border-cream-300 space-y-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-forest-950">
              Platform Food Rescue Trends
            </h2>
            <p className="text-xs text-forest-800/70">
              Verified meals saved and surplus mass diverted over time
            </p>
          </div>
          <MealsOverTimeChart data={adminImpact?.foodRescueTrends || []} />
        </Card>
      </div>

      {/* Critical System Feeds */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-cream-200">
            <h3 className="font-serif text-lg font-bold text-forest-950">
              Pending Participant Verifications
            </h3>
            <Link
              href="/admin/verifications"
              className="text-xs font-semibold text-forest-800 hover:underline"
            >
              Review Queue &rarr;
            </Link>
          </div>

          {queue.length === 0 ? (
            <p className="text-xs text-forest-800/70 py-6 text-center">
              All organization verification requests have been reviewed.
            </p>
          ) : (
            <div className="space-y-3">
              {queue.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-cream-100 border border-cream-200 text-xs flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-forest-950">{item.orgName}</p>
                    <p className="text-forest-800/60">
                      {item.type.replace('_', ' ')} • {item.license || 'Pending License'}
                    </p>
                  </div>
                  <Badge variant="urgent">{item.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 bg-cream-50 border-cream-300 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-cream-200">
            <h3 className="font-serif text-lg font-bold text-forest-950">
              Hygiene &amp; Immutable Audit Telemetry
            </h3>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
              {telemetry?.status || 'HEALTHY'}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-forest-900 text-cream-50 text-xs space-y-2">
            <div className="flex justify-between font-mono">
              <span className="text-cream-200/80">Dispatches in transit:</span>
              <span className="text-emerald-300 font-bold">
                {telemetry?.activeTransitCorridors ?? 0} Active
              </span>
            </div>
            <div className="flex justify-between font-mono">
              <span className="text-cream-200/80">Avg recorded transit temp:</span>
              <span className="text-emerald-300 font-bold">
                {telemetry?.avgColdChainTemperatureCelsius !== null &&
                telemetry?.avgColdChainTemperatureCelsius !== undefined
                  ? `${telemetry.avgColdChainTemperatureCelsius}°C`
                  : 'N/A'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-forest-800/60">
              Latest Audit Log Entries
            </p>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-forest-800/60">No audit entries yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="text-xs flex items-center justify-between p-2 rounded-lg bg-cream-100 border border-cream-200"
                >
                  <span className="font-mono font-semibold text-forest-950">{log.action}</span>
                  <span className="text-forest-800/70 truncate max-w-[180px]">
                    {log.userEmail || log.entityType}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </DashboardShell>
  );
}
