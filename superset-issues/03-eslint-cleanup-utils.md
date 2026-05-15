# [Code Quality] Resolve ESLint issues in `superset-frontend/src/utils`

**Category:** Code quality
**Severity:** Low
**Component:** `superset-frontend/src/utils/`

## Problem

ESLint reports warnings in the `superset-frontend/src/utils/` directory.
Clearing them keeps the lint baseline clean and prevents new warnings from
hiding among existing ones.

## Acceptance criteria

- [ ] Run ESLint scoped to `src/utils/` in `superset-frontend/`.
- [ ] Apply `eslint --fix` for auto-fixable rules.
- [ ] Manually resolve remaining straightforward warnings **without changing
      runtime behavior** (e.g. unused vars, prefer-const, import ordering).
- [ ] The TypeScript type-check still passes.
- [ ] The PR description summarizes the rules that were resolved.

## Out of scope

- Disabling rules to silence warnings.
- Refactoring logic or changing behavior to satisfy a rule.
- Files outside `src/utils/`.
