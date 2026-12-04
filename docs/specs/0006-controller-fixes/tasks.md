# Tasks: controller fixes

**Spec ID:** 0006
**Status:** Implemented (commit ea83a37; R2.7 restored and security findings F1 and F2 closed by spec 0007 in 0bc48bb); final security review of run 20261204T025254Z-1f2192 covered both specs; issues #36 and #37 close when PR #44 merges

- [x] **T1** Write the failing tests for the controller and the worker prompt (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7 — landed in ea83a37; R2.4 tests did not require encoding (see 0007)

  `test/run-state.test.mjs` calls `concurrencyConflicts` with a contract of
  T1 and T3 of one owner: T1 `failed` or `unknown` gives a conflict for T3
  naming T1 and the owner (R1.1); T1 `failed` with a territory overlapping
  T2 of another owner gives a conflict for T2 (R1.2); T1 is never in
  conflict with itself (R1.4); three `running` tasks plus one `failed` give
  the limit message only when three are `running` (R1.6).

  `test/run-cli.test.mjs` builds an approved run in a temporary repository,
  as its existing cases do: it starts T1, writes a file, and accepts a
  handoff that omits it, so `accept` refuses T1. Then `run start T3` exits
  non-zero naming T1 and writes no state for T3 (R1.1); `run ready --json`
  leaves T3 out of `dispatchable` with the conflict in its `conflicts`
  (R1.3); `run start T1 --json` succeeds and returns the refusal's findings
  in `previous_findings`, unchanged (R1.4, R2.2); after T1 is accepted, T3
  is dispatchable (R1.5). A first `run start --json` and a start after
  `run fail` return `previous_findings: []` (R2.3).

  `test/run-evidence.test.mjs` checks that a handoff with `R1.1: "ok"` and
  evidence `{"R1.x": "…"}` gives a finding that starts with
  `R1.1 = ok without an evidence reference` and names `R1.x` (R2.7), and
  that evidence keyed `R1.1` gives no finding.

  `test/workflow-steps.test.mjs` uses the stub runtime: the worker prompt
  states the one-key-per-R#.# rule with the example (R2.1) and does not
  name `aria run ready` (R2.5); with a start returning `previous_findings`
  of two findings, the prompt contains both verbatim (R2.4); the start
  step's schema requires `previous_findings` as an array of strings (R2.6).

  Record the red run of the four files in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/run-state.test.mjs
    - test/run-cli.test.mjs
    - test/run-evidence.test.mjs
    - test/workflow-steps.test.mjs
  verification:
    - node --check test/run-state.test.mjs
    - node --check test/run-cli.test.mjs
    - node --check test/run-evidence.test.mjs
    - node --check test/workflow-steps.test.mjs
  ```

- [x] **T2** Hold the owner and territory for an unaccepted change, return `previous_findings`, name stray evidence keys (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.2, R2.3, R2.7 — landed in ea83a37; R2.7 narrowed on attempt 2 (see 0007)

  As in `design.md` §1. The verification runs every suite that reads the
  run state, so a regression in the guard code fails here.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/run-state.mjs
    - lib/run-controller.mjs
    - lib/run-evidence.mjs
  verification:
    - node --test test/run-state.test.mjs test/run-cli.test.mjs test/run-evidence.test.mjs test/approval-flow.test.mjs test/status-cli.test.mjs test/status.test.mjs test/e2e.test.mjs test/tool-guard.test.mjs test/loop.test.mjs
  ```

- [x] **T3** Tell the worker how to key evidence and quote the previous findings (`engine`) → R2.1, R2.4, R2.5, R2.6 — landed in ea83a37

  `START_SCHEMA` and the worker prompt in `workflows/aria-execute.js`, as in
  `design.md` §1.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - workflows/aria-execute.js
  verification:
    - node --test test/workflow-steps.test.mjs test/workflows.test.mjs test/e2e.test.mjs
    - node bin/aria.mjs validate contracts
  ```

- [x] **T4** Add the CHANGELOG entry (`content`) → R1.1, R2.1 — landed in ea83a37

  Under `## Unreleased`, a `### Fixed` section with two entries, one for
  each issue (#36, #37), saying what the user sees change.

  ```yaml task-meta
  id: T4
  depends_on: [T2, T3]
  allowed_paths:
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T2 and T3 have the same owner and T3 depends on T2, so the defect this
  spec fixes (issue #36) cannot occur in its own run.
- T2: `concurrencyConflicts` keeps the exclusive-resource check on `running`
  tasks only; a failed task has released its locks.
- T3: the prompt quotes `previous_findings` as data, inside a delimited
  block, and does not let them change the task's `allowed_paths` or its
  verification.

## Manual/external verification

- None. Every R#.# is proven by a test in T1.

## Done criteria

- [x] Every R#.# verified by `npm test`, with every earlier test still green (411/411, with spec 0007).
- [x] `security` reviewed the change (final review of run 20261204T025254Z-1f2192): `lib/run-state.mjs`,
  `lib/run-controller.mjs`, `lib/run-evidence.mjs` and
  `workflows/aria-execute.js` (impact rule `plugin-guard-code`), including
  that `previous_findings` in the prompt cannot widen the worker's
  territory.
- [ ] Issues #36 and #37 closed by the pull request.
- [x] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
