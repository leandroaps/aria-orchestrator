# Tasks: release skill

**Spec ID:** 0003
**Status:** Draft

- [ ] **T1** Write the failing tests for R1 (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5

  One test per criterion in `test/release-verify.test.mjs`, with a stub
  `gh` on the `PATH` that prints a fixed release. Record the red run of
  `npm test` in the handoff. The task's own check only proves the file
  parses.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/release-verify.test.mjs
  verification:
    - node --check test/release-verify.test.mjs
  ```

- [ ] **T2** Add `aria release verify` and the skill's effort in the model policy (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R2.1

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/release.mjs
    - bin/aria.mjs
    - lib/model-policy.mjs
  verification:
    - npm test
  ```

- [ ] **T3** Write the `release` skill, the `orchestrate` reminder, the notice and the install section, and list `release` in `help` when spec 0004 has landed (`content`) → R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R3.1, R3.2, R3.3

  ```yaml task-meta
  id: T3
  depends_on: [T2]
  allowed_paths:
    - skills/release/SKILL.md
    - skills/orchestrate/SKILL.md
    - skills/help/SKILL.md
    - THIRD_PARTY_NOTICES.md
    - README.md
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Manual/external verification

- R2.2 end to end: the owner runs the skill for v0.2.0 of this repository;
  the Lead records the result in the pull request that closes the spec.

## Done criteria

- [ ] Every R#.# verified by `npm test` or `validate contracts`, with every earlier test still green.
- [ ] v0.2.0 released through the skill.
- [ ] `Status:` updated in the three files.
