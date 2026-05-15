/** Mirrors the orchestrator's /api/overview response shape. */

export type TaskStatus =
  | 'queued'
  | 'running'
  | 'pr_open'
  | 'completed'
  | 'failed'
  | 'blocked';

export type Trigger = 'scan' | 'webhook' | 'manual';

export interface RemediationTask {
  id: string;
  issueNumber: number;
  issueTitle: string;
  issueUrl: string;
  repo: string;
  trigger: Trigger;
  status: TaskStatus;
  devinSessionId?: string;
  devinSessionUrl?: string;
  devinStatus?: string;
  statusDetail?: string;
  nudgedAt?: number;
  prUrl?: string;
  acusConsumed: number;
  summary?: string;
  error?: string;
  createdAt: number;
  dispatchedAt?: number;
  completedAt?: number;
  updatedAt: number;
}

export interface PipelineEvent {
  ts: number;
  level: 'info' | 'success' | 'warn' | 'error';
  taskId?: string;
  message: string;
}

export interface Metrics {
  total: number;
  byStatus: Record<TaskStatus, number>;
  successRate: number | null;
  avgTimeToPrMs: number | null;
  totalAcusConsumed: number;
  prsOpened: number;
  throughput: { hour: string; count: number }[];
}

export interface PipelineHealth {
  level: 'ok' | 'warn' | 'error';
  headline: string;
  detail?: string;
}

/** Analytics pulled directly from Devin's v3 metrics + consumption APIs. */
export interface DevinAnalytics {
  windowDays: number;
  fetchedAt: number;
  errors: string[];
  usage: {
    sessions_count: number;
    searches_count: number;
    prs_created_count: number;
    prs_merged_count: number;
  } | null;
  sessions: {
    sessions_created_count: number;
    sessions_created_by_size: Record<string, number>;
    sessions_created_by_origin: Record<string, number>;
    sessions_created_with_playbook_count: number;
    sessions_created_with_search_count: number;
    sessions_with_merged_prs_count: number;
    avg_acus_per_session: number;
  } | null;
  prs: {
    prs_created_count: number;
    prs_opened_count: number;
    prs_merged_count: number;
    prs_closed_count: number;
  } | null;
  consumption: {
    total_acus: number;
    consumption_by_date: { date: number; acus: number; acus_by_product: Record<string, number | null> }[];
  } | null;
}

export interface ProvisionedResources {
  playbookId: string | null;
  playbookTitle: string;
  playbookMacro: string;
  scheduleId: string | null;
  scheduleName: string;
  scheduleFrequency: string;
}

export interface Overview {
  repo: string;
  label: string;
  scanCron: string;
  lastScanAt: number | null;
  health: PipelineHealth;
  metrics: Metrics;
  devinAnalytics: DevinAnalytics | null;
  provisioned: ProvisionedResources | null;
  tasks: RemediationTask[];
  events: PipelineEvent[];
}
