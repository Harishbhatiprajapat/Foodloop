'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

export function NotificationBell() {
  const {
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    refreshNotifications,
  } = useAuth();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="notification-bell-button"
        aria-label="Notifications"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) {
            refreshNotifications();
          }
        }}
        className="w-10 h-10 rounded-full border border-cream-300 bg-cream-50 flex items-center justify-center text-forest-900 hover:bg-cream-200 transition-colors relative shrink-0"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="notification-bell-dropdown"
          className="fixed left-3 right-3 top-20 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 rounded-2xl border border-cream-300 bg-cream-50 p-3.5 shadow-xl z-50 space-y-2.5"
        >
          <div className="flex items-center justify-between pb-2 border-b border-cream-200">
            <span className="text-xs font-bold uppercase tracking-wider text-forest-900">
              Notifications ({unreadCount} unread)
            </span>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs text-forest-700 hover:text-forest-950"
              >
                Close
              </button>
            </div>
          </div>

          {notifications.length === 0 ? (
            <p className="text-xs text-forest-800/60 py-6 text-center">
              No notifications yet. Live alerts for surplus rescues appear here.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-0.5">
              {notifications.slice(0, 12).map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'p-2.5 rounded-xl border text-xs space-y-1 transition-colors',
                    n.isRead
                      ? 'bg-cream-100/60 border-cream-200 text-forest-800/75'
                      : 'bg-emerald-50/80 border-emerald-200 text-forest-950',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold leading-snug">{n.title}</p>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        title="Mark as read"
                        aria-label="Mark notification as read"
                        className="text-emerald-700 hover:text-emerald-900 shrink-0 p-0.5 rounded"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] leading-snug">{n.message}</p>
                  <div className="flex items-center justify-between pt-0.5">
                    {n.actionUrl ? (
                      <Link
                        href={n.actionUrl}
                        onClick={() => {
                          if (!n.isRead) markNotificationRead(n.id);
                          setOpen(false);
                        }}
                        className="inline-block text-[10px] font-bold text-forest-700 underline"
                      >
                        Open Details &rarr;
                      </Link>
                    ) : (
                      <span />
                    )}
                    <span className="text-[10px] text-forest-700/60">
                      {new Date(n.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
