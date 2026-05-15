/**
 * The two scheduled triggers:
 *  - scan: poll the repo for newly labeled issues and dispatch them
 *  - poll: refresh every active Devin session
 *
 * The scan loop is the periodic trigger; the GitHub webhook (webhook.ts) is the
 * real-time trigger. Both feed the same Orchestrator.dispatch path.
 */
import cron from 'node-cron';
import { config } from './config.js';
import type { DevinAnalyticsClient } from './devinAnalytics.js';
import type { GitHubClient } from './github.js';
import type { Orchestrator } from './orchestrator.js';
import type { Store } from './store.js';

/** Scan the repo once for remediation-labeled issues and dispatch new ones. */
export async function runScan(
  orchestrator: Orchestrator,
  github: GitHubClient,
  store: Store,
): Promise<{ found: number; dispatched: number }> {
  let dispatched = 0;
  store.markScan();
  try {
    const issues = await github.listRemediationIssues();
    for (const issue of issues) {
      const task = await orchestrator.dispatch(issue, 'scan');
      if (task) dispatched++;
    }
    if (dispatched > 0) {
      store.log('info', `Scan dispatched ${dispatched} new issue(s) of ${issues.length} labeled`);
    }
    return { found: issues.length, dispatched };
  } catch (err) {
    store.log('error', `Scan failed: ${err instanceof Error ? err.message : String(err)}`);
    return { found: 0, dispatched };
  }
}

/** Refresh the cached Devin analytics snapshot. */
export async function refreshAnalytics(
  analytics: DevinAnalyticsClient,
  store: Store,
): Promise<void> {
  try {
    const snapshot = await analytics.snapshot();
    store.setDevinAnalytics(snapshot);
    if (snapshot.errors.length > 0) {
      store.log('warn', `Devin analytics partial: ${snapshot.errors.join('; ')}`);
    }
  } catch (err) {
    store.log('warn', `Devin analytics refresh failed: ${err instanceof Error ? err.message : err}`);
  }
}

/** Register the scan, poll, and analytics-refresh cron jobs. */
export function startSchedulers(
  orchestrator: Orchestrator,
  github: GitHubClient,
  store: Store,
  analytics: DevinAnalyticsClient,
): void {
  cron.schedule(config.scanCron, () => void runScan(orchestrator, github, store));
  cron.schedule('*/20 * * * * *', async () => {
    await orchestrator.pollActive();
    await orchestrator.reconcilePullRequests();
  });
  cron.schedule('* * * * *', () => void refreshAnalytics(analytics, store));
  store.log(
    'info',
    `Schedulers started (scan: "${config.scanCron}", poll: 20s, analytics: 60s)`,
  );
}
