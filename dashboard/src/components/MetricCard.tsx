interface MetricCardProps {
  label: string;
  value: string;
  hint?: string;
  accent?: 'default' | 'green' | 'violet' | 'amber';
}

const ACCENTS = {
  default: 'text-zinc-100',
  green: 'text-emerald-300',
  violet: 'text-violet-300',
  amber: 'text-amber-300',
} as const;

export function MetricCard({ label, value, hint, accent = 'default' }: MetricCardProps) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
      <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${ACCENTS[accent]}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}
