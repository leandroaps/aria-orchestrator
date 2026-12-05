# Tasks: plan deadlock check, carried-over tasks and the approval-channel match

**Spec ID:** 0009
**Status:** Draft

- [ ] **T1** Write the failing tests for the deadlock rule, carry-over and the approval-channel match (`test`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R3.1, R3.2, R3.3, R3.4

  As in `design.md` §5, with the commands of §3. Build runs at test time in
  a temporary workspace (`.aria/` is git-ignored). Record the red run in the
  handoff; the R3 cases pass already (R3 landed, see below) and stay green:
  `node --test test/tool-guard.test.mjs` is part of this task's check, and
  T1 may not write that file (SEC-0009-P1): it is a fixed pin of R3.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/spec-graph.test.mjs
    - test/run-cli.test.mjs
  verification:
    - node --check test/spec-graph.test.mjs
    - node --check test/run-cli.test.mjs
    - node --test test/tool-guard.test.mjs
  ```

- [ ] **T2** Implement the deadlock rule and carry-over (`engine`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12

  As in `design.md` §1, R1 and R2 (including step 0, the stored
  `plan.json`). Its check runs only the test files of its own change.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/run-state.mjs
    - lib/run-controller.mjs
    - bin/aria.mjs
  verification:
    - node --test test/spec-graph.test.mjs test/run-cli.test.mjs test/cli.test.mjs
  ```

R3 is not a task of this plan: it landed by hand, outside a run, with its
tests in `test/tool-guard.test.mjs` (issue #49; `hooks/tool-guard.mjs`
`namesApprovalChannel`). No task of this plan may write
`hooks/tool-guard.mjs` (pre-dispatch security review, SEC-0009-1). T1's
check pins the R3 tests at acceptance; the closing security review judges
R3 against design §3.

- [ ] **T4** Point the cancel-and-recreate procedure at `--carry`, and the CHANGELOG (`content`) → R2.1

  `skills/orchestrate/SKILL.md`, section "Cancelling a superseded run":
  after a cancel, re-create with `aria run create <spec> --carry <run-id>`;
  name each step it drops; never drop an approval, plan-presentation or
  review step. CHANGELOG Unreleased entries for R1 to R3.

  ```yaml task-meta
  id: T4
  depends_on: [T2]
  allowed_paths:
    - skills/orchestrate/SKILL.md
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T1: the red run shows R1 and R2 red, R3 green.
- T1: every new test builds runs and approvals only in an `mkdtemp`
  repository and never resolves this repository's common dir (`.git/aria`).
- T2: carried paths reach git only as argv elements; no `..` or absolute
  delta path is used; `end_tree` and evidence `tree` are validated as hex
  tree ids before any git call; any git error means "not carried".
- T2: the diff leaves `approvalStatus`, `approvalProvenanceProblems`,
  `CONTROL_FILES`, `verifyTask` and the non-carried path of
  `completionIsValid` unchanged (SEC-0009-P4).
- T4: the `SKILL.md` diff removes no approval, plan-presentation or review
  step, and the steps it drops are the ones it names.

## Done criteria

- [ ] Every R#.# verified by `npm test`.
- [ ] `security` reviewed the change (impact rule `plugin-guard-code`),
  including that R3 denies everything in §3.
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
