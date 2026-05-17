/**
 * Client-side demo simulation, activated by `?demo=true`.
 *
 * The real pipeline, with its issues already remediated, is a static board —
 * which hides the dashboard's actual value as a *live operations view*. The
 * demo engine animates a synthetic fleet: issues are discovered, Devin sessions
 * move through their lifecycle, PRs open, ACUs accumulate, and the activity log
 * streams — so a viewer can watch the dashboard work. It is entirely in the
 * browser; it never touches the orchestrator.
 */
import type {
  DevinAnalytics,
  Metrics,
  Overview,
  PipelineEvent,
  PipelineHealth,
  ProvisionedResources,
  RemediationTask,
  TaskStatus,
  Trigger,
} from './types';

interface Phase {
  status: TaskStatus;
  ms: number;
}

interface Template {
  trigger: Trigger;
  title: string;
  acus: number;
  summary: string;
  /**
   * `normal` — runs straight through to a PR.
   * `blocked` — pauses for input mid-run, then resumes (exercises the banner).
   * `failed` — Devin investigates, cannot safely fix it, opens no PR.
   */
  kind: 'normal' | 'blocked' | 'failed';
}

/** Synthetic issues the demo "discovers" — realistic Superset maintenance work. */
const TEMPLATES: Template[] = [
  {
    trigger: 'scan',
    kind: 'normal',
    acus: 2.4,
    title: '[Security] Pin unpinned transitive dependency flagged by pip-audit',
    summary:
      'Pinned the flagged transitive dependency to its latest patched release and re-locked the dependency graph. pip-audit now reports no advisories and the production build resolves cleanly.',
  },
  {
    trigger: 'webhook',
    kind: 'normal',
    acus: 1.3,
    title: '[Code quality] Resolve ESLint no-unused-vars warnings in explore/',
    summary:
      'Removed the dead variables and imports ESLint flagged across superset-frontend/src/explore. eslint and the explore test suite both pass, with no behavior change.',
  },
  {
    trigger: 'webhook',
    kind: 'blocked',
    acus: 3.6,
    title: '[Bug] Diagnose and fix the flaky CI-only test in databases/api_test.py',
    summary:
      'Traced the flake to an unseeded ordering assumption in the databases API test. Made the query ordering deterministic and re-ran the test 50× without a failure. Devin paused once for confirmation and resumed after the proceed nudge.',
  },
  {
    trigger: 'scan',
    kind: 'normal',
    acus: 1.8,
    title: '[Dependency] Upgrade outdated @types/* dev dependencies',
    summary:
      'Bumped the outdated @types/* packages to versions matching their runtime libraries. The TypeScript build and type-check pass against the updated definitions.',
  },
  {
    trigger: 'webhook',
    kind: 'normal',
    acus: 2.9,
    title: '[Bug] Re-enable the skipped tests in Column.test.tsx',
    summary:
      'Re-enabled the disabled Column tests, fixed the two genuine assertion failures they surfaced, and confirmed the full Column suite is green.',
  },
  {
    trigger: 'scan',
    kind: 'blocked',
    acus: 3.1,
    title: '[Defect] Resolve the FIXME brush-state bug in parallel-coordinates',
    summary:
      'Fixed the parallel-coordinates brush losing its selection on re-render by lifting the brush extent into stable state. Verified the FIXME scenario by hand and with an added regression test.',
  },
  {
    // A genuinely hard issue — Devin investigates, spends real ACUs, and
    // honestly reports it cannot safely fix it rather than opening a bad PR.
    trigger: 'webhook',
    kind: 'failed',
    acus: 4.9,
    title: '[Bug] Intermittent result-cache corruption under concurrent dashboard loads',
    summary:
      'Could not fix — opened no PR. Reproduced the corruption only intermittently (~1 run in 40) and traced it to a race between the async query-result cache and concurrent chart fetches. A correct fix needs an invalidation/locking redesign across the caching layer with regression risk elsewhere — an architectural call for an engineer, not a safe autonomous change. Investigation notes and a flaky repro script were posted to the issue.',
  },
];

const QUEUE_MS = 2_500;

const NORMAL_PHASES: Phase[] = [
  { status: 'queued', ms: QUEUE_MS },
  { status: 'running', ms: 9_000 },
  { status: 'pr_open', ms: 5_500 },
  { status: 'completed', ms: Infinity },
];

const BLOCKED_PHASES: Phase[] = [
  { status: 'queued', ms: QUEUE_MS },
  { status: 'running', ms: 5_000 },
  { status: 'blocked', ms: 6_500 },
  { status: 'running', ms: 6_500 },
  { status: 'pr_open', ms: 5_000 },
  { status: 'completed', ms: Infinity },
];

/** A long investigation that ends without a PR — Devin reports it cannot fix it. */
const FAILED_PHASES: Phase[] = [
  { status: 'queued', ms: QUEUE_MS },
  { status: 'running', ms: 14_000 },
  { status: 'failed', ms: Infinity },
];

function phasesFor(kind: Template['kind']): Phase[] {
  if (kind === 'blocked') return BLOCKED_PHASES;
  if (kind === 'failed') return FAILED_PHASES;
  return NORMAL_PHASES;
}

/** Real Devin PRs on the fork, so PR links in the demo actually resolve. */
const REAL_PRS = [12, 11, 10, 9, 8, 4];
const REPO = 'AloofBuddha/superset';

const PROVISIONED: ProvisionedResources = {
  playbookId: 'pb_demo_remediation',
  playbookTitle: 'Remediate a labeled GitHub issue',
  playbookMacro: '!remediate-gh-issue',
  scheduleId: 'sch_demo_audit',
  scheduleName: 'Weekly proactive remediation audit',
  scheduleFrequency: '0 9 * * 1',
};

interface SimTask extends RemediationTask {
  _phases: Phase[];
  _phaseIdx: number;
  _finalAcus: number;
  _summary: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** ms from a task's creation to the start of phase index `k`. */
function phaseStartMs(phases: Phase[], k: number): number {
  let acc = 0;
  for (let i = 0; i < k; i++) acc += phases[i]!.ms;
  return acc;
}

/** Index of the phase a task is in `elapsed` ms after creation. */
function phaseIndexAt(phases: Phase[], elapsed: number): number {
  let acc = 0;
  for (let i = 0; i < phases.length; i++) {
    acc += phases[i]!.ms;
    if (elapsed < acc) return i;
  }
  return phases.length - 1;
}

export class DemoEngine {
  private tasks: SimTask[] = [];
  private events: PipelineEvent[] = [];
  private nextIssue = 30;
  private templateIdx = 0;
  private prIdx = 0;
  private lastSpawnAt = 0;
  private lastScanAt = Date.now();

  constructor() {
    // Seed a history so the board is populated from the first frame. The eight
    // offsets line up with the template cycle so the seventh — the `failed`
    // template — lands in completed history: the board shows one honest
    // failure (and a sub-100% success rate) from the very first frame.
    const offsets = [5.2 * 3.6e6, 3.6e6, 2.1e6, 58 * 60e3, 33 * 60e3, 14 * 60e3, 6 * 60e3, 9_000];
    for (const offset of offsets) this.spawn(Date.now() - offset);
    this.advanceAll(Date.now());
  }

  /** Advance the simulation; call on a short interval. */
  tick(now = Date.now()): void {
    this.advanceAll(now);
    const active = this.tasks.filter((t) => t.status !== 'completed' && t.status !== 'failed');
    if (active.length < 2 && now - this.lastSpawnAt > 3_500) {
      this.spawn(now);
      this.advanceAll(now);
    }
    this.trim();
  }

  /** "Run scan" in demo mode — discover a new issue right now. */
  scanNow(now = Date.now()): void {
    this.lastScanAt = now;
    this.spawn(now);
    this.advanceAll(now);
    this.trim();
  }

  /** Keep the board and log bounded over a long-running demo. */
  private trim(): void {
    if (this.tasks.length > 12) {
      this.tasks = [...this.tasks].sort((a, b) => a.createdAt - b.createdAt).slice(-12);
    }
    if (this.events.length > 200) {
      this.events = [...this.events].sort((a, b) => b.ts - a.ts).slice(0, 200);
    }
  }

  snapshot(): Overview {
    const tasks = [...this.tasks].sort((a, b) => b.createdAt - a.createdAt);
    const events = [...this.events].sort((a, b) => b.ts - a.ts).slice(0, 60);
    return {
      repo: REPO,
      label: 'devin-remediate',
      scanCron: '*/2 * * * *',
      lastScanAt: this.lastScanAt,
      health: computeHealth(tasks),
      metrics: computeMetrics(tasks),
      devinAnalytics: this.analytics(tasks),
      provisioned: PROVISIONED,
      tasks,
      events,
    };
  }

  private spawn(createdAt: number): void {
    const template = TEMPLATES[this.templateIdx % TEMPLATES.length]!;
    this.templateIdx++;
    const num = this.nextIssue++;
    const phases = phasesFor(template.kind);
    const task: SimTask = {
      id: `${REPO}#${num}`,
      issueNumber: num,
      issueTitle: template.title,
      issueUrl: `https://github.com/${REPO}/issues/${num}`,
      repo: REPO,
      trigger: template.trigger,
      status: 'queued',
      acusConsumed: 0,
      createdAt,
      updatedAt: createdAt,
      _phases: phases,
      _phaseIdx: 0,
      _finalAcus: template.acus,
      _summary: template.summary,
    };
    this.tasks.push(task);
    this.lastSpawnAt = createdAt;
    this.lastScanAt = createdAt;
    this.emit('info', `Queued issue #${num} "${template.title}" via ${template.trigger}`, createdAt, task.id);
  }

  private advanceAll(now: number): void {
    for (const task of this.tasks) this.advance(task, now);
  }

  private advance(task: SimTask, now: number): void {
    const elapsed = now - task.createdAt;
    const target = phaseIndexAt(task._phases, elapsed);
    while (task._phaseIdx < target) {
      task._phaseIdx++;
      const phase = task._phases[task._phaseIdx]!;
      const ts = task.createdAt + phaseStartMs(task._phases, task._phaseIdx);
      this.applyTransition(task, phase.status, ts);
    }
    task.status = task._phases[task._phaseIdx]!.status;
    task.acusConsumed = this.acuAt(task, elapsed);
    task.updatedAt = now;
  }

  private applyTransition(task: SimTask, status: TaskStatus, ts: number): void {
    const num = task.issueNumber;
    if (status === 'running') {
      if (!task.devinSessionId) {
        task.devinSessionId = `demo-${num}`;
        task.devinSessionUrl = `https://app.devin.ai/sessions/demo-${num}`;
        task.dispatchedAt = ts;
        task.devinStatus = 'running';
        this.emit('success', `Devin session created for #${num} — ${task.devinSessionUrl}`, ts, task.id);
      } else {
        task.devinStatus = 'running';
        task.statusDetail = undefined;
        this.emit('info', `Devin resumed #${num} after a proceed nudge`, ts, task.id);
      }
    } else if (status === 'blocked') {
      task.devinStatus = 'suspended';
      task.statusDetail = 'waiting_for_user';
      task.nudgedAt = ts;
      this.emit('warn', `Devin paused on #${num} for input — sent a proceed nudge`, ts, task.id);
    } else if (status === 'pr_open') {
      task.prUrl = `https://github.com/${REPO}/pull/${this.nextPr()}`;
      task.devinStatus = 'running';
      this.emit('success', `Pull request opened for #${num} — ${task.prUrl}`, ts, task.id);
    } else if (status === 'completed') {
      task.completedAt = ts;
      task.devinStatus = 'finished';
      task.summary = task._summary;
      this.emit('success', `Remediation complete for #${num} — fixed (${task._finalAcus} ACUs)`, ts, task.id);
    } else if (status === 'failed') {
      task.completedAt = ts;
      task.devinStatus = 'finished';
      task.summary = task._summary;
      this.emit(
        'error',
        `Remediation failed for #${num} — could_not_fix, no PR (${task._finalAcus} ACUs spent)`,
        ts,
        task.id,
      );
    }
  }

  /** ACUs accrue only while Devin is working — not while queued or paused. */
  private acuAt(task: SimTask, elapsed: number): number {
    let workedMs = 0;
    let totalWorkMs = 0;
    let acc = 0;
    for (const phase of task._phases) {
      const phaseMs = Number.isFinite(phase.ms) ? phase.ms : 0;
      if (phase.status === 'running' || phase.status === 'pr_open') {
        totalWorkMs += phaseMs;
        workedMs += Math.min(phaseMs, Math.max(0, elapsed - acc));
      }
      acc += phaseMs;
    }
    if (totalWorkMs === 0) return 0;
    return round1(task._finalAcus * Math.min(1, workedMs / totalWorkMs));
  }

  private nextPr(): number {
    const pr = REAL_PRS[this.prIdx % REAL_PRS.length]!;
    this.prIdx++;
    return pr;
  }

  private emit(level: PipelineEvent['level'], message: string, ts: number, taskId: string): void {
    this.events.push({ ts, level, message, taskId });
  }

  /** Representative Devin first-party analytics; ACU totals track the live run. */
  private analytics(tasks: SimTask[]): DevinAnalytics {
    const completed = tasks.filter((t) => t.status === 'completed');
    const liveAcus = completed.reduce((s, t) => s + t.acusConsumed, 0);
    const total_acus = round1(41.6 + liveAcus);
    const sessions = 22 + tasks.length;
    const now = Date.now();
    const day = 86_400_000;
    const daily = [3.2, 4.1, 2.8, 5.0, 3.6, 4.4, 2.1, 5.3, 3.9, 4.7, 3.0, 5.8, 4.2, 6.1];
    return {
      windowDays: 30,
      fetchedAt: now,
      errors: [],
      usage: { sessions_count: sessions, searches_count: 11, prs_created_count: 19, prs_merged_count: 13 },
      sessions: {
        sessions_created_count: sessions,
        sessions_created_by_size: { xs: 9, s: 11, m: 3, l: 1, xl: 0 },
        sessions_created_by_origin: { webapp: 3, slack: 2, teams: 0, api: sessions - 6, linear: 0, jira: 1, automation: 0, desktop: 0 },
        sessions_created_with_playbook_count: sessions - 3,
        sessions_created_with_search_count: 11,
        sessions_with_merged_prs_count: 13,
        avg_acus_per_session: round1(total_acus / sessions),
      },
      prs: { prs_created_count: 19, prs_opened_count: 6, prs_merged_count: 13, prs_closed_count: 0 },
      consumption: {
        total_acus,
        consumption_by_date: daily.map((acus, i) => ({
          date: Math.floor((now - (daily.length - 1 - i) * day) / 1000),
          acus,
          acus_by_product: { sessions: acus },
        })),
      },
    };
  }
}

function computeHealth(tasks: RemediationTask[]): PipelineHealth {
  if (tasks.length === 0) {
    return { level: 'ok', headline: 'Idle', detail: 'No remediation tasks yet.' };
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
    return { level: 'warn', headline: `${failed} task(s) failed`, detail: 'These need a closer look.' };
  }
  const running = tasks.filter((t) => t.status === 'running' || t.status === 'pr_open').length;
  return {
    level: 'ok',
    headline: 'Operational',
    detail: running > 0 ? `${running} session(s) actively working.` : 'All tasks complete.',
  };
}

function computeMetrics(tasks: RemediationTask[]): Metrics {
  const byStatus: Metrics['byStatus'] = {
    queued: 0,
    running: 0,
    pr_open: 0,
    completed: 0,
    failed: 0,
    blocked: 0,
  };
  for (const t of tasks) byStatus[t.status]++;
  const terminal = byStatus.completed + byStatus.failed;

  const prDurations = tasks
    .filter((t) => t.prUrl && t.dispatchedAt)
    .map((t) => (t.completedAt ?? t.updatedAt) - t.dispatchedAt!);
  const avgTimeToPrMs = prDurations.length
    ? prDurations.reduce((a, b) => a + b, 0) / prDurations.length
    : null;

  const now = Date.now();
  const hourMs = 3_600_000;
  const throughput = [];
  for (let i = 23; i >= 0; i--) {
    const start = now - i * hourMs;
    throughput.push({
      hour: new Date(start).toISOString().slice(11, 13) + ':00',
      count: tasks.filter((t) => t.createdAt >= start - hourMs && t.createdAt < start).length,
    });
  }

  return {
    total: tasks.length,
    byStatus,
    successRate: terminal ? byStatus.completed / terminal : null,
    avgTimeToPrMs,
    totalAcusConsumed: round1(tasks.reduce((s, t) => s + t.acusConsumed, 0)),
    prsOpened: tasks.filter((t) => t.prUrl).length,
    throughput,
  };
}
