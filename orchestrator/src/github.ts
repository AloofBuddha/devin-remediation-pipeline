/** GitHub client: reads remediation-labeled issues and posts status comments. */
import { Octokit } from '@octokit/rest';
import { config } from './config.js';

export interface RemediationIssue {
  number: number;
  title: string;
  url: string;
  body: string;
}

export interface RemediationPR {
  issueNumber: number;
  url: string;
  state: 'open' | 'closed';
  merged: boolean;
}

/** Branch convention Devin uses (set in the playbook): devin/remediate-issue-<N>. */
const REMEDIATION_BRANCH = /^devin\/remediate-issue-(\d+)$/;

export class GitHubClient {
  private readonly octokit = new Octokit({ auth: config.github.token });
  private readonly owner = config.github.owner;
  private readonly repo = config.github.name;

  /** Open issues carrying the remediation label (pull requests excluded). */
  async listRemediationIssues(): Promise<RemediationIssue[]> {
    const res = await this.octokit.issues.listForRepo({
      owner: this.owner,
      repo: this.repo,
      labels: config.github.label,
      state: 'open',
      per_page: 100,
    });
    return res.data
      .filter((issue) => !issue.pull_request)
      .map((issue) => ({
        number: issue.number,
        title: issue.title,
        url: issue.html_url,
        body: issue.body ?? '',
      }));
  }

  /** Fetch a single issue (used by the webhook path). */
  async getIssue(number: number): Promise<RemediationIssue> {
    const res = await this.octokit.issues.get({
      owner: this.owner,
      repo: this.repo,
      issue_number: number,
    });
    return {
      number: res.data.number,
      title: res.data.title,
      url: res.data.html_url,
      body: res.data.body ?? '',
    };
  }

  /**
   * Pull requests on Devin remediation branches, correlated back to their
   * issue number. This catches PRs the Devin session API does not surface
   * (e.g. opened by an earlier session for the same issue).
   */
  async listRemediationPRs(): Promise<RemediationPR[]> {
    const res = await this.octokit.pulls.list({
      owner: this.owner,
      repo: this.repo,
      state: 'all',
      per_page: 100,
    });
    const prs: RemediationPR[] = [];
    for (const pr of res.data) {
      const match = REMEDIATION_BRANCH.exec(pr.head.ref);
      if (!match) continue;
      prs.push({
        issueNumber: Number(match[1]),
        url: pr.html_url,
        state: pr.state as 'open' | 'closed',
        merged: Boolean(pr.merged_at),
      });
    }
    return prs;
  }

  /** Post a status update onto the issue — the human-visible audit trail. */
  async commentOnIssue(number: number, body: string): Promise<void> {
    await this.octokit.issues.createComment({
      owner: this.owner,
      repo: this.repo,
      issue_number: number,
      body,
    });
  }
}
