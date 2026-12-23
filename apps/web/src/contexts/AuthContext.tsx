'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AUTH_CHANGED_EVENT,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAuthTokens,
} from '@/lib/api-client';
import { ApiNotification, authApi, AuthUserSession, notificationsApi } from '@/lib/api-services';
import { disconnectEventsSocket, getEventsSocket } from '@/lib/socket';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface AuthContextValue {
  user: AuthUserSession | null;
  loading: boolean;
  isAuthenticated: boolean;
  notifications: ApiNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUserSession>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'DONOR' | 'NGO' | 'VOLUNTEER';
    phone?: string;
    organizationName?: string;
  }) => Promise<AuthUserSession>;
  logout: (redirectToLogin?: boolean) => Promise<void>;
  refreshProfile: () => Promise<AuthUserSession | null>;
  notify: (toast: Omit<ToastMessage, 'id'>) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserSession | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshProfile = useCallback(async (): Promise<AuthUserSession | null> => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const res = await authApi.getProfile();
      setUser(res.data);
      return res.data;
    } catch {
      clearAuthTokens();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user?.id) {
      setNotifications([]);
      return;
    }
    try {
      const res = await notificationsApi.getByUser(user.id);
      setNotifications(res.data || []);
    } catch {
      // non-critical background fetch
    }
  }, [user?.id]);

  const markNotificationRead = useCallback(async (id: string) => {
    try {
      await notificationsApi.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n)),
      );
    } catch {
      // ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await notificationsApi.markAllAsRead();
      const now = new Date().toISOString();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || now })));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshProfile();

    const handleAuthChange = () => {
      if (!getAccessToken()) {
        disconnectEventsSocket();
        setUser(null);
        setNotifications([]);
        setLoading(false);
      }
    };

    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChange);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChange);
  }, [refreshProfile]);

  useEffect(() => {
    if (!user?.id) return;
    refreshNotifications();

    const socket = getEventsSocket();
    if (!socket) return;

    const handleNewNotification = (notif: ApiNotification) => {
      setNotifications((prev) => {
        if (prev.some((p) => p.id === notif.id)) return prev;
        return [notif, ...prev];
      });
      notify({
        type: 'info',
        title: notif.title,
        description: notif.message,
      });
    };

    const handlePickupAssigned = () => {
      refreshNotifications();
    };

    socket.on('notification:new', handleNewNotification);
    socket.on('pickup:assigned', handlePickupAssigned);

    return () => {
      socket.off('notification:new', handleNewNotification);
      socket.off('pickup:assigned', handlePickupAssigned);
    };
  }, [user?.id, refreshNotifications, notify]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUserSession> => {
      const res = await authApi.login({ email, password });
      setAuthTokens(res.data.accessToken, res.data.refreshToken);
      const fullProfile = (await refreshProfile()) || res.data.user;
      setUser(fullProfile);
      return fullProfile;
    },
    [refreshProfile],
  );

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      role: 'DONOR' | 'NGO' | 'VOLUNTEER';
      phone?: string;
      organizationName?: string;
    }): Promise<AuthUserSession> => {
      const res = await authApi.register(payload);
      setAuthTokens(res.data.accessToken, res.data.refreshToken);
      const fullProfile = (await refreshProfile()) || res.data.user;
      setUser(fullProfile);
      return fullProfile;
    },
    [refreshProfile],
  );

  const logout = useCallback(
    async (redirectToLogin = true) => {
      const refreshToken = getRefreshToken() || undefined;
      try {
        if (getAccessToken()) {
          await authApi.logout(refreshToken);
        }
      } catch {
        // Proceed with local token cleanup even if server session already expired
      } finally {
        disconnectEventsSocket();
        clearAuthTokens();
        setUser(null);
        setNotifications([]);
        notify({ type: 'info', title: 'Signed out safely' });
        if (redirectToLogin) {
          router.push('/login');
        }
      }
    },
    [notify, router],
  );

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        refreshNotifications,
        login,
        register,
        logout,
        refreshProfile,
        notify,
      }}
    >
      {children}

      {/* Global Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-2xl border p-4 shadow-lg backdrop-blur-md transition-all animate-in slide-in-from-bottom-4 ${
                toast.type === 'success'
                  ? 'bg-emerald-950/95 border-emerald-700 text-cream-50'
                  : toast.type === 'error'
                  ? 'bg-red-950/95 border-red-700 text-cream-50'
                  : 'bg-forest-950/95 border-forest-700 text-cream-50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-wide">{toast.title}</p>
                  {toast.description && (
                    <p className="text-[11px] text-cream-200/80 mt-0.5 leading-relaxed">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                  className="text-cream-200/60 hover:text-white text-xs font-bold"
                  aria-label="Dismiss notification"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
