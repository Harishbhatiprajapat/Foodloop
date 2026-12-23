'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, LayoutDashboard, LogOut, User, UserCog } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_NAVIGATION } from '@/lib/navigation';
import { cn } from '@/lib/utils';

export function UserAccountMenu({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (!user) return null;

  const roleNav = ROLE_NAVIGATION[user.role];
  const initials = (user.fullName || user.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="user-menu-button"
        aria-label="Open user profile menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex items-center gap-2 rounded-full border border-cream-300 bg-cream-50 hover:bg-cream-200/80 transition-colors min-h-[40px] pl-1.5 pr-2.5 py-1 text-left',
          open && 'ring-2 ring-forest-700/20 bg-cream-200/60',
        )}
      >
        <span className="w-7 h-7 rounded-full bg-forest-900 text-cream-50 text-[11px] font-bold flex items-center justify-center overflow-hidden shrink-0">
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatarUrl}
              alt={user.fullName}
              className="w-full h-full object-cover"
            />
          ) : (
            initials || <User className="w-3.5 h-3.5" />
          )}
        </span>
        {!compact && (
          <span className="hidden md:flex flex-col leading-tight max-w-[120px]">
            <span className="text-xs font-semibold text-forest-950 truncate">
              {user.fullName}
            </span>
            <span className="text-[10px] font-medium text-forest-700 uppercase">
              {user.role}
            </span>
          </span>
        )}
        <ChevronDown
          className={cn('w-3.5 h-3.5 text-forest-700 transition-transform shrink-0', {
            'rotate-180': open,
          })}
        />
      </button>

      {open && (
        <div
          data-testid="user-menu-dropdown"
          className="fixed left-3 right-3 top-20 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 rounded-2xl border border-cream-300 bg-cream-50 p-3 shadow-xl z-50 space-y-2.5"
        >
          <div className="p-2.5 rounded-xl bg-cream-100 border border-cream-200 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-forest-950 truncate">{user.fullName}</p>
              <Badge variant="forest" className="text-[10px] shrink-0">
                {user.role}
              </Badge>
            </div>
            <p className="text-[11px] text-forest-800/70 truncate">{user.email}</p>
          </div>

          <div className="space-y-1">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-forest-800/60">
              {roleNav.title}
            </p>
            {roleNav.links.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors min-h-[38px]',
                    active
                      ? 'bg-forest-900 text-cream-50 font-semibold'
                      : 'text-forest-900 hover:bg-cream-200/80',
                  )}
                >
                  <span>{item.label}</span>
                  {item.href === roleNav.dashboardHref ? (
                    <LayoutDashboard className="w-3.5 h-3.5 opacity-75" />
                  ) : item.href === roleNav.profileHref ? (
                    <UserCog className="w-3.5 h-3.5 opacity-75" />
                  ) : null}
                </Link>
              );
            })}
          </div>

          <div className="pt-2 border-t border-cream-200">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void logout(true);
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-terracotta-700 hover:bg-terracotta-50 border border-cream-300 transition-colors min-h-[40px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
