# [Bug] Resolve the `FIXME` brush-state pass-through in parallel-coordinates chart

**Category:** Code quality / known defect (FIXME)
**Severity:** Medium
**Component:** `superset-frontend/plugins/legacy-plugin-chart-parallel-coordinates/`

## Problem

`plugins/legacy-plugin-chart-parallel-coordinates/src/vendor/parcoords/d3.parcoords.ts`
contains an unresolved defect marker:

```ts
// FIXME: the current brush state should pass through
```

The comment flags that brush state (the user's active axis filters on the
parallel-coordinates chart) is not propagated correctly. A lingering `FIXME` in
shipped chart code is exactly the kind of quality debt this pipeline exists to
clear.

## Acceptance criteria

- [ ] Investigate the code around the `FIXME` and determine what "brush state
      should pass through" requires.
- [ ] Implement the fix so brush state is propagated correctly, and remove the
      `FIXME` comment.
- [ ] Verify the parallel-coordinates plugin still builds and its tests pass.
- [ ] The PR description explains the defect and the fix.

## Out of scope

- Rewriting the vendored `d3.parcoords` module wholesale.
- Behavior changes beyond correct brush-state propagation.
