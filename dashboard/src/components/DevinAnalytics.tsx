import { timeAgo } from '../format';
import type { DevinAnalytics } from '../types';

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2.5">
      <div className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums text-zinc-100">{value}</div>
      {hint && <div className="text-[11px] text-zinc-600">{hint}</div>}
    </div>
  );
}

/** Mini daily ACU-consumption bar chart from Devin's /consumption endpoint. */
function ConsumptionChart({ days }: { days: { date: number; acus: number }[] }) {
  if (days.length === 0) {
    return (
      <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-4 text-xs text-zinc-600">
        No ACU consumption recorded in this window yet.
      </div>
    );
  }
  const max = Math.max(1, ...days.map((d) => d.acus));
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-3">
      <div className="text-[11px] uppercase tracking-wide text-zinc-500">
        Daily ACU consumption
      </div>
      <div className="mt-2 flex h-16 items-end gap-1">
        {days.map((d, i) => (
          <div
            key={i}
            title={`${new Date(d.date * 1000).toLocaleDateString()} — ${d.acus} ACUs`}
            className="flex-1 rounded-sm bg-amber-500/70"
            style={{ height: `${Math.max(3, (d.acus / max) * 100)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Observability sourced directly from Devin's first-party analytics
 * (v3 /metrics + /consumption) — distinct from the pipeline's own task metrics.
 */
export function DevinAnalyticsPanel({ analytics }: { analytics: DevinAnalytics | null }) {
  if (!analytics) {
    return (
      <div className="px-4 py-8 text-center text-sm text-zinc-600">
        Waiting for the first Devin analytics fetch…
      </div>
    );
  }
  const { usage, sessions, prs, consumption } = analytics;
  const origins = Object.entries(sessions?.sessions_created_by_origin ?? {}).filter(
    ([, n]) => n > 0,
  );

  return (
    <div className="space-y-3 p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Sessions" value={String(sessions?.sessions_created_count ?? usage?.sessions_count ?? 0)} />
        <Tile label="PRs created" value={String(prs?.prs_created_count ?? usage?.prs_created_count ?? 0)} />
        <Tile label="PRs merged" value={String(prs?.prs_merged_count ?? usage?.prs_merged_count ?? 0)} />
        <Tile label="Avg ACUs / session" value={(sessions?.avg_acus_per_session ?? 0).toFixed(2)} />
        <Tile label="Total ACUs" value={(consumption?.total_acus ?? 0).toFixed(1)} />
        <Tile
          label="With playbook"
          value={String(sessions?.sessions_created_with_playbook_count ?? 0)}
          hint="governed sessions"
        />
      </div>

      <div className="grid gap-2 lg:grid-cols-2">
        <ConsumptionChart days={consumption?.consumption_by_date ?? []} />
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-3">
          <div className="text-[11px] uppercase tracking-wide text-zinc-500">
            Sessions by origin
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {origins.length === 0 && <span className="text-xs text-zinc-600">No sessions yet.</span>}
            {origins.map(([origin, n]) => (
              <span
                key={origin}
                className={`rounded px-2 py-0.5 text-xs ${
                  origin === 'api'
                    ? 'bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/40'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {origin}: {n}
              </span>
            ))}
          </div>
          <div className="mt-2 text-[11px] text-zinc-600">
            Sessions tagged <code className="text-zinc-500">api</code> are created by this pipeline.
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600">
        <span>
          Source: Devin v3 <code className="text-zinc-500">/metrics</code> +{' '}
          <code className="text-zinc-500">/consumption</code> · trailing {analytics.windowDays}d ·
          fetched {timeAgo(analytics.fetchedAt)}
        </span>
        {analytics.errors.length > 0 && (
          <span className="text-amber-500">{analytics.errors.length} endpoint error(s)</span>
        )}
      </div>
    </div>
  );
}
