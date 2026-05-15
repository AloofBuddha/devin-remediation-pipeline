# [Bug] Re-enable disabled tests in `Column.test.tsx`

**Category:** Code quality / test coverage gap
**Severity:** Medium
**Component:** `superset-frontend/src/dashboard/components/gridComponents/Column/`

## Problem

Two tests in
`superset-frontend/src/dashboard/components/gridComponents/Column/Column.test.tsx`
are disabled with `test.skip`:

- `should render a BackgroundStyleDropdown when focused`
- `should pass appropriate dimensions to ResizableContainer`

Disabled tests are silent coverage gaps — the `Column` component's focus
behavior and resize sizing are currently unverified, and regressions would go
unnoticed.

## Acceptance criteria

- [ ] Investigate **why** each test was skipped (stale assertions, changed
      component API, missing test setup, etc.).
- [ ] Fix the root cause — in the test or, if the test exposes a real defect,
      in the `Column` component.
- [ ] Re-enable both tests (`test.skip` → `test`) and make them pass.
- [ ] No other tests in the file regress.
- [ ] The PR description explains why each test was broken and what you changed.

## Out of scope

- Deleting the tests instead of fixing them.
- Unrelated changes to the `Column` component.
