# Tasks: release prepare

**Spec ID:** 0001
**Status:** Draft

- [ ] **T1** Write the failing tests for R1 to R5 (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R2.1, R2.2, R2.3, R3.1, R3.2, R3.3, R3.4, R3.5, R4.1, R4.2, R5.1, R5.2, R5.3

  One test per criterion in `test/release.test.mjs`, against temporary git
  repositories with a bare `origin`. R3.5 makes a version file read-only
  after the first rename would succeed and asserts every file is unchanged.
  Record the red run of `npm test` in the handoff. The task's own check
  only proves the file parses.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/release.test.mjs
    - test/fixtures/release/**
  verification:
    - node --check test/release.test.mjs
  ```

- [ ] **T2** Add `lib/release.mjs`, the `release` commands and the config's `release` object (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R2.1, R2.2, R2.3, R3.1, R3.2, R3.3, R3.4, R3.5, R4.1, R4.2, R5.1, R5.2, R5.3

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/release.mjs
    - lib/config.mjs
    - bin/aria.mjs
    - schema/aria.config.schema.json
  verification:
    - npm test
  ```

- [ ] **T3** Document the commands and the config in `README.md`, and add the CHANGELOG entry (`content`) → R5.1

  ```yaml task-meta
  id: T3
  depends_on: [T2]
  allowed_paths:
    - README.md
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Done criteria

- [ ] Every R#.# verified by `npm test`, with every earlier test still green.
- [ ] `aria release check` run on this repository, its output in the pull request.
- [ ] `Status:` updated in the three files.
