import { clockTime, describeDetail, duration } from '../format';
import type { RemediationTask } from '../types';
import { StatusBadge } from './StatusBadge';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 border-b border-zinc-800/70 py-2 text-sm last:border-0">
      <div className="w-40 shrink-0 text-zinc-500">{label}</div>
      <div className="min-w-0 flex-1 break-words text-zinc-200">{children}</div>
    </div>
  );
}

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-400 hover:text-blue-300 hover:underline"
    >
      {children}
    </a>
  );
}

/** Expanded detail view for a single remediation task. */
export function TaskDetail({ task }: { task: RemediationTask }) {
  const reason = describeDetail(task.statusDetail);
  const elapsed =
    task.dispatchedAt && (task.completedAt ?? task.updatedAt) - task.dispatchedAt;
  return (
    <div>
      <Row label="Status">
        <div className="flex items-center gap-2">
          <StatusBadge status={task.status} />
          {reason && <span className="text-xs text-zinc-500">{reason}</span>}
        </div>
      </Row>
      <Row label="GitHub issue">
        <Link href={task.issueUrl}>
          #{task.issueNumber} — {task.issueTitle}
        </Link>
      </Row>
      <Row label="Trigger">{task.trigger}</Row>
      <Row label="Devin session">
        {task.devinSessionUrl ? (
          <Link href={task.devinSessionUrl}>{task.devinSessionId}</Link>
        ) : (
          '—'
        )}
      </Row>
      <Row label="Devin status">
        {task.devinStatus ?? '—'}
        {task.statusDetail ? ` · ${task.statusDetail}` : ''}
      </Row>
      <Row label="Pull request">
        {task.prUrl ? <Link href={task.prUrl}>{task.prUrl}</Link> : 'not opened yet'}
      </Row>
      <Row label="ACUs consumed">{task.acusConsumed.toFixed(2)}</Row>
      {task.summary && <Row label="Devin summary">{task.summary}</Row>}
      {task.error && <Row label="Error">{task.error}</Row>}
      <Row label="Created">{clockTime(task.createdAt)}</Row>
      {task.dispatchedAt && <Row label="Dispatched">{clockTime(task.dispatchedAt)}</Row>}
      {task.nudgedAt && <Row label="Proceed nudge sent">{clockTime(task.nudgedAt)}</Row>}
      {task.completedAt && <Row label="Completed">{clockTime(task.completedAt)}</Row>}
      {elapsed ? <Row label="Elapsed">{duration(elapsed)}</Row> : null}
    </div>
  );
}
