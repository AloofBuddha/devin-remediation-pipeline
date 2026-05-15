/**
 * Client for Devin's own analytics endpoints (v3 metrics + consumption).
 *
 * This is deliberately separate from the session-management client: the
 * observability layer is sourced from Devin's first-party analytics, not just
 * from GitHub or our derived task state.
 */
import { config } from './config.js';

export interface DevinUsage {
  sessions_count: number;
  searches_count: number;
  prs_created_count: number;
  prs_merged_count: number;
}

export interface DevinSessionMetrics {
  sessions_created_count: number;
  sessions_created_by_size: Record<string, number>;
  sessions_created_by_origin: Record<string, number>;
  sessions_created_with_playbook_count: number;
  sessions_created_with_search_count: number;
  sessions_with_merged_prs_count: number;
  avg_acus_per_session: number;
}

export interface DevinPrMetrics {
  prs_created_count: number;
  prs_opened_count: number;
  prs_merged_count: number;
  prs_closed_count: number;
}

export interface DevinConsumptionDay {
  date: number;
  acus: number;
  acus_by_product: Record<string, number | null>;
}

export interface DevinConsumption {
  total_acus: number;
  consumption_by_date: DevinConsumptionDay[];
}

/** Everything the dashboard's "Devin Analytics" section renders, in one object. */
export interface DevinAnalyticsSnapshot {
  windowDays: number;
  fetchedAt: number;
  usage: DevinUsage | null;
  sessions: DevinSessionMetrics | null;
  prs: DevinPrMetrics | null;
  consumption: DevinConsumption | null;
  /** Per-endpoint failures — surfaced rather than hidden (e.g. a missing scope). */
  errors: string[];
}

export class DevinAnalyticsClient {
  private readonly base = `${config.devin.apiBase}/v3/organizations/${config.devin.orgId}`;

  private async get<T>(path: string): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      headers: { Authorization: `Bearer ${config.devin.apiKey}` },
    });
    if (!res.ok) {
      throw new Error(`${path.split('?')[0]} -> ${res.status}`);
    }
    return (await res.json()) as T;
  }

  /**
   * Fetch all analytics for a trailing window. Each endpoint is fetched
   * independently — one failure degrades to `null`, it does not sink the rest.
   */
  async snapshot(windowDays = 30): Promise<DevinAnalyticsSnapshot> {
    const before = Math.floor(Date.now() / 1000);
    const after = before - windowDays * 86_400;
    const q = `?time_after=${after}&time_before=${before}`;
    const errors: string[] = [];

    const safe = async <T>(path: string): Promise<T | null> => {
      try {
        return await this.get<T>(path);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
        return null;
      }
    };

    const [usage, sessions, prs, consumption] = await Promise.all([
      safe<DevinUsage>(`/metrics/usage${q}`),
      safe<DevinSessionMetrics>(`/metrics/sessions${q}`),
      safe<DevinPrMetrics>(`/metrics/prs${q}`),
      safe<DevinConsumption>(`/consumption/daily${q}`),
    ]);

    return { windowDays, fetchedAt: Date.now(), usage, sessions, prs, consumption, errors };
  }
}
