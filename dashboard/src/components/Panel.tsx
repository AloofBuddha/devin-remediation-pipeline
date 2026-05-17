import type { ReactNode } from 'react';

interface PanelProps {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}

/**
 * Card wrapper for a dashboard section: a title bar and its content. Fills the
 * height of its grid cell so sibling panels in a row stay the same length.
 */
export function Panel({ title, subtitle, children }: PanelProps) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60">
      <div className="border-b border-zinc-800 px-4 py-2.5">
        <div className="text-sm font-semibold text-zinc-200">{title}</div>
        {subtitle && <div className="mt-0.5 text-xs text-zinc-500">{subtitle}</div>}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
