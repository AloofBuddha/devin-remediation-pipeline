/**
 * Real-time trigger: a GitHub `issues` webhook. When an issue is opened or gets
 * the remediation label, dispatch it immediately instead of waiting for the
 * next scan. Payloads are verified with the configured HMAC secret.
 */
import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from './config.js';
import type { GitHubClient } from './github.js';
import type { Orchestrator } from './orchestrator.js';
import type { Store } from './store.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Raw request body, captured by the content-type parser for HMAC checks. */
    rawBody?: string;
  }
}

interface IssuesEvent {
  action: string;
  issue?: { number: number; labels?: { name: string }[] };
  label?: { name: string };
}

/** Verify the `x-hub-signature-256` header. No secret configured => skip (dev). */
function verifySignature(req: FastifyRequest, secret: string): boolean {
  if (!secret) return true;
  const sig = req.headers['x-hub-signature-256'];
  if (typeof sig !== 'string' || !req.rawBody) return false;
  const digest = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');
  const expected = `sha256=${digest}`;
  return (
    sig.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
  );
}

export function registerWebhook(
  app: FastifyInstance,
  orchestrator: Orchestrator,
  github: GitHubClient,
  store: Store,
): void {
  app.post('/webhook/github', async (req, reply) => {
    if (!verifySignature(req, config.github.webhookSecret)) {
      return reply.code(401).send({ error: 'invalid signature' });
    }
    if (req.headers['x-github-event'] !== 'issues') {
      return reply.send({ ignored: `event ${req.headers['x-github-event']}` });
    }

    const payload = req.body as IssuesEvent;
    const labelMatches =
      (payload.issue?.labels ?? []).some((l) => l.name === config.github.label) ||
      payload.label?.name === config.github.label;
    if (!['opened', 'labeled', 'reopened'].includes(payload.action) || !labelMatches) {
      return reply.send({ ignored: `action=${payload.action} labelMatch=${labelMatches}` });
    }
    if (!payload.issue) return reply.send({ ignored: 'no issue in payload' });

    store.log('info', `Webhook: issue #${payload.issue.number} (${payload.action})`);
    const issue = await github.getIssue(payload.issue.number);
    const task = await orchestrator.dispatch(issue, 'webhook');
    return reply.send({ dispatched: Boolean(task), task: task?.id ?? null });
  });
}
