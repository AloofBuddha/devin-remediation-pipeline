/** Thin client for the Devin v3 API (https://docs.devin.ai/api-reference/v3). */
import { config } from './config.js';

/** Subset of the v3 SessionResponse we rely on. */
export interface DevinSession {
  session_id: string;
  url: string;
  status: string;
  status_detail?: string | null;
  acus_consumed: number;
  pull_requests: { url: string }[];
  structured_output: unknown;
  title?: string | null;
  tags?: string[];
}

export interface CreateSessionParams {
  prompt: string;
  title: string;
  tags: string[];
  /** JSON Schema (Draft 7) describing the result we want back from Devin. */
  structuredOutputSchema?: Record<string, unknown>;
  /** Attach a governed remediation playbook to the session. */
  playbookId?: string;
}

export interface DevinPlaybook {
  playbook_id: string;
  title: string;
  body: string;
  macro: string | null;
}

export interface DevinSchedule {
  scheduled_session_id: string;
  name: string;
  frequency?: string | null;
  enabled: boolean;
  playbook_id?: string | null;
  last_executed_at?: number | null;
}

interface Paginated<T> {
  items: T[];
}

export class DevinClient {
  private readonly base = `${config.devin.apiBase}/v3/organizations/${config.devin.orgId}`;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.devin.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Devin API ${method} ${path} -> ${res.status}: ${text}`);
    }
    return (await res.json()) as T;
  }

  /** Create a new Devin session to work on a task. */
  async createSession(params: CreateSessionParams): Promise<DevinSession> {
    return this.request<DevinSession>('POST', '/sessions', {
      prompt: params.prompt,
      title: params.title,
      tags: params.tags,
      // The pipeline is autonomous — Devin should not pause for approval.
      bypass_approval: true,
      ...(params.playbookId ? { playbook_id: params.playbookId } : {}),
      ...(config.devin.maxAcuLimit ? { max_acu_limit: config.devin.maxAcuLimit } : {}),
      ...(params.structuredOutputSchema
        ? {
            structured_output_schema: params.structuredOutputSchema,
            structured_output_required: true,
          }
        : {}),
    });
  }

  /** Retrieve current status and output for a session. */
  async getSession(sessionId: string): Promise<DevinSession> {
    return this.request<DevinSession>('GET', `/sessions/${sessionId}`);
  }

  /** Send a follow-up message to a session (e.g. to un-block a paused one). */
  async sendMessage(sessionId: string, message: string): Promise<void> {
    await this.request('POST', `/sessions/${sessionId}/messages`, { message });
  }

  async listPlaybooks(): Promise<DevinPlaybook[]> {
    const res = await this.request<Paginated<DevinPlaybook>>('GET', '/playbooks');
    return res.items;
  }

  /** Create a reusable, governed remediation playbook. */
  async createPlaybook(input: { title: string; body: string; macro?: string }): Promise<DevinPlaybook> {
    return this.request<DevinPlaybook>('POST', '/playbooks', input);
  }

  async listSchedules(): Promise<DevinSchedule[]> {
    const res = await this.request<Paginated<DevinSchedule>>('GET', '/schedules');
    return res.items;
  }

  /** Register a recurring Devin-native scheduled session. */
  async createSchedule(input: {
    name: string;
    prompt: string;
    frequency: string;
    playbook_id?: string;
    tags?: string[];
  }): Promise<DevinSchedule> {
    return this.request<DevinSchedule>('POST', '/schedules', {
      ...input,
      schedule_type: 'recurring',
      agent: 'devin',
      notify_on: 'failure',
    });
  }
}
