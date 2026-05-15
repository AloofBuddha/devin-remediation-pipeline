/**
 * Idempotent provisioning of Devin-native resources the pipeline depends on:
 *  - a governed remediation **playbook** (reusable procedure, versioned in Devin)
 *  - a recurring **scheduled session** (Devin does proactive triage on its own)
 *
 * Run once at startup. Both are looked up before creating, so restarts reuse
 * the existing resources rather than piling up duplicates.
 */
import { config } from './config.js';
import type { DevinClient } from './devin.js';
import type { Store } from './store.js';

export interface ProvisionedResources {
  playbookId: string | null;
  playbookTitle: string;
  playbookMacro: string;
  scheduleId: string | null;
  scheduleName: string;
  scheduleFrequency: string;
}

const PLAYBOOK_MACRO = '!remediate-gh-issue';
const PLAYBOOK_TITLE = 'Remediate a labeled GitHub issue';
const SCHEDULE_NAME = 'Weekly proactive remediation audit';
/** Mondays 09:00 — recurring, but won't surprise-fire during a demo window. */
const SCHEDULE_FREQUENCY = '0 9 * * 1';

/** The governed procedure every remediation session follows. */
const PLAYBOOK_BODY = `# Remediation procedure

You are an autonomous remediation engineer. A GitHub issue will be provided.
Follow this procedure exactly for every remediation:

1. Clone the target repository and create a branch named
   \`devin/remediate-issue-<issue-number>\`.
2. Reproduce or confirm the problem described in the issue before changing code.
3. Implement the smallest correct change that fully resolves the issue. Do not
   make unrelated changes.
4. Follow the repository's existing conventions, style, and tooling.
5. Run the tests and linters relevant to your change; make sure they pass.
6. Open a pull request against the default branch. The PR description must
   include "Fixes #<issue-number>" and explain what changed and why. Do not
   merge the pull request.
7. Return the required structured output describing the outcome
   (\`fixed\` / \`partial\` / \`could_not_fix\`, a summary, and the PR URL).`;

/** Prompt for the recurring proactive-audit scheduled session. */
function auditPrompt(): string {
  return [
    `Perform a proactive maintenance audit of the repository`,
    `https://github.com/${config.github.repo}.`,
    ``,
    `Look for newly introduced dependency vulnerabilities, outdated dependencies,`,
    `and high-value TODO/FIXME comments worth addressing.`,
    ``,
    `For each distinct finding, open a GitHub issue in ${config.github.repo} with a`,
    `clear title, a description with acceptance criteria, and the`,
    `\`${config.github.label}\` label so the remediation pipeline picks it up.`,
    `Do not open duplicate issues for findings that already have an open issue.`,
  ].join('\n');
}

export async function provisionDevinResources(
  devin: DevinClient,
  store: Store,
): Promise<ProvisionedResources> {
  let playbookId: string | null = null;
  try {
    const existing = (await devin.listPlaybooks()).find(
      (p) => p.macro === PLAYBOOK_MACRO || p.title === PLAYBOOK_TITLE,
    );
    if (existing) {
      playbookId = existing.playbook_id;
      store.log('info', `Using existing Devin playbook (${playbookId})`);
    } else {
      const created = await devin.createPlaybook({
        title: PLAYBOOK_TITLE,
        body: PLAYBOOK_BODY,
        macro: PLAYBOOK_MACRO,
      });
      playbookId = created.playbook_id;
      store.log('success', `Created Devin playbook "${PLAYBOOK_TITLE}" (${playbookId})`);
    }
  } catch (err) {
    store.log('warn', `Playbook provisioning failed: ${err instanceof Error ? err.message : err}`);
  }

  let scheduleId: string | null = null;
  try {
    const existing = (await devin.listSchedules()).find((s) => s.name === SCHEDULE_NAME);
    if (existing) {
      scheduleId = existing.scheduled_session_id;
      store.log('info', `Using existing Devin scheduled session (${scheduleId})`);
    } else {
      const created = await devin.createSchedule({
        name: SCHEDULE_NAME,
        prompt: auditPrompt(),
        frequency: SCHEDULE_FREQUENCY,
        ...(playbookId ? { playbook_id: playbookId } : {}),
        tags: ['remediation-pipeline'],
      });
      scheduleId = created.scheduled_session_id;
      store.log('success', `Created Devin scheduled session "${SCHEDULE_NAME}" (${scheduleId})`);
    }
  } catch (err) {
    store.log('warn', `Schedule provisioning failed: ${err instanceof Error ? err.message : err}`);
  }

  const resources: ProvisionedResources = {
    playbookId,
    playbookTitle: PLAYBOOK_TITLE,
    playbookMacro: PLAYBOOK_MACRO,
    scheduleId,
    scheduleName: SCHEDULE_NAME,
    scheduleFrequency: SCHEDULE_FREQUENCY,
  };
  store.setProvisioned(resources);
  return resources;
}
