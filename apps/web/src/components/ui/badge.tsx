import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'outline' | 'forest' | 'urgent' | 'sage';
}

function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variants = {
    default:
      'bg-forest-900 text-cream-100 hover:bg-forest-800 border-transparent',
    forest:
      'bg-forest-100 text-forest-800 border-forest-200/80 font-medium',
    secondary:
      'bg-cream-200 text-forest-900 border-cream-300 font-medium',
    outline:
      'text-forest-900 border-cream-400 bg-transparent',
    urgent:
      'bg-terracotta-100 text-terracotta-800 border-terracotta-200 font-medium',
    sage:
      'bg-forest-50 text-forest-700 border-forest-200 font-medium',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export { Badge };

