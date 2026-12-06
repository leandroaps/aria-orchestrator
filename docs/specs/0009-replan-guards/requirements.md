# Requirements: plan deadlock check, carried-over tasks and the approval-channel match

**Spec ID:** 0009
**Status:** Implemented (run 20261205T144602Z-ac28e2, commit 9494886); every R#.# verified by npm test (498/498). R3 landed by hand outside the run (issue #49) and is pinned by test/tool-guard.test.mjs; R3.2 carries the accepted short-glob residual (design §4, issue #70). Approvals recorded under the 0.2.2 controller go void once this code is installed (node_digest changes every plan digest; fails closed). Final security review: F1 Medium fixed by the Lead outside the run (revert of the .gitignore line, owner's choice to keep .claude/settings.json local now via .git/info/exclude); F2, F3 Low open in issue #72

## 1. Summary

The first retro (spec 0008's manual check, run on run
`20261204T023716Z-8c812a` of spec 0007) kept three proposals. That run was
cancelled because T2's check ran the whole suite, which held T1's tests for
T3, red until T3: a plan that could never pass. The cancel-and-recreate
cycle then re-ran a task already accepted and needed another approval click,
and the tool guard refused a harmless test command because its arguments
named a test file. The owner noted that approval clicks repeated and that
the waiting and cost were too high. This spec turns the three proposals into
one check and two guard changes.

## 2. Goals

- A plan whose full-suite check would run tests that stay red until a later
  task is refused by `aria validate graph`, before any approval click.
- After a cancelled run, a new run of the same spec can carry over the
  tasks the old run accepted and whose change is committed, so they are not
  dispatched again.
- The tool guard denies Bash access to the approval channel's files and no
  longer denies a command that only names a test file.

## 3. Non-goals

- Skipping tasks marked `[x]` in `tasks.md` (the other option of issue #48).
  Carry-over is decided from the controller's own record of an accepted
  task, not from a checkbox a person or agent can edit.
- The other tool guard false positive seen in spec 0008's run (the `>` of an
  e-mail address in a commit message read as a redirect). It was not in the
  retro's run; it can come from a later retro.
- Any change to the approval flow itself: the question hook, the prompt hook
  and the registry stay as they are.
- Full-suite commands other than `npm test` (design §4).

## 4. User stories and acceptance criteria

### R1. As the owner, I want a plan that would deadlock refused before I approve it, so that a run does not fail on a plan defect

Here a test task is a task owned by the `test` agent, and a full-suite task
is a task whose `verification` contains the command `npm test`.

- **R1.1** IF a full-suite task T has an ancestor test task A (through `depends_on`) that cites a requirement also cited by a writer task W that is neither T nor an ancestor of T, THEN `aria validate graph` SHALL report a finding naming T, A, W and the shared requirement.
- **R1.2** WHEN `aria validate graph` reports an R1.1 finding, it SHALL exit non-zero, as for any other graph finding.
- **R1.3** IF every writer task citing a requirement of T's ancestor test tasks is T or an ancestor of T, THEN `aria validate graph` SHALL report no R1.1 finding.
- **R1.4** WHEN `aria run create` runs on a spec with an R1.1 finding, it SHALL refuse to create the run, as it does for other graph problems.

### R2. As the owner, I want a re-created run to keep the tasks already accepted, so that a re-plan does not redo them

- **R2.1** WHEN `aria run create <spec> --carry <run-id>` runs, the new run SHALL record as accepted every task that was accepted in `<run-id>` and whose changed files have, at `HEAD`, the content the controller accepted.
- **R2.2** IF a task accepted in `<run-id>` has a changed file whose content at `HEAD` differs from the accepted content, or that is uncommitted, THEN the new run SHALL leave that task pending.
- **R2.3** IF `<run-id>` belongs to another spec, or is not `cancelled` or `failed`, THEN `aria run create` SHALL refuse with an error naming the reason and create no run.
- **R2.4** IF a carried task's `task-meta` (owner, `depends_on`, `allowed_paths`, `verification`) or its cited requirements differ between the old run's plan and the new spec, THEN the new run SHALL leave that task pending.
- **R2.5** WHEN `aria run plan` presents a run with carried tasks, it SHALL list each carried task with the run it came from, and the plan digest SHALL cover the carried set.
- **R2.6** WHEN a task is carried, the new run's events SHALL record a `task_carried` event with the task, the source run and the accepted digest.
- **R2.7** IF the source run's stored plan does not match the plan digest its approval recorded in the approval registry, or the source run has no such stored plan, THEN `aria run create --carry` SHALL carry no task from it (fail closed).
- **R2.8** IF a task of the source run has no `task_completed` event, or its recorded evidence did not pass on the tree it was accepted at, THEN the new run SHALL leave that task pending.
- **R2.9** IF a changed path in a source task's record is absolute or contains a `..` component, THEN the new run SHALL leave that task pending.
- **R2.10** The new run SHALL count a carried task as accepted only while it is in the approved contract's carried list with the same source run and accepted tree, and its files still have the accepted content at `HEAD` when readiness and `run close` are checked.
- **R2.11** IF a source task's `end_tree`, or the `tree` of its evidence, is not a full hexadecimal object id naming a tree object in the repository, or any git call made to decide its carry fails, THEN the new run SHALL leave that task pending; no value read from run state SHALL reach git as an option.
- **R2.12** WHEN `aria run create --carry` finds a task otherwise carriable, it SHALL run that task's `verification` at `HEAD` and carry the task only if every command passes; otherwise the task stays pending.

### R3. As the Lead, I want the tool guard to deny the approval channel and nothing else, so that test commands are not refused

- **R3.1** IF a Bash command names `prompt-hook.mjs`, `question-hook.mjs`, `approval-registry.mjs` or `approval-events.jsonl` as a path or as a path's last component, THEN the tool guard SHALL deny it.
- **R3.2** IF a Bash command names the approval channel through a glob, a variable or a quoted fragment that can expand to one of the R3.1 names (for example `approval-ev*`, `prompt-h?ok`), THEN the tool guard SHALL deny it, except a glob that keeps fewer than three characters of fixed text (for example `hooks/q*`): that residual is accepted in design §4 and tracked for a follow-up spec.
- **R3.3** WHEN a Bash command names only test files such as `test/prompt-hook.test.mjs` or `test/question-hook.test.mjs`, and nothing R3.1 or R3.2 denies, the tool guard SHALL NOT deny it for the approval channel.
- **R3.4** Every command the approval-channel rule denies before this spec, other than those of R3.3, SHALL still be denied (regression list in design §3).

## 5. Constraints and assumptions

- `lib/**`, `hooks/**` and `bin/**` are guard code: `security` reviews before
  dispatch and before done. R3 loosens a guard: the pre-dispatch review
  must judge R3.2 complete.
- The controller already stores, per accepted task, the change it accepted
  (`.aria/runs/<id>/tasks/<T>.json` and `evidence/`); R2 reads that record and
  never a handoff.
- Run files keep the shape of 0.1.0 plus specs 0006 to 0008.
- Issue #48 (carry-over) and #49 (guard match) close with this spec.

## 6. Open questions

1. R1 knows tests only through the owner `test`. A project whose test
   writer has another name gets no R1 finding. Acceptable for now, or should
   the config name the test agent?
2. ~~R2.1 compares file content at `HEAD`. Should a carried task also require
   that its verification still passes at `HEAD`?~~ Decided by the owner
   (2026-12-05, after security pre-review SEC-0009-P3): yes, R2.12.

## 7. Evidence (from the retro)

Quoted from the retro of run `20261204T023716Z-8c812a`, as the owner saw
them:

- Defects `95e5692fa4a0cd82` and `eff5c42cd4904034` (T2):
  `verification failed: npm test (exit 1)`.
- Session log, line 1012: `aria run cancel 20261204T023716Z-8c812a --reason "Plan defects: T2 verification includes T3's red tests; T1 run-cli cases hit noProgress. Owner chose to re-plan."`
- Session log, line 1025: `The two run-cli R1.2 cases refuse three times on an unchanged tree and hit the no-progress rule; the re-planned T1 fixes them.`
- Session log, line 1034: `PreToolUse:Bash hook error: [aria tool-guard] the approval channel is not called through Bash`
- Owner note 1: approval clicks repeated. Owner note 2: waiting and cost
  felt too high.
