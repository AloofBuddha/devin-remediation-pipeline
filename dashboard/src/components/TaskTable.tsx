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

function TaskRow({ task, onOpen }: { task: RemediationTask; onOpen: () => void }) {
  const reason = task.status === 'completed' ? null : describeDetail(task.statusDetail);
  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer border-t border-zinc-800/80 align-top hover:bg-zinc-800/40"
    >
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <ExternalLink href={task.issueUrl}>#{task.issueNumber}</ExternalLink>
          <TriggerTag trigger={task.trigger} />
        </div>
        <div className="mt-1 max-w-md text-zinc-200">{task.issueTitle}</div>
        {task.summary && (
          <div className="mt-1 max-w-md text-xs leading-relaxed text-zinc-500">{task.summary}</div>
        )}
        {task.error && (
          <div className="mt-1 max-w-md text-xs leading-relaxed text-red-400/80">{task.error}</div>
        )}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={task.status} />
        {reason && (
          <div className="mt-1 max-w-[15rem] text-xs leading-snug text-zinc-500">{reason}</div>
        )}
      </td>
      <td className="px-4 py-3 text-zinc-400">
        {task.devinSessionUrl ? (
          <ExternalLink href={task.devinSessionUrl}>Session ↗</ExternalLink>
        ) : (
          <span className="text-zinc-600">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        {task.prUrl ? (
          <ExternalLink href={task.prUrl}>Pull request ↗</ExternalLink>
        ) : (
          <span className="text-zinc-600">—</span>
        )}
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-zinc-300">
        {task.acusConsumed.toFixed(1)}
      </td>
      <td className="px-4 py-3 text-right text-xs text-zinc-500">{timeAgo(task.createdAt)}</td>
    </tr>
  );
}

export function TaskTable({ tasks }: { tasks: RemediationTask[] }) {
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
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-2 font-medium">Issue</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Devin</th>
              <th className="px-4 py-2 font-medium">Output</th>
              <th className="px-4 py-2 text-right font-medium">ACUs</th>
              <th className="px-4 py-2 text-right font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={() => setSelectedId(t.id)} />
            ))}
          </tbody>
        </table>
      </div>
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
