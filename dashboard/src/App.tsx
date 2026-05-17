import { useState } from 'react';
import { ConfigurationTab } from './components/ConfigurationTab';
import { DashboardTab } from './components/DashboardTab';
import { HealthBanner } from './components/HealthBanner';
import { Tabs } from './components/Tabs';
import { humanizeCron, timeAgo } from './format';
import { useDemoOverview } from './useDemoOverview';
import { useNow } from './useNow';
import { useOverview } from './useOverview';

const TABS = ['Dashboard', 'Configuration'] as const;
type Tab = (typeof TABS)[number];

/** `?demo=true` runs the in-browser simulation instead of the live orchestrator. */
const isDemo =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('demo') === 'true';

export function App() {
  // Both hooks are called (rules of hooks); the inactive one stands down.
  const live = useOverview(!isDemo);
  const demo = useDemoOverview(isDemo);
  const { data, error, scanning, lastSyncedAt, runScan } = isDemo ? demo : live;
  const [tab, setTab] = useState<Tab>('Dashboard');
  useNow(); // re-render every second so relative timestamps tick live

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-zinc-500">
        {error ? `Cannot reach orchestrator: ${error}` : 'Connecting to orchestrator…'}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-zinc-100">Devin Remediation Pipeline</h1>
            {isDemo && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-400 ring-1 ring-inset ring-amber-500/40">
                Demo · simulated
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-zinc-500">
            <span className="text-zinc-400">{data.repo}</span> · scans{' '}
            {humanizeCron(data.scanCron)}
            {data.lastScanAt && ` · last scan ${timeAgo(data.lastScanAt)}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="flex items-center justify-end gap-2 text-xs text-zinc-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  error ? 'bg-amber-400' : 'animate-pulse bg-emerald-400'
                }`}
              />
              {error ? 'Reconnecting' : 'Live'}
            </div>
            <div className="mt-0.5 text-[11px] text-zinc-600">
              {lastSyncedAt ? `synced ${timeAgo(lastSyncedAt)}` : 'syncing…'}
            </div>
          </div>
          <button
            onClick={() => void runScan()}
            disabled={scanning}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
          >
            {scanning ? 'Scanning…' : 'Run scan'}
          </button>
        </div>
      </header>

      <div className="mt-4">
        <HealthBanner health={data.health} />
      </div>

      <div className="mt-4">
        <Tabs tabs={TABS} active={tab} onChange={setTab} />
      </div>

      <div className="mt-4">
        {tab === 'Dashboard' ? <DashboardTab data={data} /> : <ConfigurationTab data={data} />}
      </div>
    </div>
  );
}
