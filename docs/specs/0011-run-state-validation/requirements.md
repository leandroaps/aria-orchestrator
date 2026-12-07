# Requirements: re-validate the carried list and every tree id read from run state

**Spec ID:** 0011
**Status:** Implemented (run 20261207T114029Z-88efb4, commit e495485); every R#.# verified by npm test (517/517). R1.8's variant "task absent from the source plan.json" is not tested separately (editing plan.json voids its digest and trips R1.2); the node_digest-mismatch variant is. Final security review: no blocker; F2 (CHANGELOG wording) and I1 (comment drift) fixed by the Lead after close; F1 Low (the re-check does not tie the carried entry to a completion recorded in the source run) open in issue #80

## 1. Summary

The closing security review of spec 0009 (run `20261205T144602Z-ac28e2`,
PR #71) found that the checks it added bind only the `--carry` path: once a
carried list is in the manifest it is trusted as written (SEC-0009-F2,
issue #72) and its fields reach the plan text shown before the approval click
without escaping (SEC-0009-F3, issue #72). The same review recorded an older
sink of the same kind: an `end_tree` read from run state reaches `git diff`
as a bare argument, so a value such as `--output=<file>` writes that file
(issue #70, item 4). The three share one cause, a value read from
hand-writable run state used without validation, and close together.

## 2. Goals

- A carried task counts as accepted only while this run's own events and the
  source run's approved plan back it, at readiness, at close, when the plan is
  presented and when the approval is recorded.
- A carried entry whose fields do not have the shape of a plan task, a run id
  and a tree id stops the run's commands before any of its text is printed.
- No tree id read from run state reaches git unless it is a full hexadecimal
  object id, and git reads it as a revision, never as an option.

## 3. Non-goals

- Items 1 to 3 of issue #70 (short-glob residual, operand-renaming programs,
  `run create` in `LEAD_ONLY_RUN`). They are tool-guard changes and go to a
  separate guard spec.
- Signing or hashing run state against hand edits in general. A hand-written
  non-carried state plus evidence still passes, as SEC-0009-F2 notes; this
  spec only stops the carried list from being a cheaper path than that one.
- Any change to how `--carry` chooses tasks at `run create` (spec 0009 R2),
  other than R1.4.
- Changing the plan contract's shape: the plan digest of every existing run
  stays the same.

## 4. User stories and acceptance criteria

### R1. As the owner, I want a carried task to stay backed by the run that carried it, so that a hand-edited manifest cannot mark work as done

- **R1.1** IF a carried entry of the manifest has no `task_carried` event in this run's `events.jsonl` with the same task, source run and accepted tree, THEN readiness and `aria run close` SHALL treat that task as pending.
- **R1.2** IF the source run of a carried entry has no approved plan (spec 0009 R2.7: stored `plan.json` matching the digest its registry-backed approval recorded), THEN readiness and `aria run close` SHALL treat that task as pending.
- **R1.3** IF the state of a carried task records an empty `delta`, THEN readiness and `aria run close` SHALL treat that task as pending.
- **R1.4** IF a task of the source run records an empty `delta`, THEN `aria run create --carry` SHALL leave that task pending.
- **R1.5** IF any carried entry fails R1.1, R1.2, R1.7, R1.8 or R1.9, THEN `aria run plan` SHALL exit non-zero with an error naming the task, and SHALL record no `plan_presented` event.
- **R1.6** IF any carried entry fails R1.1, R1.2, R1.7, R1.8 or R1.9, THEN `aria run record-approval` SHALL refuse with an error naming the task, and SHALL record no approval.
- **R1.7** IF the source run of a carried entry belongs to another spec than this run, THEN readiness and `aria run close` SHALL treat that task as pending.
- **R1.8** IF the source run's approved `plan.json` has no task with the carried task's id and the same `node_digest` as that task in this run's contract, THEN readiness and `aria run close` SHALL treat that task as pending.
- **R1.9** IF the matching `task_carried` event of R1.1 records a `node_digest` other than that task's `node_digest` in this run's contract, THEN readiness and `aria run close` SHALL treat that task as pending.

### R2. As the owner, I want a malformed carried entry refused before I see the plan, so that the approval question shows nothing it did not check

- **R2.1** IF the manifest holds `carried` and it is not an array of objects, THEN every run command that reads the run's contract SHALL exit non-zero.
- **R2.2** IF a carried entry's `task` is not the id of a task in the spec's plan, THEN every run command that reads the run's contract SHALL exit non-zero.
- **R2.3** IF a carried entry's `source_run` does not match the run id pattern, THEN every run command that reads the run's contract SHALL exit non-zero.
- **R2.4** IF a carried entry's `end_tree` is not a full hexadecimal object id (40 or 64 lowercase hex characters), THEN every run command that reads the run's contract SHALL exit non-zero.
- **R2.5** IF two carried entries name the same task, THEN every run command that reads the run's contract SHALL exit non-zero.
- **R2.6** WHEN an R2.1 to R2.5 refusal is reported, the message SHALL name the entry by its position in the list and SHALL NOT contain any of the entry's field values.

### R3. As the owner, I want tree ids read from run state never to reach git as options, so that run state cannot make git write files

- **R3.1** IF `pathsChangedSince` or `treeDelta` (`lib/run-evidence.mjs`) receives a tree argument that is not a full hexadecimal object id, THEN it SHALL throw without running git.
- **R3.2** The `git diff` calls of `pathsChangedSince` and `treeDelta` SHALL pass `--end-of-options` before their tree arguments.
- **R3.3** IF a completed, non-carried task's state records an `end_tree` such as `--output=<path>`, THEN readiness and `aria run close` SHALL treat that task as not accepted and SHALL NOT create `<path>`.
- **R3.4** IF a running task's state records a `start_tree` such as `--output=<path>`, THEN `aria run accept` SHALL exit non-zero, leave the task unaccepted and SHALL NOT create `<path>`.
- **R3.5** IF a task's state records a `start_tree` such as `--output=<path>` when `aria run cancel` runs, THEN the cancel SHALL record that task's unaccepted paths as unknown and SHALL NOT create `<path>`.

## 5. Constraints and assumptions

- `lib/**` and `bin/**` are guard code (impact rule `plugin-guard-code`):
  `security` reviews before dispatch and before done.
- Runs carried under spec 0009 already record a `task_carried` event per
  carried entry (`createCommand`), so R1.1 does not void them.
- The plan contract keeps its shape (R2 refuses, it never rewrites), so every
  recorded plan digest and approval stays valid.
- `--end-of-options` needs git 2.24 or later. The CI and local git are 2.56.
- Spec 0009 R2.11 already validates `end_tree` on the `--carry` path; this
  spec extends the same rule to every sink and to the stored list.
- Issue #72 and item 4 of issue #70 close with this spec; #70 stays open for
  items 1 to 3.

## 6. Open questions

1. ~~R1.3 and R1.4 forbid carrying a task with no changed files. Allow empty
   deltas for tasks whose `allowed_paths` is `[]`?~~ Decided by the owner
   (2026-12-05): no. A task always has content to carry; an empty delta is
   never carried.
2. ~~Should the re-check also bind the source run's spec and the task's
   `node_digest` (security pre-review SEC-0011-P2)?~~ Decided by the owner
   (2026-12-07): yes, R1.7 to R1.9.
