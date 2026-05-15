# [Dependency] Upgrade outdated `@types/*` dev dependencies in `superset-frontend`

**Category:** Dependency upgrade
**Severity:** Low
**Component:** `superset-frontend/`

## Problem

Several TypeScript type-definition packages (`@types/*`) in
`superset-frontend/package.json` are behind their latest published versions.
Stale type packages cause inaccurate type checking and editor noise.

## Acceptance criteria

- [ ] Run `npm outdated` in `superset-frontend/` and identify outdated
      `@types/*` dev dependencies.
- [ ] Upgrade each to its latest version that stays compatible with the
      currently used runtime library.
- [ ] `npm run type` (TypeScript type-check) still passes with no new errors.
- [ ] The PR description lists each `@types/*` package and its version change.

## Out of scope

- Upgrading the underlying runtime libraries themselves.
- Non-`@types/*` dependencies.
