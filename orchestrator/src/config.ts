/** Loads and validates environment configuration. Fails fast on bad config. */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

// The orchestrator runs from its own workspace dir; the .env lives at the repo
// root (two levels up, whether running from src/ or dist/). In Docker there is
// no .env file and real environment variables are used instead.
const here = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(here, '../../.env') });

const schema = z.object({
  DEVIN_API_KEY: z.string().min(1, 'DEVIN_API_KEY is required'),
  DEVIN_ORG_ID: z.string().min(1, 'DEVIN_ORG_ID is required'),
  DEVIN_API_BASE: z.string().url().default('https://api.devin.ai'),
  DEVIN_MAX_ACU_LIMIT: z.coerce.number().int().positive().optional(),

  GITHUB_TOKEN: z.string().min(1, 'GITHUB_TOKEN is required'),
  GITHUB_REPO: z.string().regex(/^[^/]+\/[^/]+$/, 'GITHUB_REPO must be owner/repo'),
  REMEDIATE_LABEL: z.string().default('devin-remediate'),
  GITHUB_WEBHOOK_SECRET: z.string().default(''),

  SCAN_CRON: z.string().default('*/2 * * * *'),
  ORCHESTRATOR_PORT: z.coerce.number().int().default(8787),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  console.error(`Invalid configuration:\n${issues.join('\n')}`);
  process.exit(1);
}

const env = parsed.data;
const [repoOwner, repoName] = env.GITHUB_REPO.split('/') as [string, string];

export const config = {
  devin: {
    apiKey: env.DEVIN_API_KEY,
    orgId: env.DEVIN_ORG_ID,
    apiBase: env.DEVIN_API_BASE,
    maxAcuLimit: env.DEVIN_MAX_ACU_LIMIT,
  },
  github: {
    token: env.GITHUB_TOKEN,
    repo: env.GITHUB_REPO,
    owner: repoOwner,
    name: repoName,
    label: env.REMEDIATE_LABEL,
    webhookSecret: env.GITHUB_WEBHOOK_SECRET,
  },
  scanCron: env.SCAN_CRON,
  port: env.ORCHESTRATOR_PORT,
} as const;
