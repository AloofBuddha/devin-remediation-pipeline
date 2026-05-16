/** REST API the observability dashboard polls. */
import type { FastifyInstance } from 'fastify';
import { config } from './config.js';
import type { GitHubClient } from './github.js';
import type { Orchestrator } from './orchestrator.js';
import { runScan } from './scanner.js';
import { computeHealth } from './status.js';
import type { Store } from './store.js';

export function registerApi(
  app: FastifyInstance,
  orchestrator: Orchestrator,
  github: GitHubClient,
  store: Store,
): void {
  app.get('/health', async () => ({ ok: true }));

  /** Single endpoint the dashboard polls — everything it renders in one shot. */
  app.get('/api/overview', async () => {
    const tasks = store.listTasks();
    return {
      repo: config.github.repo,
      label: config.github.label,
      scanCron: config.scanCron,
      lastScanAt: store.getLastScanAt(),
      health: computeHealth(tasks),
      metrics: store.metrics(),
      devinAnalytics: store.getDevinAnalytics(),
      provisioned: store.getProvisioned(),
      tasks,
      events: store.recentEvents(60),
    };
  });

  /** Manual trigger — handy for the live demo without waiting for the cron tick. */
  app.post('/api/scan', async () => {
    const result = await runScan(orchestrator, github, store);
    return { ...result };
  });

  /** Retry one issue — drop its task and dispatch a fresh Devin session. */
  app.post('/api/retry/:issue', async (req) => {
    const issueNumber = Number((req.params as { issue: string }).issue);
    if (!Number.isInteger(issueNumber)) {
      return { error: 'issue must be an integer' };
    }
    const task = await orchestrator.redispatch(issueNumber);
    return { redispatched: Boolean(task), task: task?.id ?? null };
  });

  /** Retry every task that has no pull request — the bulk recovery path. */
  app.post('/api/retry', async () => {
    const targets = store.listTasks().filter((t) => !t.prUrl);
    const results = [];
    for (const t of targets) {
      const task = await orchestrator.redispatch(t.issueNumber);
      results.push({ issue: t.issueNumber, redispatched: Boolean(task) });
    }
    return { retried: results.length, results };
  });
}
