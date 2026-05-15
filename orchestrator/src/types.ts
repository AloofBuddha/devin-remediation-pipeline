/**
 * Domain model for the Devin Remediation Pipeline.
 *
 * A RemediationTask is the spine of the system: it links one GitHub issue to
 * one Devin session to (hopefully) one pull request, and carries the status
 * the observability dashboard renders.
 */

/** Lifecycle of a remediation, derived from GitHub + Devin signals. */
export type TaskStatus =
  | 'queued' // issue detected, Devin session not yet created
  | 'running' // Devin session created and working
  | 'pr_open' // Devin has opened a pull request
  | 'completed' // Devin reached a terminal success state
  | 'failed' // Devin errored out
  | 'blocked'; // Devin suspended / needs human input

/** How the task entered the pipeline. */
export type Trigger = 'scan' | 'webhook' | 'manual';

export interface RemediationTask {
  /** Stable id: `${repo}#${issueNumber}`. */
  id: string;
  issueNumber: number;
  issueTitle: string;
  issueUrl: string;
  repo: string;
  trigger: Trigger;
  status: TaskStatus;
  devinSessionId?: string;
  devinSessionUrl?: string;
  /** Raw Devin status string, kept for debugging/observability. */
  devinStatus?: string;
  /** Devin's status_detail (e.g. "out_of_quota") — the "why" behind the status. */
  statusDetail?: string;
  /** When the orchestrator sent a "proceed" nudge to un-block a paused session. */
  nudgedAt?: number;
  prUrl?: string;
  /** Agent Compute Units billed by Devin so far. */
  acusConsumed: number;
  /** One-line summary Devin returns via structured output. */
  summary?: string;
  error?: string;
  createdAt: number;
  dispatchedAt?: number;
  completedAt?: number;
  updatedAt: number;
}

/** Append-only event for the activity log / "how do I know it's working" view. */
export interface PipelineEvent {
  ts: number;
  level: 'info' | 'success' | 'warn' | 'error';
  taskId?: string;
  message: string;
}

/** Aggregate metrics the dashboard renders. Computed from tasks, not stored. */
export interface Metrics {
  total: number;
  byStatus: Record<TaskStatus, number>;
  /** completed / (completed + failed), as a 0–1 fraction; null when no terminal tasks. */
  successRate: number | null;
  /** Mean ms from dispatch to PR opening, across tasks that opened a PR. */
  avgTimeToPrMs: number | null;
  totalAcusConsumed: number;
  prsOpened: number;
  /** Tasks created per hour bucket, last 24h, oldest first. */
  throughput: { hour: string; count: number }[];
}

/** Shape of the structured output we ask Devin to return. */
export interface DevinRemediationOutput {
  outcome: 'fixed' | 'partial' | 'could_not_fix';
  summary: string;
  pr_url?: string;
  changes?: string[];
}
