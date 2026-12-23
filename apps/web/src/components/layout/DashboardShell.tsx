'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Leaf,
  ArrowLeft,
  Menu,
  X,
  Building2,
  HeartHandshake,
  Bike,
  Shield,
  Layers,
  Sparkles,
  LogOut,
  Lock,
  Loader2,
  UserCog,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { healthApi } from '@/lib/api-services';
import { ProfileOnboardingCard } from '@/components/auth/ProfileOnboardingCard';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { UserAccountMenu } from '@/components/layout/UserAccountMenu';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface DashboardShellProps {
  role: 'donor' | 'ngo' | 'volunteer' | 'admin';
  title: string;
  description?: string;
  navItems: NavItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardShell({
  role,
  title,
  description,
  navItems,
  actions,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    loading: authLoading,
    isAuthenticated,
    logout,
  } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;
    healthApi
      .getHealth()
      .then((res) => {
        if (isMounted && res && res.data && (res.data.status === 'ok' || res.data.status === 'degraded')) {
          setApiConnected(true);
          setDbConnected(!!res.data.database?.healthy);
        }
      })
      .catch(() => {
        if (isMounted) {
          setApiConnected(false);
          setDbConnected(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      const next = encodeURIComponent(pathname || `/${role}/dashboard`);
      router.replace(`/login?next=${next}`);
    }
  }, [authLoading, isAuthenticated, pathname, role, router]);

  const requiredRole = role.toUpperCase();
  const hasRoleAccess =
    Boolean(user) && (user!.role === requiredRole || user!.role === 'ADMIN');

  const effectiveNavItems = React.useMemo(() => {
    if (role === 'admin' || navItems.some((item) => item.href === `/${role}/profile`)) {
      return navItems;
    }
    return [
      ...navItems,
      { label: 'Profile & Verification', href: `/${role}/profile`, icon: UserCog },
    ];
  }, [navItems, role]);

  const roleMeta = {
    donor: {
      name: 'Food Donor Portal',
      org: user?.fullName || 'Commercial Kitchen Station',
      badge:
        user?.profiles?.donor?.verificationStatus === 'VERIFIED'
          ? 'Verified Donor'
          : user?.profiles?.donor?.verificationStatus === 'PENDING'
            ? 'Pending Verification'
            : 'Donor Station',
      badgeVariant: 'forest' as const,
      icon: Building2,
    },
    ngo: {
      name: 'NGO & Shelter Network',
      org: user?.fullName || 'Shelter Partner Station',
      badge:
        user?.profiles?.ngo?.verificationStatus === 'VERIFIED'
          ? 'Verified Beneficiary NGO'
          : user?.profiles?.ngo?.verificationStatus === 'PENDING'
            ? 'Pending Verification'
            : 'NGO Station',
      badgeVariant: 'sage' as const,
      icon: HeartHandshake,
    },
    volunteer: {
      name: 'Volunteer Logistics Corps',
      org: user?.fullName || 'Active Courier Dispatch',
      badge: user?.profiles?.volunteer?.isAvailable ? 'On Duty Courier' : 'Courier Standby',
      badgeVariant: 'forest' as const,
      icon: Bike,
    },
    admin: {
      name: 'System Governance & Trust',
      org: user?.fullName || 'Operations Command',
      badge: 'Platform Administrator',
      badgeVariant: 'urgent' as const,
      icon: Shield,
    },
  }[role];

  if (authLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-cream-100 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-forest-900 text-cream-50 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-emerald-300 animate-spin" />
        </div>
        <div className="space-y-1">
          <p className="font-serif text-xl font-bold text-forest-950">
            {authLoading ? 'Verifying FOODLOOP Session...' : 'Authentication Required'}
          </p>
          <p className="text-xs text-forest-800/70">
            {authLoading
              ? 'Connecting to secure backend session gateway'
              : 'Redirecting to sign in page...'}
          </p>
        </div>
        {!authLoading && (
          <Link href="/login">
            <Button size="sm">Go to Sign In</Button>
          </Link>
        )}
      </div>
    );
  }

  if (!hasRoleAccess && user) {
    return (
      <div className="min-h-screen bg-cream-100 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-3xl border border-cream-300 bg-cream-50 p-8 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-forest-950">
            Role Access Restricted
          </h1>
          <p className="text-xs text-forest-800/80 leading-relaxed">
            You are signed in as <strong>{user.fullName}</strong> (role:{' '}
            <strong>{user.role}</strong>). The <strong>{requiredRole}</strong> portal is restricted
            to authorized {requiredRole} accounts.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
            <Link href={`/${user.role.toLowerCase()}/dashboard`}>
              <Button className="w-full sm:w-auto">Go to My {user.role} Dashboard</Button>
            </Link>
            <Button variant="outline" onClick={() => logout(true)}>
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream-100 flex flex-col antialiased">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-cream-300 bg-cream-50/90 backdrop-blur-md px-3 sm:px-4 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-forest-900 hover:bg-cream-200 lg:hidden shrink-0"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link href="/" className="flex items-center gap-2 group shrink-0">
            <div className="w-8 h-8 rounded-lg bg-forest-800 text-cream-100 flex items-center justify-center">
              <Leaf className="w-4 h-4 text-emerald-300" />
            </div>
            <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-forest-950">
              FOOD<span className="text-forest-600 italic font-light">LOOP</span>
            </span>
          </Link>

          <div className="hidden sm:flex items-center gap-2 border-l border-cream-300 pl-4 min-w-0">
            <Badge variant={roleMeta.badgeVariant} className="shrink-0">
              {roleMeta.badge}
            </Badge>
            <span className="text-xs text-forest-800/70 font-medium truncate">{roleMeta.org}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Admin-only Quick Portal Switcher */}
          {user?.role === 'ADMIN' && (
            <div className="hidden xl:flex items-center gap-1 bg-cream-200/80 p-1 rounded-xl border border-cream-300 text-xs font-medium">
              <span className="px-2 text-forest-800/60 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                <span>Switch:</span>
              </span>
              {(['donor', 'ngo', 'volunteer', 'admin'] as const).map((r) => (
                <Link
                  key={r}
                  href={`/${r}/dashboard`}
                  className={cn(
                    'px-2.5 py-1 rounded-lg capitalize transition-colors',
                    role === r
                      ? 'bg-cream-50 text-forest-950 font-bold shadow-xs'
                      : 'text-forest-800 hover:text-forest-950',
                  )}
                >
                  {r === 'ngo' ? 'NGO' : r}
                </Link>
              ))}
            </div>
          )}

          <Link href="/">
            <Button
              variant="ghost"
              size="sm"
              className="hidden md:flex items-center gap-1.5 text-xs text-forest-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </Button>
          </Link>

          {/* Notifications Popover */}
          <NotificationBell />

          {/* Responsive User Account Menu (Profile, Role Links & Sign Out) */}
          <UserAccountMenu compact />
        </div>
      </header>

      {/* Main Container: Sidebar + Content */}
      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="w-64 border-r border-cream-300 bg-cream-50/70 p-4 hidden lg:flex flex-col justify-between shrink-0">
          <div className="space-y-6">
            <div className="px-3 py-2 bg-cream-200/50 rounded-xl border border-cream-300/80">
              <p className="text-[11px] uppercase font-bold tracking-wider text-forest-800/60 mb-0.5">
                Signed In ({user?.role})
              </p>
              <p className="text-sm font-bold text-forest-950 flex items-center gap-1.5">
                <roleMeta.icon className="w-4 h-4 text-forest-700 shrink-0" />
                <span className="truncate">{user?.fullName || roleMeta.name}</span>
              </p>
              <p className="text-[11px] text-forest-800/65 truncate mt-0.5">{user?.email}</p>
            </div>

            <nav className="space-y-1">
              {effectiveNavItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                      active
                        ? 'bg-forest-900 text-cream-50 font-semibold shadow-xs'
                        : 'text-forest-900 hover:bg-cream-200/80',
                    )}
                  >
                    <item.icon
                      className={cn('w-4 h-4', active ? 'text-emerald-300' : 'text-forest-700')}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Live Backend Connectivity & Sign Out */}
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-forest-900/5 border border-forest-900/10 text-xs space-y-2">
              <div className="flex items-center justify-between text-forest-900 font-semibold">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Backend API v1</span>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full',
                    apiConnected
                      ? 'bg-emerald-100 text-emerald-800'
                      : apiConnected === false
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-cream-200 text-forest-800',
                  )}
                >
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      apiConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500',
                    )}
                  />
                  {apiConnected ? 'Connected' : apiConnected === false ? 'Offline' : 'Checking'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-forest-800/80 pt-1 border-t border-forest-900/10">
                <span>PostgreSQL & PostGIS:</span>
                <span className="font-semibold flex items-center gap-1">
                  <span
                    className={cn(
                      'w-1.5 h-1.5 rounded-full',
                      dbConnected ? 'bg-emerald-600' : 'bg-stone-400',
                    )}
                  />
                  <span className={dbConnected ? 'text-emerald-700 font-bold' : 'text-forest-700/60'}>
                    {dbConnected ? 'Active' : 'Offline'}
                  </span>
                </span>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => logout(true)}
              className="w-full justify-center gap-2 border-cream-300 text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </Button>
          </div>
        </aside>

        {/* Mobile Sidebar Sheet */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-forest-950/40 backdrop-blur-xs"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-cream-50 border-r border-cream-300 p-5 flex flex-col justify-between overflow-y-auto shadow-2xl animate-in slide-in-from-left">
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-cream-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <roleMeta.icon className="w-5 h-5 text-forest-800 shrink-0" />
                    <span className="font-bold text-forest-950 truncate">{roleMeta.name}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close sidebar"
                    onClick={() => setMobileSidebarOpen(false)}
                    className="p-2 rounded-md text-forest-800 hover:bg-cream-200 min-w-[36px] min-h-[36px] flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="px-3 py-2.5 bg-cream-200/60 rounded-xl border border-cream-300/80 space-y-0.5">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-forest-800/60">
                    Signed In ({user?.role})
                  </p>
                  <p className="text-xs font-bold text-forest-950 truncate">
                    {user?.fullName || roleMeta.name}
                  </p>
                  <p className="text-[11px] text-forest-800/65 truncate">{user?.email}</p>
                </div>

                <nav className="space-y-1">
                  {effectiveNavItems.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileSidebarOpen(false)}
                        className={cn(
                          'flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-colors min-h-[44px]',
                          active
                            ? 'bg-forest-900 text-cream-50 font-semibold'
                            : 'text-forest-900 hover:bg-cream-200',
                        )}
                      >
                        <item.icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>

                {user?.role === 'ADMIN' && (
                  <div className="pt-3 border-t border-cream-200 space-y-2">
                    <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-forest-800/60">
                      Admin Portal Switcher
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-xs font-medium">
                      {(['donor', 'ngo', 'volunteer', 'admin'] as const).map((r) => (
                        <Link
                          key={r}
                          href={`/${r}/dashboard`}
                          onClick={() => setMobileSidebarOpen(false)}
                          className={cn(
                            'px-2.5 py-2 rounded-lg border capitalize text-center',
                            role === r
                              ? 'bg-forest-900 text-cream-50 border-forest-900 font-semibold'
                              : 'bg-cream-100 border-cream-300 text-forest-900',
                          )}
                        >
                          {r === 'ngo' ? 'NGO' : r}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-4">
                <Link href="/" onClick={() => setMobileSidebarOpen(false)}>
                  <Button variant="outline" className="w-full justify-center min-h-[44px]">
                    Back to Public Site
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  className="w-full justify-center gap-2 text-terracotta-700 min-h-[44px]"
                  onClick={() => {
                    setMobileSidebarOpen(false);
                    logout(true);
                  }}
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cream-300">
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-forest-950">
                {title}
              </h1>
              {description && (
                <p className="text-sm text-forest-800/70 mt-1 leading-relaxed">{description}</p>
              )}
            </div>
            {actions && <div className="flex items-center gap-3">{actions}</div>}
          </div>

          {role !== 'admin' && pathname !== `/${role}/profile` && (
            <ProfileOnboardingCard role={role} />
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
