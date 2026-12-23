'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Leaf,
  Menu,
  X,
  ArrowRight,
  ShieldCheck,
  Building2,
  HeartHandshake,
  Bike,
  Shield,
  ChevronDown,
  LogOut,
  LayoutDashboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { PUBLIC_NAV_LINKS, ROLE_NAVIGATION } from '@/lib/navigation';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { UserAccountMenu } from '@/components/layout/UserAccountMenu';

export function Navbar() {
  const pathname = usePathname();
  const { user, loading: authLoading, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
    setRoleMenuOpen(false);
  }, [pathname]);

  const rolePortals = [
    {
      title: 'Donor Portal',
      description: 'Hotels, caterers & mess halls redistributing surplus',
      href: '/donor/dashboard',
      icon: Building2,
      color: 'text-emerald-700',
    },
    {
      title: 'NGO Network',
      description: 'Verified shelters & food banks claiming listings',
      href: '/ngo/dashboard',
      icon: HeartHandshake,
      color: 'text-amber-700',
    },
    {
      title: 'Volunteer Corps',
      description: 'Hyperlocal rescue dispatch & zero-emission delivery',
      href: '/volunteer/dashboard',
      icon: Bike,
      color: 'text-forest-700',
    },
    {
      title: 'System Admin',
      description: 'Platform verification, safety audits & monitoring',
      href: '/admin/dashboard',
      icon: Shield,
      color: 'text-stone-700',
    },
  ];

  const activeRoleNav = isAuthenticated && user ? ROLE_NAVIGATION[user.role] : null;

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-cream-300/80 bg-cream-100/90 backdrop-blur-md transition-all">
      {/* Top micro-announcement banner */}
      <div className="bg-forest-900 text-cream-200 px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-medium text-center flex items-center justify-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
        <span className="truncate">
          Over 148,000+ meals redirected from landfills to certified community kitchens.
        </span>
        <Link
          href="/impact"
          className="underline decoration-cream-400/50 hover:text-white transition-colors ml-1 hidden sm:inline shrink-0"
        >
          View Live Audit &rarr;
        </Link>
      </div>

      <div className="container px-4 sm:px-6 flex h-16 sm:h-18 items-center justify-between gap-2">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group min-w-0 shrink-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-forest-800 text-cream-100 flex items-center justify-center shadow-sm group-hover:bg-forest-700 transition-colors shrink-0">
            <Leaf className="w-5 h-5 text-emerald-300 group-hover:rotate-12 transition-transform duration-300" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-forest-950 flex items-center gap-1 leading-none">
              FOOD<span className="text-forest-600 font-light italic">LOOP</span>
            </span>
            <span className="text-[10px] tracking-widest uppercase font-semibold text-forest-800/60 mt-0.5 hidden sm:block">
              Zero-Waste Redistribution
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1">
          {PUBLIC_NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                'px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap',
                isActive(link.href)
                  ? 'text-forest-950 bg-cream-200/90 font-semibold'
                  : 'text-forest-900/75 hover:text-forest-950 hover:bg-cream-200/50',
              )}
            >
              {link.label}
            </Link>
          ))}

          {/* Role Portals Dropdown for guests & ADMIN; role shortcut for signed-in DONOR/NGO/VOLUNTEER */}
          {(!isAuthenticated || user?.role === 'ADMIN') ? (
            <div className="relative ml-2">
              <button
                type="button"
                onClick={() => setRoleMenuOpen(!roleMenuOpen)}
                onBlur={() => setTimeout(() => setRoleMenuOpen(false), 200)}
                className={cn(
                  'flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors border whitespace-nowrap',
                  roleMenuOpen
                    ? 'bg-cream-200 text-forest-950 border-cream-400'
                    : 'text-forest-900 border-cream-300 bg-cream-50/60 hover:bg-cream-200/60',
                )}
              >
                <ShieldCheck className="w-4 h-4 text-forest-700" />
                <span>Role Portals</span>
                <ChevronDown
                  className={cn('w-3.5 h-3.5 text-forest-700 transition-transform', {
                    'rotate-180': roleMenuOpen,
                  })}
                />
              </button>

              {roleMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-cream-300 bg-cream-50 p-2 shadow-xl animate-in fade-in zoom-in-95 z-50">
                  <div className="p-2 border-b border-cream-200 mb-1">
                    <p className="text-xs font-semibold text-forest-900/60 uppercase tracking-wider">
                      Interactive Role Dashboards
                    </p>
                  </div>
                  <div className="space-y-1">
                    {rolePortals.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-cream-200/80 transition-colors group"
                        onClick={() => setRoleMenuOpen(false)}
                      >
                        <div className="w-8 h-8 rounded-lg bg-cream-200 flex items-center justify-center shrink-0 group-hover:bg-cream-300 transition-colors">
                          <item.icon className={cn('w-4 h-4', item.color)} />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-forest-950 group-hover:text-forest-800">
                            {item.title}
                          </p>
                          <p className="text-xs text-forest-800/70 line-clamp-1 leading-normal">
                            {item.description}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeRoleNav ? (
            <Link
              href={activeRoleNav.dashboardHref}
              className={cn(
                'ml-2 flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-cream-300 bg-cream-50/80 text-forest-900 hover:bg-cream-200/80 transition-colors whitespace-nowrap',
              )}
            >
              <LayoutDashboard className="w-4 h-4 text-forest-700" />
              <span>{activeRoleNav.title}</span>
            </Link>
          ) : null}
        </nav>

        {/* Responsive Right Controls (All Screen Sizes) */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {isAuthenticated && user ? (
            <>
              <NotificationBell />
              <UserAccountMenu />
              <Link href={`/${user.role.toLowerCase()}/dashboard`} className="hidden xl:block">
                <Button size="sm" variant="default" className="gap-1.5 shadow-sm">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>{activeRoleNav?.portalLabel || `${user.role} Console`}</span>
                </Button>
              </Link>
            </>
          ) : !authLoading ? (
            <>
              <Link href="/login">
                <Button
                  size="sm"
                  variant="outline"
                  className="sm:border-transparent sm:bg-transparent sm:hover:bg-cream-200/60 text-forest-900 min-h-[40px]"
                >
                  Sign In
                </Button>
              </Link>
              <Link href="/register" className="hidden sm:block">
                <Button variant="default" className="gap-2 shadow-sm min-h-[40px]">
                  <span>Join FoodLoop</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-forest-950 hover:bg-cream-200 transition-colors lg:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Menu (< 1024px) */}
      {mobileMenuOpen && (
        <div
          data-testid="mobile-nav-drawer"
          className="lg:hidden border-b border-cream-300 bg-cream-100 px-4 sm:px-6 py-5 space-y-4 max-h-[calc(100vh-5rem)] overflow-y-auto animate-in slide-in-from-top-4 shadow-xl"
        >
          {isAuthenticated && user && (
            <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-300 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-forest-950 truncate">{user.fullName}</p>
                <p className="text-xs text-forest-800/70 truncate">{user.email}</p>
              </div>
              <Badge variant="forest" className="shrink-0">
                {user.role}
              </Badge>
            </div>
          )}

          <div className="flex flex-col space-y-1">
            {PUBLIC_NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'px-4 py-3 rounded-xl text-sm font-medium transition-colors min-h-[44px] flex items-center',
                  isActive(link.href)
                    ? 'bg-cream-200 text-forest-950 font-bold'
                    : 'text-forest-900 hover:bg-cream-200/50',
                )}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {activeRoleNav && (
            <div className="pt-3 border-t border-cream-200 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-forest-800/60 px-1">
                {activeRoleNav.title} Navigation
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeRoleNav.links.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'px-3.5 py-3 rounded-xl border text-xs font-semibold transition-colors min-h-[44px] flex items-center',
                      isActive(item.href)
                        ? 'bg-forest-900 text-cream-50 border-forest-900'
                        : 'bg-cream-50 border-cream-300 text-forest-950 hover:bg-cream-200',
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {(!isAuthenticated || user?.role === 'ADMIN') && (
            <div className="pt-3 border-t border-cream-200">
              <p className="text-[11px] font-bold uppercase tracking-wider text-forest-800/60 mb-2 px-1">
                Role Dashboards
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {rolePortals.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-cream-50 border border-cream-300 text-xs font-semibold text-forest-950 hover:bg-cream-200 min-h-[44px]"
                  >
                    <item.icon className="w-4 h-4 text-forest-700 shrink-0" />
                    <span>{item.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-cream-200 flex flex-col gap-2">
            {isAuthenticated && user ? (
              <Button
                variant="outline"
                className="w-full justify-center gap-2 min-h-[44px] text-terracotta-700 border-cream-300 bg-cream-50"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void logout(true);
                }}
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </Button>
            ) : (
              <>
                <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full justify-center min-h-[44px]">Get Started</Button>
                </Link>
                <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full justify-center min-h-[44px]">
                    Sign In
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
