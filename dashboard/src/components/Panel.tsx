import { useState, type ReactNode } from 'react';
import { Modal } from './Modal';

interface PanelProps {
  title: string;
  subtitle?: ReactNode;
  /** Extra header content, e.g. a control or a count. */
  actions?: ReactNode;
  /** When true, an expand button opens the panel content in a large modal. */
  expandable?: boolean;
  children: ReactNode;
}

/**
 * Card wrapper for a dashboard section: title bar, optional header actions,
 * and an optional expand-to-large-view button. Keeps every panel consistent.
 */
export function Panel({ title, subtitle, actions, expandable, children }: PanelProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60">
      <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-2.5">
        <div>
          <div className="text-sm font-semibold text-zinc-200">{title}</div>
          {subtitle && <div className="mt-0.5 text-xs text-zinc-500">{subtitle}</div>}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          {expandable && (
            <button
              onClick={() => setExpanded(true)}
              className="rounded-md border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              title="Expand"
            >
              ⤢ Expand
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
      {expanded && (
        <Modal title={title} onClose={() => setExpanded(false)}>
          {children}
        </Modal>
      )}
    </div>
  );
}
