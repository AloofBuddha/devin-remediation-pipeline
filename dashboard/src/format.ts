/** Small presentation helpers shared across components. */

export function timeAgo(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${(s / 3600).toFixed(1)}h`;
}

export function clockTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const DETAIL_LABELS: Record<string, string> = {
  out_of_quota: 'Devin organization is out of ACU quota — add credits to run',
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Translate a 5-field cron expression into plain English. Falls back to raw. */
export function humanizeCron(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length < 5) return expr;
  const [min, hr, dom, mon, dow] = parts as [string, string, string, string, string];
  const everything = dom === '*' && mon === '*' && dow === '*';
  if (expr.trim() === '* * * * *') return 'every minute';

  let m = /^\*\/(\d+)$/.exec(min);
  if (m && hr === '*' && everything) return `every ${m[1]} minute${m[1] === '1' ? '' : 's'}`;

  m = /^\*\/(\d+)$/.exec(hr);
  if (m && min === '0' && everything) return `every ${m[1]} hour${m[1] === '1' ? '' : 's'}`;

  const at = `${hr.padStart(2, '0')}:${min.padStart(2, '0')}`;
  if (/^\d+$/.test(min) && /^\d+$/.test(hr) && everything) return `daily at ${at}`;
  if (/^\d+$/.test(min) && /^\d+$/.test(hr) && dom === '*' && mon === '*' && /^\d+$/.test(dow)) {
    return `weekly on ${DAYS[Number(dow) % 7]} at ${at}`;
  }
  return expr;
}

/** Turn Devin's raw status_detail into a plain-language explanation. */
export function describeDetail(detail?: string): string | null {
  if (!detail) return null;
  if (DETAIL_LABELS[detail]) return DETAIL_LABELS[detail];
  if (/wait|user|input|approv/i.test(detail)) {
    return 'Waiting for human input in the Devin session';
  }
  return detail.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}
