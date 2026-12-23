'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ListFilter,
  ShieldCheck,
  Search,
  CheckCircle2,
  Ban,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { UserRole } from '@foodloop/shared-types';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { adminApi } from '@/lib/api-services';

export default function AdminUsersPage() {
  const { user: currentUser, notify } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const navItems = [
    { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'User Directory', href: '/admin/users', icon: Users },
    { label: 'Food Listings Audit', href: '/admin/listings', icon: ListFilter },
    { label: 'Safety & Verifications', href: '/admin/verifications', icon: ShieldCheck },
  ];

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getUsers({
        role: roleFilter === 'ALL' ? undefined : roleFilter,
        limit: 100,
      });
      setUsers(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load platform users.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleSuspend = async (target: any) => {
    setBusyId(target.id);
    try {
      const nextActive = !target.isActive;
      await adminApi.suspendUser(target.id, {
        isActive: nextActive,
        reason: nextActive ? 'Reactivated by admin console' : 'Suspended by admin compliance audit',
      });
      notify({
        type: nextActive ? 'success' : 'info',
        title: nextActive ? 'User reactivated' : 'User suspended',
        description: `${target.email} is now ${nextActive ? 'active' : 'suspended'}.`,
      });
      await loadUsers();
    } catch (err: any) {
      notify({ type: 'error', title: 'Action failed', description: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchTerm.toLowerCase();
    return (
      !q ||
      String(u.name || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <DashboardShell
      role="admin"
      title="Platform Stakeholder Directory"
      description="Manage registered donors, shelters, and volunteers, and enforce account suspension controls."
      navItems={navItems}
      actions={
        <Button variant="outline" size="sm" onClick={loadUsers} className="gap-1.5">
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

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-cream-50 border border-cream-300">
        <div className="relative w-full sm:w-72">
          <Input
            placeholder="Search by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-cream-100"
          />
          <Search className="w-4 h-4 text-forest-700/60 absolute left-3 top-3 pointer-events-none" />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {(['ALL', 'DONOR', 'NGO', 'VOLUNTEER', 'ADMIN'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                roleFilter === r
                  ? 'bg-forest-900 text-cream-50'
                  : 'bg-cream-100 hover:bg-cream-200 text-forest-900 border border-cream-300'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* User Table */}
      <div className="rounded-2xl border border-cream-300 bg-cream-50 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-200/70 border-b border-cream-300 text-forest-800 font-semibold uppercase tracking-wider">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Account Status</th>
                <th className="p-4">Registered</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200 text-forest-900">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-forest-800/60">
                    Loading platform directory...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-forest-800/60">
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-cream-100/50 transition-colors">
                    <td className="p-4 font-semibold text-forest-950">{u.name}</td>
                    <td className="p-4 font-mono">{u.email}</td>
                    <td className="p-4">
                      <Badge variant="forest">{u.role}</Badge>
                    </td>
                    <td className="p-4">
                      {u.isActive ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-terracotta-700 font-medium">
                          <Ban className="w-3.5 h-3.5" />
                          <span>Suspended</span>
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-mono text-forest-800/70">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      {u.id !== currentUser?.id ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === u.id}
                          onClick={() => handleToggleSuspend(u)}
                          className="text-xs"
                        >
                          {busyId === u.id
                            ? 'Updating...'
                            : u.isActive
                              ? 'Suspend'
                              : 'Reactivate'}
                        </Button>
                      ) : (
                        <span className="text-forest-800/50 italic">Current session</span>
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
