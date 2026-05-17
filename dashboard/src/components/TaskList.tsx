import { useState } from 'react';
import { describeDetail, timeAgo } from '../format';
import type { RemediationTask } from '../types';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';
import { TaskDetail } from './TaskDetail';

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="text-blue-400 hover:text-blue-300 hover:underline"
    >
      {children}
    </a>
  );
}

function TriggerTag({ trigger }: { trigger: RemediationTask['trigger'] }) {
  return (
    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
      {trigger}
    </span>
  );
}

/**
 * One issue = one card. The header carries the identity + every status signal
 * on a single line; the body shows Devin's remediation summary directly, so the
 * outcome is readable without opening the detail view.
 */
function TaskCard({ task, onOpen }: { task: RemediationTask; onOpen: () => void }) {
  const reason = task.status === 'completed' ? null : describeDetail(task.statusDetail);
  const working = task.status !== 'completed' && task.status !== 'failed';
  const body = task.summary ?? task.error ?? (working ? 'Devin is working on a fix…' : null);

  return (
    <li
      onClick={onOpen}
      className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 transition-colors hover:border-zinc-700 hover:bg-zinc-800/50"
    >
      <div className="flex items-center gap-2">
        <ExternalLink href={task.issueUrl}>#{task.issueNumber}</ExternalLink>
        <TriggerTag trigger={task.trigger} />
        <span className="min-w-0 flex-1 truncate font-medium text-zinc-100">
          {task.issueTitle}
        </span>
        <StatusBadge status={task.status} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
        {task.devinSessionUrl ? (
          <ExternalLink href={task.devinSessionUrl}>Session ↗</ExternalLink>
        ) : (
          <span className="text-zinc-600">no session</span>
        )}
        {task.prUrl ? (
          <ExternalLink href={task.prUrl}>PR ↗</ExternalLink>
        ) : (
          <span className="text-zinc-600">no PR</span>
        )}
        <span className="tabular-nums text-zinc-400">{task.acusConsumed.toFixed(1)} ACUs</span>
        <span>created {timeAgo(task.createdAt)}</span>
        {reason && <span className="text-amber-500/80">· {reason}</span>}
      </div>

      {body && (
        <p
          className={`mt-2 text-sm leading-relaxed ${
            task.error || task.status === 'failed'
              ? 'text-red-400/80'
              : task.summary
                ? 'text-zinc-400'
                : 'italic text-zinc-600'
          }`}
        >
          {body}
        </p>
      )}
    </li>
  );
}

/** The dashboard centerpiece — the live list of issue → session → PR remediations. */
export function TaskList({ tasks }: { tasks: RemediationTask[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = tasks.find((t) => t.id === selectedId) ?? null;

  if (tasks.length === 0) {
    return (
      <div className="px-4 py-10 text-center text-sm text-zinc-500">
        No tasks yet. Label an issue <code className="text-zinc-400">devin-remediate</code> or hit
        “Run scan”.
      </div>
    );
  }

  return (
    <>
      <ul className="max-h-[34rem] space-y-2 overflow-y-auto p-3">
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} onOpen={() => setSelectedId(t.id)} />
        ))}
      </ul>
      {selected && (
        <Modal
          title={`Task — ${selected.repo}#${selected.issueNumber}`}
          onClose={() => setSelectedId(null)}
        >
          <TaskDetail task={selected} />
        </Modal>
      )}
    </>
  );
}
