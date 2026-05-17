/**
 * State store for the pipeline. Backed by a single JSON file so the system
 * survives restarts without a database dependency — the data volume here is
 * tiny (a handful of tasks), so a real DB would be over-engineering.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DevinAnalyticsSnapshot } from './devinAnalytics.js';
import type { ProvisionedResources } from './provision.js';
import type { Metrics, PipelineEvent, RemediationTask, TaskStatus } from './types.js';

const STATE_FILE = process.env.STATE_FILE ?? 'data/state.json';
/**
 * Committed snapshot of a real remediation run. Loaded only when no live state
 * file exists yet, so a fresh clone shows a populated dashboard immediately
 * instead of an empty one. The first persist() writes to STATE_FILE and takes
 * over from there.
 */
const SEED_FILE = 'seed-state.json';
const MAX_EVENTS = 500;

interface Persisted {
  tasks: RemediationTask[];
  events: PipelineEvent[];
}

const EMPTY_STATUS_COUNTS: Record<TaskStatus, number> = {
  queued: 0,
  running: 0,
  pr_open: 0,
  completed: 0,
  failed: 0,
  blocked: 0,
};

export class Store {
  private tasks = new Map<string, RemediationTask>();
  private events: PipelineEvent[] = [];
  /** Latest Devin analytics snapshot — refreshed on a timer, kept in memory. */
  private devinAnalytics: DevinAnalyticsSnapshot | null = null;
  /** Unix ms of the most recent repo scan. */
  private lastScanAt: number | null = null;
  /** Devin playbook + scheduled session provisioned at startup. */
  private provisioned: ProvisionedResources | null = null;

  constructor() {
    const source = existsSync(STATE_FILE)
      ? STATE_FILE
      : existsSync(SEED_FILE)
        ? SEED_FILE
        : null;
    if (source) {
      try {
        const data = JSON.parse(readFileSync(source, 'utf8')) as Persisted;
        for (const t of data.tasks ?? []) this.tasks.set(t.id, t);
        this.events = data.events ?? [];
      } catch {
        console.warn(`Could not parse ${source}; starting empty.`);
      }
    }
  }

  private persist(): void {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    const data: Persisted = { tasks: [...this.tasks.values()], events: this.events };
    writeFileSync(STATE_FILE, JSON.stringify(data, null, 2));
  }

  getTask(id: string): RemediationTask | undefined {
    return this.tasks.get(id);
  }

  /** Tasks newest-first — the order the dashboard table expects. */
  listTasks(): RemediationTask[] {
    return [...this.tasks.values()].sort((a, b) => b.createdAt - a.createdAt);
  }

  /** Tasks still worth polling Devin about. */
  activeTasks(): RemediationTask[] {
    return [...this.tasks.values()].filter(
      (t) => t.status === 'running' || t.status === 'pr_open',
    );
  }

  upsertTask(task: RemediationTask): void {
    task.updatedAt = Date.now();
    this.tasks.set(task.id, task);
    this.persist();
  }

  /** Remove a task so its issue can be re-dispatched as a fresh session. */
  deleteTask(id: string): void {
    if (this.tasks.delete(id)) this.persist();
  }

  /** Append an event and mirror it to stdout (the orchestrator's log stream). */
  log(level: PipelineEvent['level'], message: string, taskId?: string): void {
    const event: PipelineEvent = { ts: Date.now(), level, message, taskId };
    this.events.push(event);
    if (this.events.length > MAX_EVENTS) this.events = this.events.slice(-MAX_EVENTS);
    const tag = taskId ? ` [${taskId}]` : '';
    console.log(`${new Date(event.ts).toISOString()} ${level.toUpperCase()}${tag} ${message}`);
    this.persist();
  }

  recentEvents(limit = 100): PipelineEvent[] {
    return this.events.slice(-limit).reverse();
  }

  setDevinAnalytics(snapshot: DevinAnalyticsSnapshot): void {
    this.devinAnalytics = snapshot;
  }

  getDevinAnalytics(): DevinAnalyticsSnapshot | null {
    return this.devinAnalytics;
  }

  markScan(): void {
    this.lastScanAt = Date.now();
  }

  getLastScanAt(): number | null {
    return this.lastScanAt;
  }

  setProvisioned(resources: ProvisionedResources): void {
    this.provisioned = resources;
  }

  getProvisioned(): ProvisionedResources | null {
    return this.provisioned;
  }

  metrics(): Metrics {
    const tasks = [...this.tasks.values()];
    const byStatus = { ...EMPTY_STATUS_COUNTS };
    for (const t of tasks) byStatus[t.status]++;

    const completed = byStatus.completed;
    const terminal = completed + byStatus.failed;

    const prDurations = tasks
      .filter((t) => t.prUrl && t.dispatchedAt)
      .map((t) => (t.completedAt ?? t.updatedAt) - t.dispatchedAt!);
    const avgTimeToPrMs = prDurations.length
      ? prDurations.reduce((a, b) => a + b, 0) / prDurations.length
      : null;

    return {
      total: tasks.length,
      byStatus,
      successRate: terminal ? completed / terminal : null,
      avgTimeToPrMs,
      totalAcusConsumed: tasks.reduce((sum, t) => sum + t.acusConsumed, 0),
      prsOpened: tasks.filter((t) => t.prUrl).length,
      throughput: buildThroughput(tasks),
    };
  }
}

/** Hourly task-creation counts for the last 24h, oldest bucket first. */
function buildThroughput(tasks: RemediationTask[]): Metrics['throughput'] {
  const now = Date.now();
  const hourMs = 3_600_000;
  const buckets: Metrics['throughput'] = [];
  for (let i = 23; i >= 0; i--) {
    const start = now - i * hourMs;
    const label = new Date(start).toISOString().slice(11, 13) + ':00';
    const count = tasks.filter(
      (t) => t.createdAt >= start - hourMs && t.createdAt < start,
    ).length;
    buckets.push({ hour: label, count });
  }
  return buckets;
}
