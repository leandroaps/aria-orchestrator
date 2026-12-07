# Tasks: re-validate the carried list and every tree id read from run state

**Spec ID:** 0011
**Status:** Implemented (run 20261207T114029Z-88efb4, commit e495485); every R#.# verified by npm test (517/517). R1.8's variant "task absent from the source plan.json" is not tested separately (editing plan.json voids its digest and trips R1.2); the node_digest-mismatch variant is. Final security review: no blocker; F2 (CHANGELOG wording) and I1 (comment drift) fixed by the Lead after close; F1 Low (the re-check does not tie the carried entry to a completion recorded in the source run) open in issue #80

- [x] **T1** Write the failing tests for the carried list and the tree-id sinks (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4, R3.5

  As in `design.md` §5. Every repository, run and approval is built in an
  `mkdtemp` directory; no test resolves this repository's common dir. Each
  R3 case asserts that the `--output=` target file does not exist afterwards.
  R3.2 is tested through an exported pure argv builder or a source-text
  assertion, never by swapping `hardenedGit` (SEC-0011-P5).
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

- [x] **T2** CHANGELOG entries (`content`) → R1.1, R2.6, R3.3

  Under Unreleased, Security: the carried list is re-validated after
  `create` (#72, SEC-0009-F2/F3); tree ids from run state never reach git as
  options (#70 item 4). It runs before the engine task so that task's
  `npm test` is the first full-suite run after T1's red tests (spec 0009 R1);
  its own check leaves the suite out for the same reason.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - CHANGELOG.md
  verification:
    - node bin/aria.mjs validate contracts
  ```

- [x] **T3** Validate the carried list and the tree ids (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3, R3.4, R3.5

  As in `design.md` §1 and §2.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - lib/run-state.mjs
    - lib/run-controller.mjs
    - lib/run-evidence.mjs
  verification:
    - npm test
  ```

## Lead checks before accepting

- T1: the red run shows R1, R2 and R3 red; no other test turns red.
- T3: the diff leaves `approvalStatus`, `approvalProvenanceProblems`,
  `CONTROL_FILES`, `verifyTask` and `planContract`'s contract shape unchanged
  (plan digests must not move).
- T3: no refusal message interpolates a carried entry's field value (R2.6).
- T3: the `TREE_ID` check runs before `pathsChangedSince`'s early return and
  before any `hardenedGit` call in `treeDelta`; `withoutConcurrentWork`
  skips an invalid tree (claims nothing) instead of catching and claiming.
- T3: every `git diff` in `lib/run-evidence.mjs` that takes a tree id has
  `--end-of-options` before it.

## Done criteria

- [x] Every R#.# verified by `npm test`.
- [x] `security` reviewed the plan before dispatch and the change before
  done (impact rule `plugin-guard-code`).
- [x] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
