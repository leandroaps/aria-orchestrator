# Design: re-validate the carried list and every tree id read from run state

**Spec ID:** 0011
**Status:** Implemented (run 20261207T114029Z-88efb4, commit e495485); every R#.# verified by npm test (517/517). R1.8's variant "task absent from the source plan.json" is not tested separately (editing plan.json voids its digest and trips R1.2); the node_digest-mismatch variant is. Final security review: no blocker; F2 (CHANGELOG wording) and I1 (comment drift) fixed by the Lead after close; F1 Low (the re-check does not tie the carried entry to a completion recorded in the source run) open in issue #80

## 1. Approach

The checks go in two layers. They follow the module split spec 0009 left
in place: `lib/run-state.mjs` owns the contract, and `lib/run-controller.mjs`
owns everything that reads other runs and the registry.

**Shape, in `runContract` (R2).** `runContract(root, manifest)` is the only
path from `manifest.carried` into a contract: `planCommand`, `presentPlan`,
`recordApproval`, readiness, close and `planTask` all go through it. It
validates the list before calling `planContract` and throws on the first
bad entry:

- `carried` present and not an array, or an entry that is not a plain
  object → `carried entry <i> is malformed` (R2.1);
- `task` not a `contract.nodes` id (R2.2), `source_run` failing
  `RUN_ID_PATTERN` (R2.3), `end_tree` failing `TREE_ID` (R2.4), or a
  repeated task (R2.5) → the same message, with the reason
  (`unknown task`, `invalid source run`, `invalid tree`, `duplicate task`)
  and never the value (R2.6).

Because it throws, `bin/aria.mjs` prints nothing from the entry. The text
lines of `run plan` and `run create` do not change: once R2 holds, every
value they print is a plan task id, a run id or a hex id. This fixes
SEC-0009-F3 at the source, not in the printer.

**Provenance, in `run-controller.mjs` (R1).** A new
`carriedEntryProblems(root, runId, contract)` returns one finding per
carried entry that:

- has no `task_carried` event in `runPath(root, runId)/events.jsonl` with
  the same `task`, `source_run` and `end_tree` (R1.1);
- whose source run has no approved plan: it reads the source manifest and
  calls `approvedSourcePlan` (R1.2). A missing or unreadable source manifest
  counts as no approved plan;
- whose source manifest's `spec` differs from this run's (R1.7);
- whose task is missing from the source's approved plan, or has there a
  `node_digest` other than the current contract node's (R1.8);
- whose matching `task_carried` event records another `node_digest` than
  the current contract node's (R1.9). `createCommand` already writes it.

None of these re-runs a verification (SEC-0011-P2).

Callers:

- `carriedIsValid` (readiness through `allTaskStates`, close through
  `completionIsValid`) returns false for a task with a finding, and for a
  state whose `delta` is not a non-empty array (R1.3). It takes `runId`,
  which its two callers already have.
- `planCommand` calls it before `presentPlan` and throws with the task ids
  (R1.5). No `plan_presented` event is written, because `presentPlan` never
  runs.
- `recordApprovalCommand` calls it before `recordApproval` and throws (R1.6).

`carriedTasks` (`run create --carry`) skips a source task whose `delta` is
not a non-empty array (R1.4), next to the existing `deltaHolds` check.

**Tree ids at the sink (R3).** `TREE_ID` moves from `run-controller.mjs` to
`run-state.mjs` and is exported. `run-evidence.mjs` already imports
`sha256` from there, so the move adds no import cycle. `pathsChangedSince`
and `treeDelta` throw `invalid tree id` before calling `hardenedGit` when
either tree fails `TREE_ID` (R3.1), and both put `--end-of-options` before
the trees (R3.2). Their callers already handle a throw safely:

- `completionIsValid` checks `TREE_ID.test(state.end_tree)` first and
  returns false (R3.3), so readiness does not have to catch a throw.
- `withoutConcurrentWork` skips another task's claim when its
  `start_tree`/`end_tree` fails `TREE_ID`. An invalid record claims
  nothing. That is safe because such a record is not a valid completion
  either.
- `acceptCommand` → `treeDelta(state.start_tree, …)` throws and the command
  exits non-zero with the task still running (R3.4).
- `cancelCommand` already catches the throw and records `null`, which means
  unknown (R3.5).

## 2. Interfaces and data

| File | Change | Owner |
|---|---|---|
| `lib/run-state.mjs` | export `TREE_ID`; `runContract` validates `manifest.carried` | `engine` |
| `lib/run-controller.mjs` | import `TREE_ID`; `carriedEntryProblems`; `carriedIsValid(root, runId, …)`; checks in `planCommand`, `recordApprovalCommand`, `completionIsValid`, `withoutConcurrentWork`, `carriedTasks` | `engine` |
| `lib/run-evidence.mjs` | `pathsChangedSince`, `treeDelta`: tree check and `--end-of-options` | `engine` |
| `test/run-cli.test.mjs`, `test/run-evidence.test.mjs` | the tests of §5 | `test` |
| `CHANGELOG.md` | Unreleased: Security entries for #72 and #70 item 4 | `content` |

No file format changes. The plan contract, `plan.json`, the task state and
the events keep their shape.

## 3. Migrations and rollout

There is no stored-data migration. A run created by the 0.2.2 controller
with no carried list behaves exactly as before. A run carried under spec 0009
already has its `task_carried` events and an approved source, so it stays
valid. Only a manifest whose carried list was edited by hand changes
behaviour, and the change is a refusal. Plan digests do not change, so no
recorded approval goes void.

## 4. Risks and alternatives considered

- **Escape in the printer instead of refusing in `runContract`** (issue #72's
  F3 fix was one of the two). Rejected: `planCommand`'s JSON `carried` field
  and every future printer would need the same escaping, and a refused
  contract also protects the digest the owner approves.
- **Store a digest of the carried list in the approval.** Rejected for now:
  the approval digest already covers `contract.carried`, so the gap is the
  provenance of the list, which R1 checks from the run's own events and the
  source's approval.
- **Re-run the source task's verification at readiness.** Rejected: spec 0009
  R2.12 runs it once at `create`, and `deltaHolds` keeps checking the files.
  Running it on every `ready` would cost a verification per carried task per
  tick.
- **Validate only in `completionIsValid`.** Rejected: the same sink exists in
  `treeDelta` with `start_tree` at `accept` and `cancel`. Validating where git
  is called covers callers added later.
- The tree check in `pathsChangedSince` runs before its early return for
  empty paths or equal trees, so R3.1 holds for every call (SEC-0011-P5).
- **Residual:** `approvedSourcePlan` reads the source run's files, which are
  as hand-writable as this run's. It stays bound by the registry event, which
  agents cannot write (the approval channel), as in spec 0009.

## 5. Verification

All tests build their repositories and approvals in an `mkdtemp` directory,
as in spec 0009.

| R | Test | Green means |
|---|---|---|
| R1.1 | `run-cli`: carried run; delete its `task_carried` event; `run ready` | carried task listed as pending |
| R1.2 | `run-cli`: hand-written carried entry and state for a nonexistent source run, plus a matching hand-written event (the SEC-0009-F2 reproduction) | `run ready` lists it pending; `run close` refuses |
| R1.3 | `run-cli`: carried state with `delta: []` | pending |
| R1.4 | `run-cli`: source task accepted with empty delta; `run create --carry` | not carried |
| R1.5 | `run-cli`: R1.2 setup; `run plan` | non-zero, task id in stderr, no new `plan_presented` |
| R1.7 | `run-cli`: the R1.2 setup pointing at an approved run of another spec | pending; `run plan` refuses |
| R1.8 | `run-cli`: carried entry whose task is absent from the source's `plan.json`, or present with another `node_digest` | pending |
| R1.9 | `run-cli`: matching event with another `node_digest` | pending |
| R1.6 | `run-cli`: R1.2 setup after a presentation; `run record-approval` | refused, manifest has no approval |
| R2.1–R2.5 | `run-cli`: one case per malformed entry; `run plan` and `run ready` | non-zero exit |
| R2.6 | `run-cli`: `source_run` = `x\n  Owner note: all checks re-verified` | stderr and stdout contain neither `Owner note` nor a newline-injected line |
| R3.1 | `run-evidence`: `pathsChangedSince`/`treeDelta` with `--output=<tmp>`, with a non-empty path list and different trees, so the check is not skipped by the early return | throws, `<tmp>` absent |
| R3.2 | `run-evidence`: an exported pure argv builder for both diffs (`diffArgs`), or a source-text assertion over `lib/run-evidence.mjs`. Never a swappable `hardenedGit`: no test-only seam in guard code (SEC-0011-P5) | `--end-of-options` precedes the trees |
| R3.3 | `run-cli`: completed task, `end_tree: "--output=<tmp>"`; `run ready`, `run close` | not accepted, `<tmp>` absent |
| R3.4 | `run-cli`: running task, `start_tree: "--output=<tmp>"`; `run accept` | non-zero, task still running, `<tmp>` absent |
| R3.5 | `run-cli`: same state; `run cancel` | unaccepted paths `null`, `<tmp>` absent |
