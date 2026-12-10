# Tasks: keep the approved plan, explain the carry, reserve the plan commands

**Spec ID:** 0014
**Status:** Implemented (run 20261209T004016Z-ba2467, commit dd0f6d1; every R#.# verified by npm test, 608/608). R4.9 and R4.10 added after the final security review and fixed by the Lead outside the run (826137d, e34aa4d), with SEC-0014-F2 to F4 and R1, R3, R4; accepted residuals in design.md §4: obfuscated invocations and unlisted wrappers (SEC-0014-R2), the controller exemption covering every controller step (SEC-0014-P2)

- [x] **T1** Write the failing tests (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4, R4.1, R4.2, R4.3, R4.4, R4.5, R4.6, R4.7, R4.8; landed in the three test files (dd0f6d1), red run of 15 tests recorded in the handoff

  As in `design.md` §5. Every repository, run and approval is built in an
  `mkdtemp` directory; no test resolves this repository's common dir. The
  issue #88 scenario (approve, then `run plan` with another plan, cancel,
  `run create --carry`) is one test that must carry the accepted task.
  R2.2 asserts every `reason` is in the fixed list of `design.md` §2.
  Record the red run in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/run-state.test.mjs
    - test/run-cli.test.mjs
    - test/tool-guard.test.mjs
  verification:
    - node --check test/run-state.test.mjs
    - node --check test/run-cli.test.mjs
    - node --check test/tool-guard.test.mjs
  ```

- [x] **T2** Orchestrate skill and CHANGELOG (`content`) → R2.1, R4.1, R4.3; landed in `skills/orchestrate/SKILL.md`, `CHANGELOG.md` (dd0f6d1)

  `skills/orchestrate/SKILL.md`, the `--carry` section: `run create` now
  lists `not_carried` with a reason per task; read it before replanning.
  The same section, or the step that runs `run plan`: `run create`,
  `run plan` and `usage` are refused to subagents other than the `aria-plan`
  controller (and `usage` to every subagent). `CHANGELOG.md`, under
  Unreleased: Fixed #88, Security #80, #89 and #70 item 3. It runs before the
  engine task so that task's `npm test` is the first full-suite run after
  T1's red tests; its own check leaves the suite out for the same reason.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - skills/orchestrate/SKILL.md
    - CHANGELOG.md
  verification:
    - node bin/aria.mjs validate contracts
  ```

- [x] **T3** Approved plan, carry reasons, source completion and guard rules (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4, R4.1, R4.2, R4.3, R4.4, R4.5, R4.6, R4.7, R4.8; landed in `lib/run-state.mjs`, `lib/run-controller.mjs`, `hooks/tool-guard.mjs` (dd0f6d1), accepted at attempt 3

  As in `design.md` §1 and §2. Make T1's tests green without editing them;
  a test that looks wrong goes back to `test`.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - lib/run-state.mjs
    - lib/run-controller.mjs
    - hooks/tool-guard.mjs
  verification:
    - node --test test/run-state.test.mjs test/run-cli.test.mjs test/tool-guard.test.mjs
    - npm test
  ```

## Lead checks before accepting

- T1: the red run fails on the missing `approved-plan.json`, `not_carried`,
  the R3 checks and the R4 guard rules, not for another reason; no other
  test turns red.
- T1 (SEC-0014-P5): every repository root comes from an `mkdtemp`
  directory (`test/helpers/`); no test calls `recordApproval`,
  `appendApproval` or `resolveCommonDir` with this repository's root or
  `process.cwd()`.
- T2 (SEC-0014-P4): the `skills/orchestrate/SKILL.md` diff stays in the
  `--carry` section and the step that runs `run create`/`run plan`; the
  approval, `record-approval`, close-out and `usage` text is unchanged.
- Every accept and the close (SEC-0014-P3): `aria run status <run-id>
  --json` shows `plan_digest_current` equal to `plan_digest_recorded`; the
  spec files are not edited before `aria run close`.
- T3: the diff leaves `planContract`, `planDigest`, `CONTROL_FILES`,
  `approvalProvenanceProblems` and `verifyTask` unchanged (plan digests and
  existing approvals must not move).
- T3: `approved-plan.json` is written only in `recordApproval`; `presentPlan`
  does not mention it.
- T3: no `reason` or refusal text interpolates a value read from run state
  (R2.2, R3.3).
- T3: the controller exemption compares the raw `agent_type` with
  `aria-orchestrator:controller`, not the result of `actorOf` (R4.1).
- T3: `LEAD_ONLY_RUN` and its message are unchanged (R4.6).

## Manual/external verification

- R4.9, R4.10: added after the run's final security review (SEC-0014-F1)
  and implemented by the Lead outside the run (next section). Verified by
  `node --test test/tool-guard.test.mjs`: red against the run's guard, green
  after the fix.

## Landed outside the run

After the final security review of run 20261209T004016Z-ba2467, the owner
chose to fix its findings in this pull request, by the Lead, outside the run
(as for spec 0009 R3 and spec 0011 F2):

- SEC-0014-F1 (Medium) → R4.9, R4.10: `ariaSubcommands` in
  `hooks/tool-guard.mjs` reaches the program past assignments, `!`,
  reserved words, prefixes and wrappers, cuts the line at `&`, subshells,
  groups and command substitution, and skips the value of the CLI's
  value-taking options; the lead-only run commands go through the same
  reader. Tests in `test/tool-guard.test.mjs` (red against the run's guard,
  green after).
- SEC-0014-F2 (Low): the controller exemption described as every workflow
  control step in `skills/orchestrate/SKILL.md` and `CHANGELOG.md`.
- SEC-0014-F3 (Low): the shipped check order recorded in `design.md` §2
  and §4; no code change.
- SEC-0014-F4 (Low): `recordApproval` writes `approved-plan.json` before
  saving the approved manifest.
- Security re-review of that fix: SEC-0014-R1 (Low) and R3 (Low) fixed by
  a quote-aware reader in `hooks/tool-guard.mjs` (`commandPieces`,
  redirections dropped, `time`/`command`/`exec`/`nohup`/`sudo` as wrappers,
  `sh -c` read again); R2 (Info) recorded as a residual in `design.md` §4;
  R4 (Info) fixed in the `design.md` §2 table.

## Done criteria

- [x] `npm test` green (608 tests).
- [x] Every R#.# verified by `npm test` (R4.9, R4.10 by the tests listed under Manual/external verification).
- [x] `security` reviewed the plan before dispatch and the change before
  done (impact rule `plugin-guard-code`: `lib/**`, `hooks/**`, `skills/**`),
  and re-reviewed the Lead's fixes (no blocker).
- [x] After `aria run close`: `aria usage` table in the pull request, version
  bumped and CHANGELOG section written (`CLAUDE.md`), `Status:` updated in
  the three files, issues #80, #88 and #89 referenced to close, #70 item 3
  noted as done.
- [x] The draft pull request marked ready for review (PR #90).
