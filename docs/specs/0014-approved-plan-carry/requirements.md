# Requirements: keep the approved plan, explain the carry, reserve the plan commands

**Spec ID:** 0014
**Status:** Implemented (run 20261209T004016Z-ba2467, commit dd0f6d1; every R#.# verified by npm test, 608/608). R4.9 and R4.10 added after the final security review and fixed by the Lead outside the run (826137d, e34aa4d), with SEC-0014-F2 to F4 and R1, R3, R4; accepted residuals in design.md §4: obfuscated invocations and unlisted wrappers (SEC-0014-R2), the controller exemption covering every controller step (SEC-0014-P2)

## 1. Summary

When spec 0013 resumed on 2026-12-08, `aria run create --carry` carried
nothing (`carried: []`), although T1 and T3 had been accepted and committed in
the cancelled source run `20261207T142334Z-b0ca38` (issue #88). A review
subagent had run `run plan` with the repository CLI after the approval
(SEC-0013-P7, issue #89). That rewrote `plan.json` to another digest, and
`approvedSourcePlan` then refused the source and dropped every task without
saying why.

This spec makes four changes:

- the plan the owner approved is kept apart from the plan last presented;
- `--carry` says why each task was not carried;
- a carried entry must match a completion the source run itself recorded
  (SEC-0011-F1, issue #80);
- `run create`, `run plan` and `usage` are refused to subagents, except
  that the plugin's own `controller` agent may still run `run create` and
  `run plan`, because the `aria-plan` workflow needs it (issue #89; issue
  #70, item 3).

## 2. Goals

- Running `run plan` again after an approval never changes which plan
  `--carry` treats as the source run's approved plan.
- Every task of the new plan appears in the output of `run create --carry`,
  either as carried or with a fixed reason why it was not.
- A carried entry counts only if the source run recorded the task as
  completed (or carried) at the same `end_tree`.
- A subagent other than `aria-orchestrator:controller` cannot run
  `run create` or `run plan`, and no subagent can run `aria usage`.

## 3. Non-goals

- Items 1 and 2 of issue #70 (short-glob residual, operand-renaming
  programs). They stay for a separate tool-guard spec. Item 4 was closed by
  spec 0011.
- Issue #82 (`lead` as a task owner in `aria validate graph`). It needs the
  owner's decision first.
- Issues #85, #86 and #87 (hardening `aria usage`). They go to a separate
  spec.
- Any change to the plan contract's shape or to `planDigest`: existing runs
  keep their plan digests and approvals.
- Re-running a carried task's verification in the re-check of R3. Spec 0009
  R2.12 already runs it at `run create`.
- Copying `approved-plan.json` into runs approved before this spec. Those
  runs keep today's behaviour (R1.4).
- Detecting `run create`, `run plan` or `usage` hidden behind obfuscation
  (variables, `eval`, aliases). The guard stays a textual heuristic; the
  controller's checks remain the guarantee.

## 4. User stories and acceptance criteria

### R1. As the owner, I want the plan I approved kept as I approved it, so that a later `run plan` cannot lose the work the approval covered

- **R1.1** WHEN `aria run record-approval` records an approval, the system
  SHALL write `approved-plan.json` in the run directory, holding the plan
  contract whose `planDigest` equals the recorded `approval.digest`.
- **R1.2** WHEN `aria run plan` runs on a run that has a recorded approval,
  the system SHALL leave `approved-plan.json` byte-for-byte unchanged,
  whatever digest the presented plan has.
- **R1.3** WHEN `--carry` reads a source run that has `approved-plan.json`,
  the system SHALL take the source's approved plan from `approved-plan.json`
  and not from `plan.json`.
- **R1.4** IF a source run has no `approved-plan.json` (approved before this
  spec), THEN the system SHALL read `plan.json`, as it does today.
- **R1.5** IF `approved-plan.json` does not hash to the manifest's
  `approval.digest`, THEN the system SHALL treat the source run as having no
  approved plan. It SHALL NOT fall back to `plan.json`.
- **R1.6** WHEN a later approval of the same run is recorded (after a
  replan), the system SHALL replace `approved-plan.json` with the newly
  approved plan.

### R2. As the Lead, I want `--carry` to say why a task was not carried, so that `carried: []` is never left unexplained

- **R2.1** WHEN `aria run create <spec> --carry <run-id>` succeeds, the
  system SHALL return `not_carried`, a list of `{ task, reason }` with one
  entry for every task of the new plan that is not in `carried`.
- **R2.2** The system SHALL take each `reason` from a fixed list defined in
  `design.md` §2. No reason SHALL contain text read from run state.
- **R2.3** IF the source run has no approved plan (R1.4, R1.5, or a failed
  approval provenance check), THEN the system SHALL give every task the
  reason `source run has no approved plan`.
- **R2.4** WHEN a task is skipped at one of the checks of `carriedTasks`
  (task changed, no verification, not completed, empty delta, evidence not
  proving the tree, delta not holding, verification red at HEAD), the system
  SHALL give that task the reason of the first check it failed.
- **R2.5** IF deciding a task throws, THEN the system SHALL give that task
  the reason `could not be decided`, and it SHALL NOT carry it (spec 0009
  R2.11).
- **R2.6** WHEN `--carry` is not given, the system SHALL NOT add
  `not_carried` to the output of `run create`.

### R3. As the owner, I want a carried entry tied to what the source run actually completed, so that a hand-added entry cannot mark a task accepted that never ran

- **R3.1** IF the source run's `events.jsonl` holds no `task_completed` and
  no `task_carried` event for the entry's task, THEN the re-check of the
  carried list (`carriedEntryProblem`) SHALL report the entry as not backed.
- **R3.2** IF the source run's task state for the entry's task is missing,
  is not `completed`, or has an `end_tree` other than the entry's
  `end_tree`, THEN the re-check SHALL report the entry as not backed.
- **R3.3** WHEN the re-check reports an entry as not backed under R3.1 or
  R3.2, `run plan`, `run record-approval`, readiness and `run close` SHALL
  refuse as they do for the other problems of spec 0011 R1. The refusal
  text SHALL NOT include any field value of the entry (spec 0011 R2.6).
- **R3.4** WHEN a task carried legitimately by `run create --carry` is
  re-checked, the re-check SHALL report no problem for it. The legitimate
  carry SHALL keep working.

### R4. As the owner, I want the commands that move a plan or read my session logs reserved to the main session, so that a reviewer cannot move a digest or write `usage.json`

- **R4.1** IF a subagent whose `agent_type` is not exactly
  `aria-orchestrator:controller` runs `aria run create` or `aria run plan`
  (as `aria …` or `node …/aria.mjs …`), THEN the tool guard SHALL deny the
  call with a reason naming the main session.
- **R4.2** WHEN the subagent `aria-orchestrator:controller` runs
  `aria run create` or `aria run plan`, the tool guard SHALL NOT deny it on
  this account. The `aria-plan` workflow keeps working.
- **R4.3** IF any subagent, `aria-orchestrator:controller` included, runs
  `aria usage` (as `aria usage …` or `node …/aria.mjs usage …`), THEN the
  tool guard SHALL deny the call.
- **R4.4** WHEN the main session runs `aria run create`, `aria run plan` or
  `aria usage`, the tool guard SHALL NOT deny it on this account.
- **R4.5** WHEN any subagent runs `aria run status <run-id>`, the tool guard
  SHALL NOT deny it on this account. The read-only status the reviewers use
  stays open.
- **R4.6** IF a subagent runs `aria run record-approval`, `resume`,
  `recover-lock`, `cancel` or `select`, THEN the tool guard SHALL keep
  denying it, the controller included, as it does today.
- **R4.7** IF the command of R4.1 or R4.3 is written with quoted words
  (`aria run 'plan'`, `aria "run" plan`, `aria 'usage'`), with options before
  the subcommand (`aria --json usage`), or across a backslash line
  continuation, THEN the tool guard SHALL deny it as in R4.1 or R4.3.
- **R4.8** WHEN a subagent runs a command in which `run plan`, `run create`
  or `usage` appears only as an argument of another program (for example
  `aria run status <run-id> | grep 'run plan'`), the tool guard SHALL NOT
  deny it on this account.
- **R4.9** IF the command of R4.1 or R4.3 is written with a value-taking
  option before or inside the subcommand (`aria --root . run plan`), with a
  redirection anywhere in it (`aria 2>&1 run plan`), with the subcommand
  quoted as one word (`aria 'run plan'`), behind an assignment (quoted
  values included), `!` or a reserved word, behind a wrapper program and
  its options (`time -p`, `nohup`, `command`, `exec`, `sudo`, `env`,
  `xargs`, `timeout`, `node <options>`, `npx`), inside the `-c` string of
  `sh`, `bash` or `zsh`, or inside a subshell, a group, a command
  substitution or after `&`, THEN the tool guard SHALL deny it as in R4.1 or
  R4.3 (SEC-0014-F1, SEC-0014-R1).
- **R4.10** IF a subagent runs a command of R4.6 in a form of R4.7 or R4.9,
  THEN the tool guard SHALL deny it as in R4.6.

## 5. Constraints and assumptions

- Claude Code gives a subagent's hook payload `agent_type` as
  `<plugin>:<agent>` for plugin agents (the tool guard's `actorOf` already
  relies on this). A generic agent (`general-purpose`, `claude`) cannot claim
  the `aria-orchestrator:controller` type.
- Only the `aria-plan` workflow runs `run create` and `run plan` from a
  subagent (`workflows/aria-plan.js`, Graph phase). `aria-execute` and
  `aria-review` run only `run status`, and `aria usage` runs only in the
  main session (orchestrate skill, step 12). If another caller exists, R4.1
  breaks it.
- `approved-plan.json` sits under the run directory, which subagents already
  cannot write (`RUN_STATE` in the tool guard).

## 6. Open questions

- None blocking. Possible later choice for the owner: whether `run plan`
  should refuse outright once a run is approved and the presented digest is
  unchanged. Not needed for R1, because the approved plan no longer lives in
  `plan.json`.
