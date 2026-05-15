import { humanizeCron } from '../format';
import type { Overview } from '../types';
import { Panel } from './Panel';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-zinc-800/70 px-4 py-2.5 last:border-0 sm:flex-row sm:gap-4">
      <div className="w-48 shrink-0 text-sm text-zinc-500">{label}</div>
      <div className="min-w-0 flex-1 break-words text-sm text-zinc-200">{children}</div>
    </div>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-300">{children}</code>;
}

/** Non-live reference tab: how the pipeline is wired and what Devin resources it owns. */
export function ConfigurationTab({ data }: { data: Overview }) {
  const p = data.provisioned;
  return (
    <div className="space-y-3">
      <Panel
        title="Event triggers"
        subtitle="Three independent ways an issue enters the pipeline"
      >
        <Field label="Scheduled scan">
          Polls <Mono>{data.repo}</Mono> for issues labeled <Mono>{data.label}</Mono>{' '}
          <strong className="text-zinc-100">{humanizeCron(data.scanCron)}</strong>.
        </Field>
        <Field label="GitHub webhook">
          <Mono>POST /webhook/github</Mono> — real-time dispatch the moment an issue is opened
          or labeled. HMAC-verified.
        </Field>
        <Field label="Devin scheduled session">
          {p?.scheduleId ? (
            <>
              <strong className="text-zinc-100">{p.scheduleName}</strong> — a Devin-native
              recurring session ({humanizeCron(p.scheduleFrequency)}) that proactively audits the
              repo and files new issues. <Mono>{p.scheduleId}</Mono>
            </>
          ) : (
            'not provisioned'
          )}
        </Field>
      </Panel>

      <Panel title="Devin playbook" subtitle="Governed remediation template attached to every session">
        <Field label="Title">{p?.playbookTitle ?? '—'}</Field>
        <Field label="Macro">{p?.playbookMacro ? <Mono>{p.playbookMacro}</Mono> : '—'}</Field>
        <Field label="Playbook ID">{p?.playbookId ? <Mono>{p.playbookId}</Mono> : 'not provisioned'}</Field>
        <Field label="Purpose">
          Every remediation session is created with this <Mono>playbook_id</Mono>, so the
          procedure (branch naming, smallest-fix, tests, PR, structured output) is versioned in
          Devin rather than re-specified per request.
        </Field>
      </Panel>

      <Panel title="Pipeline settings">
        <Field label="Target repository">
          <a
            href={`https://github.com/${data.repo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:underline"
          >
            {data.repo}
          </a>
        </Field>
        <Field label="Remediation label">
          <Mono>{data.label}</Mono>
        </Field>
        <Field label="Scan schedule">
          <Mono>{data.scanCron}</Mono> — {humanizeCron(data.scanCron)}
        </Field>
        <Field label="Session polling">Every 20s, plus a GitHub PR reconcile pass</Field>
        <Field label="Devin analytics refresh">Every 60s</Field>
      </Panel>
    </div>
  );
}
