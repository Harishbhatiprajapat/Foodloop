import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return isoString;
  }
}

export function formatRelativeTime(isoString: string): string {
  try {
    const diff = new Date(isoString).getTime() - Date.now();
    const hours = Math.round(diff / (1000 * 60 * 60));
    if (hours > 0) return `in ${hours} hrs`;
    if (hours === 0) return 'in < 1 hr';
    return `${Math.abs(hours)} hrs ago`;
  } catch {
    return isoString;
  }
}

