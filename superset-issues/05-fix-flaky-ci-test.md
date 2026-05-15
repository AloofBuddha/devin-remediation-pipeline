# [Bug] Diagnose and fix the flaky CI-only test in `databases/api_test.py`

**Category:** Flaky test / test determinism
**Severity:** High (a skipped test hides real regressions)
**Component:** `tests/unit_tests/databases/api_test.py`

## Problem

A test in `tests/unit_tests/databases/api_test.py` is disabled with:

```python
@pytest.mark.skip(reason="Works locally but fails on CI")
```

"Works locally, fails on CI" almost always means a hidden, environment-dependent
assumption — test-ordering coupling, shared mutable state, timezone, locale,
filesystem paths, or DB/session isolation. Skipping it removes the coverage and
lets the underlying fragility spread.

## Acceptance criteria

- [ ] Identify the specific environment-dependent cause of the CI failure.
- [ ] Make the test **deterministic and isolated** — it must pass regardless of
      test ordering, machine, timezone, or locale.
- [ ] Remove the `@pytest.mark.skip` and re-enable the test.
- [ ] Confirm it passes both on its own and when the file's full suite runs.
- [ ] The PR description explains the root cause and the fix.

## Out of scope

- Marking the test `xfail` or re-skipping it.
- Weakening assertions just to make it pass.
