# Loom Demo Script — Devin Remediation Pipeline

**Length:** ~5 minutes · **Audience:** VP of Engineering + senior ICs evaluating Devin

**Before recording**

- Two browser tabs ready:
  - **Tab A** — `http://localhost:5173` (live mode: the real run, 6 issues remediated)
  - **Tab B** — `http://localhost:5173/?demo=true` (the moving simulation)
- A third tab on the fork's PRs: `https://github.com/AloofBuddha/superset/pulls`
- Editor open to `orchestrator/src/` (`orchestrator.ts`, `devin.ts`, `provision.ts`)
- Speak to the four beats below; the timestamps are a guide, not a script to read flat.

---

## 0:00 – 0:45 — WHAT (the problem)

> "Every engineering org has a backlog that never gets done — not because it's
> hard, but because it's *bounded and low-novelty*. Dependency bumps. `npm audit`
> findings. A flaky CI test everyone reruns instead of fixing. A `FIXME` that's
> been there two years. It's real work with real risk, but a senior engineer's
> time is always worth more somewhere else, so it never gets prioritized.
>
> So I built a pipeline that makes that backlog *self-draining*. A triage
> engineer labels a GitHub issue `devin-remediate` — and an autonomous agent
> does the investigation, the fix, the tests, and the pull request. A human
> still reviews and merges. Judgement stays with people; the toil moves to the
> agent."

---

## 0:45 – 2:45 — HOW (system in action + architecture)

**[Tab A — the dashboard, live mode]**

> "Here's the result against a fork of Apache Superset. I seeded six issues —
> three straightforward, three deliberately hard: re-enabling skipped tests,
> a flaky CI-only test, a real `FIXME` bug. Every one has a Devin-authored pull
> request. Success rate is 100%."

**[Click a task card → open its real PR in the GitHub tab]**

> "This PR was written entirely by Devin — it cloned the repo, reproduced the
> problem, made the smallest fix, ran the tests, and opened the PR with a
> structured summary. The orchestrator never wrote a line of code."

**[Tab B — `?demo=true`, the moving simulation]**

> "This is the operational view. Issues get discovered, Devin sessions move
> through their lifecycle — running, PR open, completed — ACUs accrue, the
> activity log streams. When a session pauses for input, the health banner
> flags it. *This* is how an engineering leader knows it's working."

**[Editor — `orchestrator.ts`, then `devin.ts`, then `provision.ts`]**

> "Three architectural decisions worth calling out:
>
> 1. **Devin is used as a primitive, not a helper.** One session per issue,
>    created with `bypass_approval` so it runs autonomously, plus a
>    `structured_output_schema` — Devin returns a typed verdict, `fixed` /
>    `partial` / `could_not_fix`, so success is *measured*, not guessed.
> 2. **A governed playbook.** The remediation procedure — branch naming,
>    smallest fix, run the tests, open the PR — lives in a Devin *playbook*,
>    provisioned once and attached to every session. The procedure is versioned
>    in Devin and consistent across every run.
> 3. **Three triggers.** A scheduled scan, a real-time GitHub webhook, and a
>    Devin-native scheduled session that proactively audits the repo — all
>    converging on one idempotent dispatch path."

---

## 2:45 – 4:15 — WHY (why Devin is uniquely suited)

> "Why does this need an *autonomous agent* — why not a script, or a
> code-completion tool?
>
> Because every one of these issues requires **investigation in an unfamiliar
> codebase**. Fixing a flaky test means forming a hypothesis, reproducing it,
> and verifying the fix held — that's a loop, not a snippet. A script can't do
> it; a copilot needs an engineer driving every keystroke. Devin runs the whole
> loop unattended: clone, reproduce, fix, run the tests, iterate, open the PR.
>
> Two things make it trustworthy at scale. **Structured output** — a session
> that finishes but reports `could_not_fix` is counted as a failure, so the
> success rate stays honest. And the observability layer is built on **Devin's
> own analytics API** — `/metrics` and `/consumption` — so a leader sees
> first-party numbers: sessions, PRs, ACU spend, not just our derived view.
>
> The orchestrator is small *because* Devin is the engine. It frames problems
> and manages lifecycle — it never reasons about Superset's code. That's the
> leverage: one integration, and the whole bounded backlog becomes addressable."

---

## 4:15 – 5:00 — WHEN (next steps in a real engagement)

> "Where this goes with a real customer:
>
> - **More trigger sources** — point it at Snyk or Dependabot alerts, Sentry
>   issues, or a Jira queue. The dispatch path is already source-agnostic.
> - **Policy and review gates** — per-label routing, required approvers, a
>   confidence threshold below which Devin opens a draft PR instead.
> - **Scale-out** — one playbook, many repos; the analytics already aggregate
>   org-wide.
> - **ROI reporting** — engineer-hours reclaimed and ACU cost per merged PR,
>   so the value is provable to finance, not just engineering.
>
> The pitch is simple: this turns a backlog that *only ever grows* into one
> that drains itself — and it's a few hundred lines of orchestration, because
> Devin does the engineering. Thanks for watching."

---

### Quick-reference facts

| | |
| --- | --- |
| Solution repo | `AloofBuddha/devin-remediation-pipeline` |
| Target fork | `AloofBuddha/superset` — 6 issues labeled `devin-remediate` |
| Devin PRs | #4, #8, #9, #10, #11, #12 — all six issues |
| Devin v3 primitives | sessions · playbooks · scheduled sessions · structured output · `bypass_approval` + messages · `/metrics` + `/consumption` analytics |
| Triggers | cron scan · GitHub `issues` webhook · Devin-native scheduled session |
| Run it | `docker compose up` → `http://localhost:8787` · add `/?demo=true` for the simulation |
