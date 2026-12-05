# Requirements: controller fixes

**Spec ID:** 0006
**Status:** Implemented (commit ea83a37; R2.7 restored and security findings F1 and F2 closed by spec 0007 in 0bc48bb); final security review of run 20261204T025254Z-1f2192 covered both specs; issues #36 and #37 close when PR #44 merges

## 1. Summary

Two defects in the run controller blocked spec 0005's runs although the
work was correct (issues #36 and #37). A task whose failed attempt left an
unaccepted change did not keep its owner busy, so `aria run start` let a
second task of the same owner start, and that task's files entered the
first task's retry delta. And the worker prompt never said that each
`evidence` key must be one exact R#.#, while the retry prompt pointed to
`aria run ready`, which does not show the previous refusal, so workers
repeated the same mistake until the attempt limit. Both must be fixed
before release 0.2.0, because any spec with two tasks of one owner or with
a refused first handoff can hit them.

## 2. Goals

- A task with an unaccepted change from a failed attempt keeps its owner and
  its territory busy until it is accepted, exactly as a `running` task does.
- A worker's retry receives the previous attempt's refusal, verbatim, in its
  prompt.
- A worker is told, with an example, that `evidence` has one key per R#.#
  marked `ok`.

## 3. Non-goals

- Accepting grouped or ranged evidence keys (`R1.x`, `R1.1-R1.9`, `all`).
  `accept` stays strict; the fix is in what the worker is told.
- Changing the base of a retry's delta (`start_tree` of the first attempt).
  Issue #36's alternative, leaving another task's files out of the delta, is
  rejected in `design.md`.
- Letting a `failed` task's paths be claimed by other tasks in
  `withoutConcurrentWork`.
- The setup findings F1 to F5 (issues #38 to #42) and the release specs 0001
  to 0003.

## 4. User stories and acceptance criteria

### R1. As the Lead, I want a task with an unaccepted change to keep its owner busy, so that a second task of that owner never mixes its files into the first task's retry

- **R1.1** IF a task of the run is in state `failed` or `unknown`, THEN `aria run start` SHALL refuse a different task with the same owner, with an error that names the holding task and the owner, and SHALL write no task state for the refused task.
- **R1.2** IF a task of the run is in state `failed` or `unknown`, THEN `aria run start` SHALL refuse a different task whose `allowed_paths` overlap the holding task's, with an error that names the holding task.
- **R1.3** WHILE a task holds its owner or territory as in R1.1 or R1.2, `aria run ready --json` SHALL leave the refused task out of `dispatchable` and SHALL list the conflict in that task's `conflicts`.
- **R1.4** WHEN the task in state `failed` or `unknown` is itself started again, `aria run start` SHALL NOT refuse it for holding its own owner or territory.
- **R1.5** WHEN the holding task is accepted, the other task of the same owner SHALL become dispatchable, provided its dependencies are completed.
- **R1.6** The limit of three concurrent tasks SHALL count only tasks in state `running`.

### R2. As a worker, I want to be told how to key evidence and why my last attempt was refused, so that a retry fixes the refusal instead of repeating it

- **R2.1** The worker prompt in `workflows/aria-execute.js` SHALL state that `evidence` has one key per requirement marked `ok`, that each key is the exact R#.# string, and that ranges, groups and wildcards are refused, with the example `{"R1.1": "...", "R1.2": "..."}`.
- **R2.2** WHEN `aria run start --json` starts a task whose previous attempt was refused by `aria run accept`, its output SHALL include `previous_findings`, the list of findings that `accept` recorded for that attempt, unchanged.
- **R2.3** WHEN `aria run start --json` starts a first attempt, or a retry whose previous attempt recorded no findings, `previous_findings` SHALL be `[]`.
- **R2.4** WHEN `aria-execute` dispatches a task whose start returned a non-empty `previous_findings`, the worker prompt SHALL quote each finding verbatim.
- **R2.5** The worker prompt SHALL NOT point the worker to `aria run ready` for earlier failures.
- **R2.6** The schema of the `start` control step in `aria-execute` SHALL require `previous_findings` as an array of strings.
- **R2.7** IF a handoff marks an R#.# as `ok` with no `evidence` entry for it, and `evidence` has keys that are not requirements of the task, THEN `aria run accept` SHALL name those keys in the finding for that R#.#.

## 5. Constraints and assumptions

- Node 24, ES modules, no dependencies, like the rest of `lib/`.
- `lib/**` and `workflows/**` are plugin guard code: `security` is required
  in review (impact rule `plugin-guard-code`).
- A task's `failed` state keeps its change in the working tree until a retry
  is accepted or the run is cancelled; the controller never reverts it.
- This spec's own run must avoid the defects it fixes: tasks of one owner
  are chained with `depends_on`, and the Lead may run it under the manual
  protocol, as in spec 0005's last run.

## Divergence

Issue #47 replaces R2.4 and R2.6: `aria-execute` no longer has the `start`
control step copy `previous_findings` (a model transcribing text a worker
influenced), and its schema no longer asks for them. `aria run start` keeps
returning them (R2.2, R2.3) and also stores them in the task state, and a
retry's worker prompt tells the worker to read them there with the Read
tool, as data. R2.4 and R2.6 above are kept as written.

## 6. Open questions

- None.
