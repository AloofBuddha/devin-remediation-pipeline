import type { TaskStatus } from '../types';

const STYLES: Record<TaskStatus, { label: string; cls: string; live?: boolean }> = {
  queued: { label: 'Queued', cls: 'bg-zinc-700/40 text-zinc-300 ring-zinc-600/60' },
  running: { label: 'Running', cls: 'bg-blue-500/15 text-blue-300 ring-blue-500/40', live: true },
  pr_open: { label: 'PR Open', cls: 'bg-violet-500/15 text-violet-300 ring-violet-500/40' },
  completed: { label: 'Completed', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40' },
  failed: { label: 'Failed', cls: 'bg-red-500/15 text-red-300 ring-red-500/40' },
  blocked: { label: 'Blocked', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/40' },
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  const s = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${s.cls}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full bg-current ${s.live ? 'animate-pulse' : ''}`}
      />
      {s.label}
    </span>
  );
}
