import { useCallback, useEffect, useState } from 'react';
import type { Overview } from './types';

const POLL_MS = 3000;

/**
 * Polls the orchestrator's /api/overview endpoint and exposes a manual scan.
 * Pass `enabled=false` to stand the hook down (e.g. when the demo source is
 * active) so it does not poll a backend it is not rendering.
 */
export function useOverview(enabled = true) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/overview');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData((await res.json()) as Overview);
      setLastSyncedAt(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void fetchOverview();
    const id = setInterval(() => void fetchOverview(), POLL_MS);
    return () => clearInterval(id);
  }, [fetchOverview, enabled]);

  const runScan = useCallback(async () => {
    setScanning(true);
    try {
      await fetch('/api/scan', { method: 'POST' });
      await fetchOverview();
    } finally {
      setScanning(false);
    }
  }, [fetchOverview]);

  return { data, error, scanning, lastSyncedAt, runScan };
}
