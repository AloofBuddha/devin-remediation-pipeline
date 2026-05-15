# [Security] Remediate npm dependency vulnerabilities in `superset-frontend`

**Category:** Vulnerability finding
**Severity:** Medium
**Component:** `superset-frontend/`

## Problem

A dependency scan of the frontend workspace reports known security
vulnerabilities in transitive and direct npm dependencies. These should be
remediated before the next release.

## Acceptance criteria

- [ ] Run `npm audit` inside `superset-frontend/` and capture the report.
- [ ] Apply the **non-breaking** fixes available via `npm audit fix` (no `--force`).
- [ ] For advisories without an automatic fix, upgrade the affected package to
      the nearest patched version that does not break the build.
- [ ] `npm run build` (or the equivalent CI build) still succeeds.
- [ ] The PR description lists each advisory addressed and the version change made.

## Out of scope

- Major-version upgrades that require code changes.
- Touching dependencies unrelated to a reported advisory.
