# Devin Remediation Pipeline

An event-driven automation that turns labeled GitHub issues into autonomously
remediated pull requests using the [Devin API](https://docs.devin.ai/api-reference/v3).

Label an issue `devin-remediate` → the pipeline opens a Devin session (governed
by a Devin playbook) → Devin investigates the repo, implements a fix, and opens
a PR → an observability dashboard — built on **Devin's own analytics API** —
shows every step, and the issue gets status comments along the way.

Built as a take-home against [`apache/superset`](https://github.com/apache/superset)
(fork: [`AloofBuddha/superset`](https://github.com/AloofBuddha/superset)).

---

## The problem it solves

Engineering backlogs fill with _bounded, low-novelty_ work — dependency bumps,
`npm audit` findings, flaky tests, lingering `FIXME`s, lint debt. It is real
work with real risk if ignored, and it is exactly the work that never gets
prioritized because a senior engineer's time is worth more elsewhere.

This pipeline makes that backlog _self-draining_: a triage engineer applies a
label, and an autonomous agent does the investigation, the fix, the tests, and
the PR. A human still reviews and merges — judgement stays with people, the toil
moves to the agent.

## How it works

```
                  ┌──────────────── triggers ──────────────────┐
   GitHub issue   │  scheduled scan (cron)                     │
   labeled  ──────┤  GitHub webhook (real-time, HMAC-verified) │
 'devin-remediate'│  Devin-native scheduled session (proactive)│
                  └───────────────────┬────────────────────────┘
                                      ▼
                            ┌───────────────────┐
                            │   Orchestrator    │  creates Devin sessions
                            │   (Fastify / TS)  │  (attaching a playbook),
                            └─────────┬─────────┘  polls them, reconciles PRs,
                       ┌──────────────┼──────────────┐  comments on issues
                       ▼              ▼              ▼
              ┌──────────────┐ ┌─────────────┐ ┌──────────────┐
              │ Devin v3 API │ │ Devin v3    │ │  GitHub API  │
              │ sessions +   │ │ analytics   │ │ issues + PRs │
              │ playbooks +  │ │ /metrics +  │ │              │
              │ schedules    │ │ /consumption│ │              │
              └──────────────┘ └─────────────┘ └──────────────┘
                                      ▲
                            ┌─────────┴─────────┐
                            │     Dashboard     │  live ops view +
                            │   (React / TS)    │  Devin analytics
                            └───────────────────┘
```

1. **A trigger fires.** A scheduled scanner polls the fork for open issues
   labeled `devin-remediate`; a GitHub webhook does the same in real time; and a
   Devin-native scheduled session proactively audits the repo for new findings.
2. **The orchestrator opens a Devin session** — attaching a governed
   **playbook** (`playbook_id`) and a `structured_output_schema`, with
   `bypass_approval` so the agent runs autonomously. If Devin still pauses for
   input, the orchestrator sends one "proceed" nudge.
3. **The orchestrator reconciles state** — it polls each session, _and_
   independently scans GitHub for PRs on `devin/remediate-issue-*` branches, so
   a PR is surfaced even if the session API does not list it. Status comments
   are posted back onto the issue.
4. **The dashboard** renders the fleet live, including a **Devin Analytics**
   section sourced directly from Devin's first-party metrics and consumption
   APIs.

## Using Devin as a primitive

The orchestrator never writes code — it frames problems and manages an
autonomous agent. It uses Devin well beyond "create a session":

| Devin v3 capability                        | How the pipeline uses it                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| **Sessions**                               | One session per issue, with structured output + ACU cap                                               |
| **Playbooks**                              | A governed remediation procedure, provisioned once and attached to every session via `playbook_id`    |
| **Scheduled sessions**                     | A Devin-native recurring "proactive audit" registered via the schedules API                           |
| **Analytics** (`/metrics`, `/consumption`) | The observability layer is built on Devin's own data, not just GitHub                                 |
| **Structured output**                      | Devin returns a typed verdict (`fixed`/`partial`/`could_not_fix`) so success is measured, not guessed |
| **`bypass_approval` + messages**           | Sessions run autonomously; a paused session is nudged to proceed                                      |

> **Webhooks:** Devin has no _outbound_ session-event webhooks (its webhook
> support is inbound — external event → new session). Session lifecycle is
> therefore polled; the inbound GitHub `issues` webhook is the real-time trigger.

## Observability — "how do I know it's working?"

The dashboard answers four questions, in priority order:

1. **Can the pipeline even run?** — a health banner surfaces systemic blockers
   (out of ACU quota, bad credentials) that make everything else moot.
2. **Is work moving?** — pipeline metrics + Devin's own session/PR/ACU analytics.
3. **What needs a human?** — every task carries a plain-language status reason.
4. **Is it worth it?** — success rate, time-to-PR, ACU spend.

| Layer                             | Source                                        |
| --------------------------------- | --------------------------------------------- |
| Health banner + pipeline metrics  | Orchestrator (derived from sessions + GitHub) |
| **Devin Analytics** section       | **Devin v3 `/metrics` + `/consumption`**      |
| Task list (issue → session → PR)  | Orchestrator state                            |
| Activity log                      | Orchestrator event stream                     |
| GitHub issue comments             | Posted by the orchestrator                    |

## Dashboard

- **Dashboard tab** (live): health banner, pipeline metrics, Devin Analytics,
  throughput, the remediation-task list, and the activity log. Each task is a
  card that shows Devin's summary inline; click one for full detail. Relative
  timestamps tick every second.
- **Configuration tab**: triggers, the Devin playbook, and pipeline settings.
- **Demo mode** — append `?demo=true` to the dashboard URL to watch a simulated
  fleet move through the full lifecycle live, with no backend or credentials.

## Architecture

A TypeScript monorepo deployed as a single container.

| Workspace       | Stack                            | Responsibility                                                                       |
| --------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| `orchestrator/` | Fastify, node-cron, Octokit, Zod | Triggers, Devin session/playbook/schedule lifecycle, analytics, GitHub I/O, REST API |
| `dashboard/`    | React 19, Vite, Tailwind v4      | Observability UI (served by the orchestrator in production)                          |

## Design decisions & rationale

Why the solution looks the way it does:

- **Devin v3, used as a primitive — not a helper.** The orchestrator never
  writes code. It frames a problem, hands it to an autonomous agent, and manages
  the agent's lifecycle. That is why the integration goes past "create a
  session" into playbooks, scheduled sessions, structured output, and the
  analytics APIs — the agent is the engine, not an assistant.

- **Observability built on Devin's own analytics.** It would be easy to report
  only what the pipeline itself sees (GitHub PRs, our task state). Instead the
  dashboard has a dedicated section fed by Devin's `/metrics` and `/consumption`
  endpoints, so an engineering leader sees Devin's first-party numbers — session
  counts, ACU spend, PR outcomes — not just our derived view.

- **A governed playbook over per-prompt instructions.** The remediation
  procedure (branch naming, smallest-fix, run tests, open PR, structured output)
  lives in a Devin **playbook**, provisioned once and attached to every session.
  The procedure is versioned in Devin and consistent across runs; the per-issue
  prompt only carries what is unique to that issue.

- **Three triggers, because "event-driven" has more than one shape.** A polling
  scanner is robust and demo-friendly; a GitHub webhook is genuinely real-time;
  a Devin-native scheduled session lets the agent do its own _triage_. All three
  converge on one idempotent dispatch path.

- **Idempotent everything.** Tasks are keyed by `repo#issue`; the playbook and
  schedule are looked up before creating. Scans, webhooks, and restarts never
  double-dispatch or duplicate resources.

- **Structured output over guesswork.** Devin returns a typed verdict, so a
  session that "finishes" but reports `could_not_fix` is counted as a failure —
  the success rate stays honest.

- **Two-source PR detection.** PRs are correlated from Devin's session API _and_
  from a GitHub scan of `devin/remediate-issue-*` branches. Either source alone
  misses PRs (the session API did not surface PR #4); together they are reliable.

- **Health as the top-line signal.** The first question an operator asks is "can
  this even run?" A systemic blocker (out of ACU quota, bad credentials) is
  surfaced in a banner above everything else — an earlier version buried an
  out-of-quota failure as a vague per-task "blocked", and that was the bug.

- **Polling for session lifecycle.** Devin has no _outbound_ webhooks, so the
  orchestrator polls sessions every 20s. The GitHub webhook covers the real-time
  _inbound_ trigger.

- **JSON-file state store, single container.** The data volume is tiny; a
  database would be over-engineering. One multi-stage image runs the API,
  schedulers, and dashboard together — `docker compose up` and open one port.

## Meeting the assignment

**Part 1 — Select a use case**

| Requirement                | How it is met                                                                                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fork the repository        | [`AloofBuddha/superset`](https://github.com/AloofBuddha/superset)                                                                                                                                                                                      |
| Create issues to remediate | 6 issues labeled `devin-remediate` — 3 straightforward (vulnerability, dependency upgrade, code quality) and 3 harder (re-enable disabled tests, fix a flaky CI-only test, resolve a real `FIXME`). Sources in [`superset-issues/`](./superset-issues) |

**Part 2 — Build an event-driven automation**

| Requirement                                       | How it is met                                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Triggered by an event                             | Three triggers: a scheduled scan, a real-time GitHub `issues` webhook, and a Devin-native scheduled session                                                  |
| Programmatically initiate & manage Devin sessions | Sessions are created with a playbook, structured-output schema, and ACU cap; polled to terminal state; nudged if they pause; PRs reconciled from two sources |
| Observable outputs for a technical audience       | Pull requests, GitHub issue status comments, the live dashboard, and an activity log                                                                         |

**Part 3 — Incorporate observability**

| Requirement                        | How it is met                                                                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Analytics / reporting              | A dashboard whose **Devin Analytics** section is sourced from Devin's `/metrics` + `/consumption` APIs, alongside pipeline metrics |
| Status of active & completed tasks | The task list — issue → session → PR — each card showing Devin's summary and a plain-language status                               |
| Success / failure signals          | Success rate, structured-output verdicts, and the pipeline health banner                                                           |
| Throughput / progress tracking     | A 24-hour throughput chart plus Devin's own session-creation metrics                                                               |

**Deliverables**

| Requirement                          | How it is met                                                     |
| ------------------------------------ | ----------------------------------------------------------------- |
| Working project, using Docker        | `docker compose up` — multi-stage build, single container         |
| Clear README                         | This file — overview, run instructions, design rationale          |
| Solution repository                  | This repository                                                   |
| Forked Superset repo with the issues | [`AloofBuddha/superset`](https://github.com/AloofBuddha/superset) |

## Prerequisites

- A **Devin v3 API key** (`cog_…`) and **organization ID** (`org-…`), from
  [app.devin.ai](https://app.devin.ai) → Settings → Service Users.
- Devin's **GitHub integration** connected to the target repo, so it can open PRs.
- A **GitHub token** with `repo` scope (run `gh auth token` for a quick one).
- Docker, or Node 22+ for local development.

## Setup

```bash
cp .env.example .env
# then edit .env — see the comments in that file for each value
```

| Variable                         | Purpose                                         |
| -------------------------------- | ----------------------------------------------- |
| `DEVIN_API_KEY` / `DEVIN_ORG_ID` | Devin v3 credentials                            |
| `GITHUB_TOKEN` / `GITHUB_REPO`   | Repo to watch and comment on                    |
| `REMEDIATE_LABEL`                | Label that opts an issue in (`devin-remediate`) |
| `GITHUB_WEBHOOK_SECRET`          | HMAC secret for verifying webhook payloads      |
| `SCAN_CRON`                      | How often the scheduled scanner runs            |
| `DEVIN_MAX_ACU_LIMIT`            | Optional per-session ACU cap                    |

## Run

### Docker (recommended)

```bash
docker compose up --build
```

Open **http://localhost:8787** — dashboard and API on one port. Append
`/?demo=true` for the no-setup simulation described below.

### Local development

```bash
npm install
npm run dev
```

- Orchestrator + API: http://localhost:8787
- Dashboard (Vite, hot reload): http://localhost:5173 (proxies `/api` to 8787)

### Verify

```bash
npm run typecheck   # tsc across both workspaces
npm test            # orchestrator unit tests (status + health logic)
npm run build       # production build of both workspaces
```

## Simulating the workflow

**No-setup simulation** — append `?demo=true` to the dashboard URL
(`http://localhost:8787/?demo=true`, or `http://localhost:5173/?demo=true` in
dev). This runs a fully in-browser simulation: a synthetic fleet of issues is
discovered and walked through the Devin session lifecycle — queued → running →
PR open → completed — with ACUs accruing, the health banner reacting, and the
activity log streaming. It needs no Devin or GitHub credentials and never calls
the orchestrator. Click _Run scan_ to dispatch another issue. It is the
fastest way to see why the dashboard is useful as a live operations view.

**Driving the real pipeline** — with credentials configured, the event-driven
pipeline can be driven three ways:

1. **Scheduled** — the scanner picks up labeled issues every `SCAN_CRON` tick.
2. **Manual scan** — click _Run scan_ in the dashboard, or `curl -X POST
   localhost:8787/api/scan`.
3. **Real-time webhook** — point a GitHub `issues` webhook at
   `POST /webhook/github` (use a tunnel such as `ngrok` locally) and label an
   issue; it dispatches immediately.

To add work: open an issue in the fork and apply the `devin-remediate` label.

## The Superset fork and its issues

[`AloofBuddha/superset`](https://github.com/AloofBuddha/superset) carries six
remediation issues — three straightforward, three deliberately harder. Source
copies live in [`superset-issues/`](./superset-issues). Every issue links to its
page on the fork, and every one was remediated by a Devin-authored pull request.

| Issue | Category | Difficulty | Devin's PR |
| ----- | -------- | ---------- | ---------- |
| [#1 — Remediate npm dependency vulnerabilities](https://github.com/AloofBuddha/superset/issues/1) | Vulnerability | Straightforward | [PR #4](https://github.com/AloofBuddha/superset/pull/4) |
| [#2 — Upgrade outdated `@types/*` dependencies](https://github.com/AloofBuddha/superset/issues/2) | Dependency | Straightforward | [PR #8](https://github.com/AloofBuddha/superset/pull/8) |
| [#3 — Resolve ESLint issues in `src/utils`](https://github.com/AloofBuddha/superset/issues/3) | Code quality | Straightforward | [PR #10](https://github.com/AloofBuddha/superset/pull/10) |
| [#5 — Re-enable disabled tests in `Column.test.tsx`](https://github.com/AloofBuddha/superset/issues/5) | Bug / test gap | Harder | [PR #11](https://github.com/AloofBuddha/superset/pull/11) |
| [#6 — Fix the flaky CI-only test in `databases/api_test.py`](https://github.com/AloofBuddha/superset/issues/6) | Flaky test | Harder | [PR #12](https://github.com/AloofBuddha/superset/pull/12) |
| [#7 — Resolve the `FIXME` brush-state bug in parallel-coordinates](https://github.com/AloofBuddha/superset/issues/7) | Known defect | Harder | [PR #9](https://github.com/AloofBuddha/superset/pull/9) |

## Project layout

```
.
├── orchestrator/            # Fastify service
│   └── src/
│       ├── index.ts             # entry — wires everything together
│       ├── config.ts            # env loading + validation (Zod)
│       ├── devin.ts             # Devin v3 client: sessions, playbooks, schedules
│       ├── devinAnalytics.ts    # Devin v3 metrics + consumption client
│       ├── provision.ts         # idempotent playbook + scheduled-session setup
│       ├── github.ts            # GitHub client (issues, PRs, comments)
│       ├── orchestrator.ts      # dispatch + reconcile — the brain
│       ├── status.ts            # pure status + health logic (unit tested)
│       ├── scanner.ts           # scan / poll / analytics cron jobs
│       ├── webhook.ts           # GitHub webhook trigger
│       ├── store.ts             # JSON-file state store + metrics
│       └── api.ts               # REST API for the dashboard
├── dashboard/               # React observability UI (Dashboard + Configuration tabs)
├── superset-issues/         # Markdown source of the remediation issues
├── Dockerfile               # multi-stage build, single runtime container
└── docker-compose.yml
```
