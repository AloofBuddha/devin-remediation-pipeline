import type { Metrics } from '../types';

/** Compact 24-hour bar chart of task creation, drawn with plain divs. */
export function ThroughputChart({ throughput }: { throughput: Metrics['throughput'] }) {
  const max = Math.max(1, ...throughput.map((b) => b.count));
  const total = throughput.reduce((sum, b) => sum + b.count, 0);
  return (
    <div className="px-4 py-4">
      <div className="flex h-20 items-end gap-[3px]">
        {throughput.map((b, i) => (
          <div
            key={i}
            title={`${b.hour} — ${b.count} task(s)`}
            className="flex-1 rounded-sm bg-blue-500/70 transition-all hover:bg-blue-400"
            style={{ height: `${Math.max(3, (b.count / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-zinc-600">
        <span>24h ago</span>
        <span>{total} dispatched in 24h</span>
        <span>now</span>
      </div>
    </div>
  );
}
