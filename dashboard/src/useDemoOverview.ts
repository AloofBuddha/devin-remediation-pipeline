import { useCallback, useEffect, useRef, useState } from 'react';
import { DemoEngine } from './demoEngine';
import type { Overview } from './types';

/** How often the demo simulation advances. */
const TICK_MS = 1200;

/**
 * Drop-in replacement for `useOverview` when `?demo=true`: instead of polling
 * the orchestrator, it runs the in-browser {@link DemoEngine} and exposes the
 * same shape, so the dashboard components are unaware which source they render.
 */
export function useDemoOverview(enabled: boolean) {
  const engineRef = useRef<DemoEngine | null>(null);
  if (enabled && !engineRef.current) engineRef.current = new DemoEngine();

  const [data, setData] = useState<Overview | null>(() =>
    engineRef.current ? engineRef.current.snapshot() : null,
  );
  const [scanning, setScanning] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const engine = engineRef.current!;
    setData(engine.snapshot());
    setLastSyncedAt(Date.now());
    const id = setInterval(() => {
      engine.tick();
      setData(engine.snapshot());
      setLastSyncedAt(Date.now());
    }, TICK_MS);
    return () => clearInterval(id);
  }, [enabled]);

  const runScan = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setScanning(true);
    engine.scanNow();
    setData(engine.snapshot());
    setLastSyncedAt(Date.now());
    await new Promise((resolve) => setTimeout(resolve, 500));
    setScanning(false);
  }, []);

  return { data, error: null as string | null, scanning, lastSyncedAt, runScan };
}
