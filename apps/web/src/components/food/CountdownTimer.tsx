'use client';

import React, { useEffect, useState } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { formatCountdownHMS } from '@/lib/food-formatters';
import { cn } from '@/lib/utils';

interface CountdownTimerProps {
  expiryAt: string;
  onExpire?: () => void;
  className?: string;
  compact?: boolean;
}

export function CountdownTimer({
  expiryAt,
  onExpire,
  className,
  compact = false,
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [expiredNotified, setExpiredNotified] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const state = formatCountdownHMS(expiryAt, nowMs);

  useEffect(() => {
    if (state.isExpired && !expiredNotified) {
      setExpiredNotified(true);
      if (onExpire) onExpire();
    }
  }, [state.isExpired, expiredNotified, onExpire]);

  const badgeStyles =
    state.urgency === 'expired'
      ? 'bg-stone-200 text-stone-700 border-stone-300'
      : state.urgency === 'critical'
        ? 'bg-red-100 text-red-800 border-red-300 animate-pulse'
        : state.urgency === 'warning'
          ? 'bg-terracotta-100 text-terracotta-800 border-terracotta-200'
          : 'bg-emerald-50 text-emerald-800 border-emerald-200';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold tracking-tight',
        badgeStyles,
        className,
      )}
      title={`Expires at ${new Date(expiryAt).toLocaleString()}`}
    >
      {state.urgency === 'critical' || state.urgency === 'warning' ? (
        <AlertTriangle className="w-3 h-3 shrink-0" />
      ) : (
        <Clock className="w-3 h-3 shrink-0" />
      )}
      <span>
        {state.isExpired ? 'EXPIRED' : compact ? state.formatted : `Expires in ${state.formatted}`}
      </span>
    </span>
  );
}
