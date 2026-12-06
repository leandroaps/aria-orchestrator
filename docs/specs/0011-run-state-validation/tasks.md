# Tasks: re-validate the carried list and every tree id read from run state

**Spec ID:** 0011
**Status:** Draft

- [ ] **T1** Write the failing tests for the carried list and the tree-id sinks (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4, R3.5

  As in `design.md` §5. Every repository, run and approval is built in an
  `mkdtemp` directory; no test resolves this repository's common dir. Each
  R3 case asserts that the `--output=` target file does not exist afterwards.
  Record the red run in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/run-cli.test.mjs
    - test/run-evidence.test.mjs
  verification:
    - node --check test/run-cli.test.mjs
    - node --check test/run-evidence.test.mjs
  ```

- [ ] **T2** Validate the carried list and the tree ids (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4, R3.5

  As in `design.md` §1 and §2.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/run-state.mjs
    - lib/run-controller.mjs
    - lib/run-evidence.mjs
  verification:
    - node --test test/run-cli.test.mjs test/run-evidence.test.mjs test/run-state.test.mjs test/cli.test.mjs
  ```

- [ ] **T3** CHANGELOG entries (`content`) → R1.1, R2.6, R3.3

  Under Unreleased, Security: the carried list is re-validated after
  `create` (#72, SEC-0009-F2/F3); tree ids from run state never reach git as
  options (#70 item 4).

  ```yaml task-meta
  id: T3
  depends_on: [T2]
  allowed_paths:
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T1: the red run shows R1, R2 and R3 red; no other test turns red.
- T2: the diff leaves `approvalStatus`, `approvalProvenanceProblems`,
  `CONTROL_FILES`, `verifyTask` and `planContract`'s contract shape unchanged
  (plan digests must not move).
- T2: no refusal message interpolates a carried entry's field value (R2.6).
- T2: every `git diff` in `lib/run-evidence.mjs` that takes a tree id has
  `--end-of-options` before it.

## Done criteria

- [ ] Every R#.# verified by `npm test`.
- [ ] `security` reviewed the plan before dispatch and the change before
  done (impact rule `plugin-guard-code`).
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
