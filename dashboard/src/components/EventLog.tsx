import { clockTime } from '../format';
import type { PipelineEvent } from '../types';

const LEVEL_COLOR: Record<PipelineEvent['level'], string> = {
  info: 'text-zinc-400',
  success: 'text-emerald-400',
  warn: 'text-amber-400',
  error: 'text-red-400',
};

/** Scrolling activity log — the raw "is this working?" feed. Lines wrap. */
export function EventLog({ events }: { events: PipelineEvent[] }) {
  if (events.length === 0) {
    return <div className="px-4 py-8 text-center text-sm text-zinc-600">No activity yet.</div>;
  }
  return (
    <div className="max-h-[34rem] overflow-y-auto p-3 font-mono text-xs leading-relaxed">
      {events.map((e, i) => (
        <div key={i} className="flex gap-2 px-1 py-0.5">
          <span className="w-16 shrink-0 text-zinc-600">{clockTime(e.ts)}</span>
          <span className={`w-14 shrink-0 uppercase ${LEVEL_COLOR[e.level]}`}>{e.level}</span>
          <span className="min-w-0 flex-1 break-words text-zinc-300">{e.message}</span>
        </div>
      ))}
    </div>
  );
}
