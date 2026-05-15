import { describe, expect, it } from 'vitest';
import type { DevinSession } from './devin.js';
import { computeHealth, deriveStatus, parseOutput } from './status.js';
import type { DevinRemediationOutput, RemediationTask, TaskStatus } from './types.js';

function session(status: string): DevinSession {
  return {
    session_id: 's1',
    url: 'https://app.devin.ai/sessions/s1',
    status,
    acus_consumed: 1,
    pull_requests: [],
    structured_output: null,
  };
}

const fixed: DevinRemediationOutput = { outcome: 'fixed', summary: 'done' };
const giveUp: DevinRemediationOutput = { outcome: 'could_not_fix', summary: 'stuck' };

describe('deriveStatus', () => {
  // While Devin is mid-run with no PR yet, the task should simply read "running".
  it('is running for a live session with no PR', () => {
    expect(deriveStatus(session('running'), null, false)).toBe('running');
  });

  // Devin often opens the PR well before the session ends — the dashboard should
  // surface that immediately rather than waiting for a terminal status.
  it('is pr_open when a live session already has a PR', () => {
    expect(deriveStatus(session('running'), null, true)).toBe('pr_open');
  });

  // Structured output is the most trustworthy success signal.
  it('trusts structured output: fixed -> completed', () => {
    expect(deriveStatus(session('exit'), fixed, true)).toBe('completed');
  });

  // A session can end "successfully" yet report it could not fix the issue —
  // that must count as a failure, not a win, or the success rate lies.
  it('trusts structured output: could_not_fix -> failed', () => {
    expect(deriveStatus(session('exit'), giveUp, true)).toBe('failed');
  });

  // If Devin errors out before producing output, the task failed.
  it('treats an errored session with no output as failed', () => {
    expect(deriveStatus(session('error'), null, false)).toBe('failed');
  });

  // A suspended session that never opened a PR is blocked on human input.
  it('treats a suspended session with no PR as blocked', () => {
    expect(deriveStatus(session('suspended'), null, false)).toBe('blocked');
  });

  // A suspended session that *did* open a PR delivered value — count it complete.
  it('treats a suspended session with a PR as completed', () => {
    expect(deriveStatus(session('suspended'), null, true)).toBe('completed');
  });
});

describe('parseOutput', () => {
  // Devin's structured_output is freeform JSON; only accept our expected shape.
  it('accepts a well-formed remediation output', () => {
    expect(parseOutput(fixed)).toEqual(fixed);
  });

  it('rejects null and malformed output', () => {
    expect(parseOutput(null)).toBeNull();
    expect(parseOutput({ random: 1 })).toBeNull();
  });
});

function task(over: Partial<RemediationTask> & { status: TaskStatus }): RemediationTask {
  return {
    id: 'AloofBuddha/superset#1',
    issueNumber: 1,
    issueTitle: 'x',
    issueUrl: '',
    repo: 'AloofBuddha/superset',
    trigger: 'scan',
    acusConsumed: 0,
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

describe('computeHealth', () => {
  // The exact bug we hit: sessions suspended out_of_quota must surface as a
  // loud, systemic error — not a vague per-task "blocked".
  it('flags out_of_quota as a systemic error', () => {
    const h = computeHealth([task({ status: 'blocked', statusDetail: 'out_of_quota' })]);
    expect(h.level).toBe('error');
    expect(h.headline).toMatch(/quota/i);
  });

  // A systemic blocker must outrank ordinary per-task noise.
  it('prioritizes out_of_quota over an unrelated failed task', () => {
    const h = computeHealth([
      task({ status: 'failed', error: 'something else' }),
      task({ status: 'blocked', statusDetail: 'out_of_quota' }),
    ]);
    expect(h.headline).toMatch(/quota/i);
  });

  // Rejected session creation (401/403) is a credentials problem, not task noise.
  it('flags an auth failure as an error', () => {
    const h = computeHealth([task({ status: 'failed', error: 'Devin API -> 403: forbidden' })]);
    expect(h.level).toBe('error');
  });

  // A healthy pipeline with live sessions reports operational, not alarmist.
  it('reports operational when sessions are running', () => {
    const h = computeHealth([task({ status: 'running' }), task({ status: 'completed' })]);
    expect(h.level).toBe('ok');
  });

  it('is idle and ok with no tasks', () => {
    expect(computeHealth([]).level).toBe('ok');
  });
});
