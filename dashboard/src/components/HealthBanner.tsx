import type { PipelineHealth } from '../types';

const STYLES = {
  ok: { wrap: 'border-emerald-500/25 bg-emerald-500/5', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  warn: { wrap: 'border-amber-500/30 bg-amber-500/10', dot: 'bg-amber-400', text: 'text-amber-300' },
  error: { wrap: 'border-red-500/40 bg-red-500/10', dot: 'bg-red-400', text: 'text-red-300' },
} as const;

/**
 * The top-line "can the pipeline run?" answer. An engineering leader should be
 * able to read this one line and know whether to act — and who should act.
 */
export function HealthBanner({ health }: { health: PipelineHealth }) {
  const s = STYLES[health.level];
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${s.wrap}`}>
      <span
        className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${s.dot} ${
          health.level === 'error' ? 'animate-pulse' : ''
        }`}
      />
      <div>
        <div className={`text-sm font-semibold ${s.text}`}>{health.headline}</div>
        {health.detail && <div className="mt-0.5 text-sm text-zinc-400">{health.detail}</div>}
      </div>
    </div>
  );
}
