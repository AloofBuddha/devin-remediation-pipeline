/**
 * Orchestrator entry point. Wires the store, clients, schedulers and HTTP API,
 * then runs an immediate scan so a fresh start picks up any existing issues.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { registerApi } from './api.js';
import { config } from './config.js';
import { DevinClient } from './devin.js';
import { DevinAnalyticsClient } from './devinAnalytics.js';
import { GitHubClient } from './github.js';
import { Orchestrator } from './orchestrator.js';
import { provisionDevinResources } from './provision.js';
import { refreshAnalytics, runScan, startSchedulers } from './scanner.js';
import { Store } from './store.js';
import { registerWebhook } from './webhook.js';

async function main(): Promise<void> {
  const store = new Store();
  const devin = new DevinClient();
  const analytics = new DevinAnalyticsClient();
  const github = new GitHubClient();
  const orchestrator = new Orchestrator(store, devin, github);

  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });

  // Capture the raw request body so the webhook can verify HMAC signatures.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = typeof body === 'string' ? body : body.toString();
    try {
      done(null, req.rawBody.length ? JSON.parse(req.rawBody) : {});
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  registerApi(app, orchestrator, github, store);
  registerWebhook(app, orchestrator, github, store);

  // Serve the built dashboard if present (single-container deployment). In dev
  // the dashboard runs on its own Vite server and proxies /api here instead.
  const here = dirname(fileURLToPath(import.meta.url));
  const dashboardDist = process.env.DASHBOARD_DIST ?? resolve(here, '../../dashboard/dist');
  if (existsSync(dashboardDist)) {
    await app.register(fastifyStatic, { root: dashboardDist });
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });
  if (existsSync(dashboardDist)) {
    store.log('info', `Serving dashboard from ${dashboardDist}`);
  }
  store.log('info', `Orchestrator listening on :${config.port} for ${config.github.repo}`);

  // Provision the Devin playbook + scheduled session before the first scan,
  // so dispatched sessions can attach the playbook.
  await provisionDevinResources(devin, store);

  startSchedulers(orchestrator, github, store, analytics);
  await Promise.all([
    runScan(orchestrator, github, store),
    refreshAnalytics(analytics, store),
  ]);
  await orchestrator.reconcilePullRequests();
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
