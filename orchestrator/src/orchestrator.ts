/**
 * The pipeline brain. Turns a GitHub issue into a managed Devin session and
 * keeps the RemediationTask in sync with what Devin reports.
 */
import { DevinClient, type DevinSession } from './devin.js';
import type { GitHubClient, RemediationIssue } from './github.js';
import type { Store } from './store.js';
import { config } from './config.js';
import { deriveStatus, parseOutput } from './status.js';
import type { RemediationTask, Trigger } from './types.js';

/** JSON Schema we ask Devin to fill in, so outcomes are machine-readable. */
const REMEDIATION_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    outcome: { type: 'string', enum: ['fixed', 'partial', 'could_not_fix'] },
    summary: { type: 'string', description: 'One-paragraph summary of what was done.' },
    pr_url: { type: 'string', description: 'URL of the pull request, if one was opened.' },
    changes: { type: 'array', items: { type: 'string' } },
  },
  required: ['outcome', 'summary'],
};

export class Orchestrator {
  constructor(
    private readonly store: Store,
    private readonly devin: DevinClient,
    private readonly github: GitHubClient,
  ) {}

  /**
   * Create and manage a Devin session for an issue. Idempotent: an issue that
   * already has a task is skipped, so the scanner can run as often as it likes.
   */
  async dispatch(issue: RemediationIssue, trigger: Trigger): Promise<RemediationTask | null> {
    const id = `${config.github.repo}#${issue.number}`;
    if (this.store.getTask(id)) return null; // already in the pipeline

    const now = Date.now();
    const task: RemediationTask = {
      id,
      issueNumber: issue.number,
      issueTitle: issue.title,
      issueUrl: issue.url,
      repo: config.github.repo,
      trigger,
      status: 'queued',
      acusConsumed: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.store.upsertTask(task);
    this.store.log('info', `Queued issue #${issue.number} "${issue.title}" via ${trigger}`, id);

    try {
      const session = await this.devin.createSession({
        prompt: buildPrompt(issue),
        title: `Remediate ${config.github.repo}#${issue.number}: ${issue.title}`,
        tags: ['remediation-pipeline', `issue-${issue.number}`],
        structuredOutputSchema: REMEDIATION_SCHEMA,
        playbookId: this.store.getProvisioned()?.playbookId ?? undefined,
      });
      // Derive status from the create response — a session can come back
      // already suspended (e.g. out_of_quota) rather than running.
      const output = parseOutput(session.structured_output);
      const prUrl = session.pull_requests[0]?.url ?? output?.pr_url;
      task.devinSessionId = session.session_id;
      task.devinSessionUrl = session.url;
      task.devinStatus = session.status;
      task.statusDetail = session.status_detail ?? undefined;
      task.acusConsumed = session.acus_consumed ?? 0;
      if (prUrl) task.prUrl = prUrl;
      task.status = deriveStatus(session, output, Boolean(prUrl));
      task.dispatchedAt = Date.now();
      this.store.upsertTask(task);
      this.store.log('success', `Devin session created: ${session.url}`, id);
      await this.safeComment(
        issue.number,
        `🤖 **Devin Remediation Pipeline** picked up this issue (trigger: \`${trigger}\`).\n\n` +
          `Devin is now working on a fix — [follow the session live](${session.url}).`,
      );
    } catch (err) {
      task.status = 'failed';
      task.error = err instanceof Error ? err.message : String(err);
      task.completedAt = Date.now();
      this.store.upsertTask(task);
      this.store.log('error', `Failed to create Devin session: ${task.error}`, id);
    }
    return task;
  }

  /**
   * Drop an issue's existing task and dispatch a fresh Devin session for it.
   * Used to retry a remediation that failed or finished without a pull request.
   */
  async redispatch(issueNumber: number): Promise<RemediationTask | null> {
    this.store.deleteTask(`${config.github.repo}#${issueNumber}`);
    let issue: RemediationIssue;
    try {
      issue = await this.github.getIssue(issueNumber);
    } catch (err) {
      this.store.log(
        'error',
        `Retry failed to load issue #${issueNumber}: ${err instanceof Error ? err.message : err}`,
      );
      return null;
    }
    return this.dispatch(issue, 'manual');
  }

  /** Poll every active session and reconcile task state with Devin. */
  async pollActive(): Promise<void> {
    for (const task of this.store.activeTasks()) {
      if (!task.devinSessionId) continue;
      try {
        const session = await this.devin.getSession(task.devinSessionId);
        await this.reconcile(task, session);
      } catch (err) {
        this.store.log(
          'warn',
          `Poll failed for ${task.id}: ${err instanceof Error ? err.message : String(err)}`,
          task.id,
        );
      }
    }
  }

  /**
   * Correlate GitHub pull requests on `devin/remediate-issue-*` branches back
   * to their tasks. Runs alongside session polling so a PR is surfaced even
   * when Devin's session API does not list it.
   */
  async reconcilePullRequests(): Promise<void> {
    let prs;
    try {
      prs = await this.github.listRemediationPRs();
    } catch (err) {
      this.store.log('warn', `PR scan failed: ${err instanceof Error ? err.message : err}`);
      return;
    }
    for (const pr of prs) {
      const task = this.store.getTask(`${config.github.repo}#${pr.issueNumber}`);
      if (!task) continue;

      const isNewPr = !task.prUrl;
      if (isNewPr) task.prUrl = pr.url;
      if (pr.merged && task.status !== 'completed') {
        task.status = 'completed';
        task.completedAt = task.completedAt ?? Date.now();
      } else if (isNewPr && task.status !== 'completed') {
        // A PR landing supersedes any earlier running/failed/blocked state.
        task.status = 'pr_open';
      }
      if (isNewPr || pr.merged) {
        this.store.upsertTask(task);
      }
      if (isNewPr) {
        this.store.log('success', `Linked pull request ${pr.url}`, task.id);
        await this.safeComment(task.issueNumber, `✅ Devin opened a pull request: ${pr.url}`);
      }
    }
  }

  /** Apply a fresh Devin session snapshot to a task, emitting comments on transitions. */
  private async reconcile(task: RemediationTask, session: DevinSession): Promise<void> {
    const prevStatus = task.status;
    const hadPr = Boolean(task.prUrl);

    const output = parseOutput(session.structured_output);
    const prUrl = session.pull_requests[0]?.url ?? output?.pr_url ?? task.prUrl;

    task.devinStatus = session.status;
    task.statusDetail = session.status_detail ?? undefined;
    task.acusConsumed = session.acus_consumed ?? task.acusConsumed;
    if (prUrl) task.prUrl = prUrl;
    if (output?.summary) task.summary = output.summary;
    task.status = deriveStatus(session, output, Boolean(prUrl));
    if (task.status === 'completed' || task.status === 'failed') {
      task.completedAt = task.completedAt ?? Date.now();
    }
    this.store.upsertTask(task);

    // Resilience: if Devin pauses for input despite bypass_approval, send one
    // "proceed" nudge so the pipeline stays autonomous. Nudged at most once.
    if (session.status_detail === 'waiting_for_user' && !task.nudgedAt) {
      task.nudgedAt = Date.now();
      this.store.upsertTask(task);
      try {
        await this.devin.sendMessage(
          session.session_id,
          'Proceed autonomously — do not wait for confirmation. If the pull ' +
            'request is already open and the fix is complete, return the ' +
            'structured output and end the session now; manual testing is the ' +
            "reviewer's job, not yours. Otherwise, finish the remediation and " +
            'open the pull request.',
        );
        this.store.log('info', 'Devin paused for input — sent a proceed nudge', task.id);
      } catch (err) {
        this.store.log(
          'warn',
          `Nudge failed: ${err instanceof Error ? err.message : String(err)}`,
          task.id,
        );
      }
    }

    if (prUrl && !hadPr) {
      this.store.log('success', `Pull request opened: ${prUrl}`, task.id);
      await this.safeComment(
        task.issueNumber,
        `✅ Devin opened a pull request: ${prUrl}`,
      );
    }
    if (task.status !== prevStatus && (task.status === 'completed' || task.status === 'failed')) {
      const verdict =
        task.status === 'completed'
          ? `🎉 **Remediation complete** — outcome: \`${output?.outcome ?? 'fixed'}\`.`
          : `⚠️ **Remediation failed.**`;
      this.store.log(
        task.status === 'completed' ? 'success' : 'error',
        `Task ${task.status} (${session.acus_consumed} ACUs)`,
        task.id,
      );
      await this.safeComment(
        task.issueNumber,
        `${verdict}\n\n${task.summary ?? task.error ?? ''}` +
          (task.prUrl ? `\n\nPull request: ${task.prUrl}` : ''),
      );
    }
  }

  /** Comment on an issue without letting a GitHub failure break the pipeline. */
  private async safeComment(issueNumber: number, body: string): Promise<void> {
    try {
      await this.github.commentOnIssue(issueNumber, body);
    } catch (err) {
      this.store.log(
        'warn',
        `Could not comment on issue #${issueNumber}: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}

function buildPrompt(issue: RemediationIssue): string {
  return [
    `You are an autonomous remediation engineer. Work on the repository`,
    `https://github.com/${config.github.repo} (base branch: master).`,
    ``,
    `Remediate this GitHub issue end to end:`,
    ``,
    `--- Issue #${issue.number}: ${issue.title} ---`,
    issue.body || '(no description provided)',
    `--- end issue ---`,
    ``,
    `Instructions:`,
    `1. Create a branch named devin/remediate-issue-${issue.number}.`,
    `2. Implement the smallest correct change that fully resolves the issue.`,
    `3. Follow the repository's existing conventions; avoid unrelated changes.`,
    `4. Run any tests or linters relevant to your change and make sure they pass.`,
    `5. Open a pull request against master. The description must include`,
    `   "Fixes #${issue.number}" and explain what changed and why. Do not merge it.`,
    `6. Once the pull request is open, return the structured output describing the`,
    `   outcome and end the session. Manual or visual testing in a running`,
    `   environment is the reviewer's job — do not pause to ask about it, and do`,
    `   not wait for any further confirmation.`,
  ].join('\n');
}
