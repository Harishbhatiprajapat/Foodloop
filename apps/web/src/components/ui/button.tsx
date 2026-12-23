'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'forest' | 'cream';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => {
    const baseStyles =
      'inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] select-none';

    const variants = {
      default:
        'bg-forest-900 text-cream-50 hover:bg-forest-800 shadow-sm border border-forest-950/20',
      forest:
        'bg-forest-800 text-cream-100 hover:bg-forest-700 shadow-sm border border-forest-900/30',
      destructive:
        'bg-terracotta-600 text-cream-50 hover:bg-terracotta-700 shadow-sm',
      outline:
        'border border-cream-400 bg-cream-50/50 hover:bg-cream-100/80 text-forest-900 hover:border-cream-500 shadow-xs',
      secondary:
        'bg-cream-200 text-forest-900 hover:bg-cream-300 border border-cream-300/80',
      cream:
        'bg-cream-100 text-forest-900 hover:bg-cream-200 border border-cream-300 shadow-xs font-semibold',
      ghost:
        'hover:bg-forest-100/40 text-forest-900 hover:text-forest-950',
      link:
        'text-forest-800 underline-offset-4 hover:underline p-0 h-auto font-medium',
    };

    const sizes = {
      default: 'h-10 px-4 py-2',
      sm: 'h-8 rounded-md px-3 text-xs',
      lg: 'h-12 rounded-xl px-7 text-base font-medium',
      icon: 'h-9 w-9 p-0',
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };

