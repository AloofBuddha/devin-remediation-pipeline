/**
 * Pure status logic: how a Devin session snapshot maps to our task lifecycle.
 * Kept free of I/O and config so it is trivially testable.
 */
import type { DevinSession } from './devin.js';
import type { DevinRemediationOutput, RemediationTask, TaskStatus } from './types.js';

/** Devin statuses that mean the session will not change further. */
const TERMINAL_STATUSES = new Set(['exit', 'error', 'suspended', 'finished', 'expired']);

export function isTerminal(status: string): boolean {
  return TERMINAL_STATUSES.has(status);
}

/** Map a Devin session snapshot to our task lifecycle status. */
export function deriveStatus(
  session: DevinSession,
  output: DevinRemediationOutput | null,
  hasPr: boolean,
): TaskStatus {
  if (isTerminal(session.status)) {
    if (output) return output.outcome === 'could_not_fix' ? 'failed' : 'completed';
    if (session.status === 'error' || session.status === 'expired') return 'failed';
    if (session.status === 'suspended') return hasPr ? 'completed' : 'blocked';
    return 'completed';
  }
  return hasPr ? 'pr_open' : 'running';
}

/** Narrow Devin's freeform structured_output to our expected shape. */
export function parseOutput(raw: unknown): DevinRemediationOutput | null {
  if (raw && typeof raw === 'object' && 'outcome' in raw && 'summary' in raw) {
    return raw as DevinRemediationOutput;
  }
  return null;
}

/** Overall pipeline health — the top-level "can this even run?" signal. */
export interface PipelineHealth {
  level: 'ok' | 'warn' | 'error';
  headline: string;
  detail?: string;
}

/**
 * Reduce the task list to one health verdict. Ordered worst-first: a systemic
 * blocker (no quota, bad credentials) outranks per-task issues, because nothing
 * else matters until it is fixed.
 */
export function computeHealth(tasks: RemediationTask[]): PipelineHealth {
  if (tasks.length === 0) {
    return {
      level: 'ok',
      headline: 'Idle',
      detail: 'No remediation tasks yet — label an issue to begin.',
    };
  }

  const outOfQuota = tasks.filter((t) => t.statusDetail === 'out_of_quota');
  if (outOfQuota.length > 0) {
    return {
      level: 'error',
      headline: 'Devin organization is out of ACU quota',
      detail: `${outOfQuota.length} session(s) were suspended before doing any work. Add ACU credits to the Devin organization, then re-run the scan.`,
    };
  }

  const authFailed = tasks.filter(
    (t) => t.status === 'failed' && !!t.error && /\b401\b|\b403\b|unauthor/i.test(t.error),
  );
  if (authFailed.length > 0) {
    return {
      level: 'error',
      headline: 'Pipeline cannot authenticate with Devin',
      detail: 'Session creation is being rejected — check DEVIN_API_KEY and DEVIN_ORG_ID.',
    };
  }

  const blocked = tasks.filter((t) => t.status === 'blocked').length;
  if (blocked > 0) {
    return {
      level: 'warn',
      headline: `${blocked} task(s) waiting on human input`,
      detail: 'Devin paused these sessions and needs a response to continue.',
    };
  }

  const failed = tasks.filter((t) => t.status === 'failed').length;
  if (failed > 0) {
    return {
      level: 'warn',
      headline: `${failed} task(s) failed`,
      detail: 'Devin could not remediate these — they need a closer look.',
    };
  }

  const running = tasks.filter((t) => t.status === 'running' || t.status === 'pr_open').length;
  return {
    level: 'ok',
    headline: 'Operational',
    detail: running > 0 ? `${running} session(s) actively working.` : 'All tasks complete.',
  };
}
