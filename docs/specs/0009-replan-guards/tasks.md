# Tasks: plan deadlock check, carried-over tasks and the approval-channel match

**Spec ID:** 0009
**Status:** Draft

- [ ] **T1** Write the failing tests for the deadlock rule, carry-over and the approval-channel match (`test`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4

  As in `design.md` §5, with the commands of §3. Build runs at test time in
  a temporary workspace (`.aria/` is git-ignored). Record the red run in the
  handoff; the R3.4 regression cases pass already and stay green.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/spec-graph.test.mjs
    - test/run-cli.test.mjs
    - test/tool-guard.test.mjs
  verification:
    - node --check test/spec-graph.test.mjs
    - node --check test/run-cli.test.mjs
    - node --check test/tool-guard.test.mjs
  ```

- [ ] **T2** Implement the deadlock rule and carry-over (`engine`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6

  As in `design.md` §1, R1 and R2. Its check runs only its own test files:
  `npm test` would include T3's red tool-guard tests.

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

- [x] **T3** Replace the approval-channel substring match with a token check (`engine`) → R3.1, R3.2, R3.3, R3.4 — landed by hand, outside a run, with the R3 tests of T1 (issue #49); T1, T2 and T4 still hold R1 and R2

  As in `design.md` §1, R3. It loosens a guard: keep every regression case
  of §3 denied.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - hooks/tool-guard.mjs
  verification:
    - node --test test/tool-guard.test.mjs
    - npm test
  ```

- [ ] **T4** Point the cancel-and-recreate procedure at `--carry`, and the CHANGELOG (`content`) → R2.1

  `skills/orchestrate/SKILL.md`, section "Cancelling a superseded run":
  after a cancel, re-create with `aria run create <spec> --carry <run-id>`;
  drop the steps it makes redundant. CHANGELOG Unreleased entries for
  R1 to R3.

  ```yaml task-meta
  id: T4
  depends_on: [T2, T3]
  allowed_paths:
    - skills/orchestrate/SKILL.md
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T1: the red run shows R1, R2, R3.1 to R3.3 red, R3.4 green.
- T3: the diff removes no deny path other than the substring match; every
  §3 command is in the test.

## Done criteria

- [ ] Every R#.# verified by `npm test`.
- [ ] `security` reviewed the change (impact rule `plugin-guard-code`),
  including that R3 denies everything in §3.
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
