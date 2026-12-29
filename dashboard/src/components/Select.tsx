import { ReactNode } from 'react';
import { cn } from '../utils/cn';

export type SelectSize = 'sm' | 'md' | 'lg';

export default function Select({
  label,
  error,
  size = 'md',
  className,
  children,
  ...props
}: {
  label?: string;
  error?: string;
  size?: SelectSize;
  className?: string;
  children?: ReactNode;
} & Record<string, any>) {
  const sizeCls: Record<SelectSize, string> = {
    sm: 'text-xs px-2.5 py-1.5',
    md: 'text-sm px-3 py-2',
    lg: 'text-base px-4 py-2.5',
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-main">
          {label.split('*').flatMap((part, i, arr) =>
            i < arr.length - 1
              ? [
                  part,
                  <span key={i} className="text-red-600">
                    *
                  </span>,
                ]
              : part
          )}
        </label>
      )}
      <div className="relative">
        <select
          className={cn(
            'w-full rounded-xl border border-line bg-surface text-main placeholder:text-soft',
            'focus:border-brand-500 focus:outline-none focus:ring-2 focus-ring-brand-500/20',
            'disabled:cursor-not-allowed disabled:bg-slate-50/40',
            'appearance-none',
            sizeCls[size],
            className
          )}
          {...props}
        >
          {children}
        </select>
        <svg
          className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-soft pointer-events-none"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
