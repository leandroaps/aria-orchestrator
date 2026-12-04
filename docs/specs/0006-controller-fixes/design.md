# Design: controller fixes

**Spec ID:** 0006
**Status:** Implemented (commit ea83a37, run 20261203T231929Z-73000b cancelled before review) except R2.7, narrowed to stray keys not in R#.# form; security findings F1 and F2 open; both completed by spec 0007; final security review pending

## 1. Approach

### Owner and territory held by an unaccepted change (R1)

`concurrencyConflicts` (`lib/run-state.mjs`) decides what may start next to
what. Today it builds its list of other tasks from `state === "running"`
only. It changes to two lists:

- `running`: tasks in state `running`, other than the candidate. It still
  drives the limit of three (R1.6) and the exclusive-resource check, since a
  failed task has released its locks (`releaseTaskLocks` in `accept` and
  `fail`).
- `holding`: tasks in state `running`, `failed` or `unknown`, other than the
  candidate (R1.4). It drives the owner check (R1.1) and the territory check
  (R1.2).

The messages keep the current form for `running` and name the state for
the others, for example `T1 of the same owner "test" holds an unaccepted
change (failed)` and `territory shared with T1, which holds an unaccepted
change (failed)`. `startCommand` already throws `concurrency: …` with these
messages and writes no state when the list is non-empty (R1.1), and
`readyCommand` already copies them into `conflicts` and drops the task from
`dispatchable` (R1.3). When the holding task is accepted its state becomes
`completed` and it leaves both lists (R1.5).

### Previous findings in `start` (R2.2, R2.3)

`accept` already writes `findings` into the task state when it refuses an
attempt. `startCommand` reads the previous state before it overwrites it,
so it returns `previous_findings: Array.isArray(previous?.findings) ?
previous.findings : []`. A first attempt has no previous state; an attempt
that `fail` closed has no `findings` field. Both give `[]` (R2.3).

### Naming the stray evidence keys (R2.7)

In `compareHandoffToDelta` (`lib/run-evidence.mjs`), the finding
`R1.1 = ok without an evidence reference` gains, when `evidence` has keys
that are not requirements of the task, the suffix
` (evidence keys not in T1: R1.x, all)`. The prefix is unchanged, so the
category stays `missing_evidence` and the routing does not change.

### The worker prompt (R2.1, R2.4, R2.5, R2.6)

In `workflows/aria-execute.js`:

- `START_SCHEMA` adds `previous_findings: { type: "array", items: { type:
  "string" } }` to its properties and to `required`, and the `start` control
  step's instruction asks for it (R2.6).
- The worker prompt drops the sentence pointing to `aria run ready` (R2.5)
  and adds the evidence rule with its example (R2.1).
- When `started.previous_findings` is non-empty, the prompt adds a block
  `Your previous attempt was refused with these findings; fix each one:`
  followed by each finding on its own line, as returned (R2.4).

## 2. Interfaces and data

| File | Owner | Change |
|---|---|---|
| `lib/run-state.mjs` | `engine` | `concurrencyConflicts`: `holding` list for owner and territory |
| `lib/run-controller.mjs` | `engine` | `startCommand` returns `previous_findings` |
| `lib/run-evidence.mjs` | `engine` | stray evidence keys named in the finding |
| `workflows/aria-execute.js` | `engine` | `START_SCHEMA`, worker prompt |
| `test/run-state.test.mjs`, `test/run-cli.test.mjs`, `test/run-evidence.test.mjs`, `test/workflow-steps.test.mjs` | `test` | the tests of R1 and R2 |
| `CHANGELOG.md` | `content` | an entry under Unreleased, Fixed |

The output of `aria run start --json` gains one field. Nothing that reads
it today breaks on an extra field.

## 3. Migrations and rollout

No stored data changes shape. A run directory written by 0.1.0 is read the
same way: a `failed` state from before the fix starts holding its owner as
soon as the new controller reads it, which is the intended behaviour.

## 4. Risks and alternatives considered

- **Leaving another task's files out of a retry's delta** (issue #36's
  alternative). Rejected: the delta is the controller's proof of what the
  task changed. Subtracting files by guessing which task wrote them weakens
  that proof, and two tasks of one owner may legitimately touch the same
  file. Holding the owner prevents the mix instead of repairing it.
- **Accepting grouped evidence keys in `accept`.** Rejected: `R1.x` does not
  say which test proves which criterion, and accepting it would make the
  evidence unauditable.
- **Showing findings in `aria run ready`.** Rejected as the primary channel:
  the worker would need to run a command and find its own task, which it
  did not do in spec 0005's runs. The findings go in the prompt, from
  `start`, where the workflow already has them.
- **Risk: a task blocked at the attempt limit holds its owner forever.** A
  blocked task blocks the run, so nothing else is dispatched anyway; the
  owner's decision (cancel, re-plan) releases it.

## 5. Verification

| Requirement | Proof |
|---|---|
| R1.1, R1.2, R1.4, R1.6 | `test/run-state.test.mjs`: `concurrencyConflicts` with `failed`, `unknown` and `running` states; the candidate itself; three running plus one failed |
| R1.1, R1.3, R1.5 | `test/run-cli.test.mjs`: a run with T1 and T3 of one owner; T1 refused by `accept`; `run start T3` exits non-zero and writes no state; `run ready` lists the conflict; after T1 is accepted, T3 is dispatchable |
| R2.2, R2.3 | `test/run-cli.test.mjs`: `run start --json` on a first attempt, after a refused `accept`, and after `fail` |
| R2.7 | `test/run-evidence.test.mjs`: evidence keyed `R1.x` names the key; evidence with the exact key gives no finding |
| R2.1, R2.4, R2.5, R2.6 | `test/workflow-steps.test.mjs`: the worker prompt with and without `previous_findings`; `START_SCHEMA` requires the field |
