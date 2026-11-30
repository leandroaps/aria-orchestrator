# Tasks: help

**Spec ID:** 0004
**Status:** Draft

- [ ] **T1** Write the failing tests for R1.1 to R1.6 and R2 (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3

  `test/help-skill.test.mjs`: the skill exists with `disable-model-invocation:
  true` (R1.1, R1.6); every skill folder is named once, in exactly one
  group, and nothing else is named (R1.2, R1.3, R2.1 to R2.3); the body
  tells Claude to run `aria --help` and holds no line of its output
  (R1.4); the first steps are present in order (R1.5); the frontmatter
  keys are exactly `name`, `description`, `effort` and
  `disable-model-invocation`, so no `allowed-tools` widens what the skill
  may run (R1.6). R2.1 to R2.3 are
  also tested on a fixture skill tree, so each failure message is proven.
  Record the red run of `npm test` in the handoff. The task's own check
  only proves the file parses.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/help-skill.test.mjs
    - test/fixtures/help/**
  verification:
    - node --check test/help-skill.test.mjs
  ```

- [ ] **T2** Add `help` to the model policy (`engine`) → R1.1

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/model-policy.mjs
  verification:
    - node bin/aria.mjs validate contracts
  ```

- [ ] **T3** Write the `help` skill, its README line, the CHANGELOG entry and the spec's `Status:` (`content`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6

  ```yaml task-meta
  id: T3
  depends_on: [T2]
  allowed_paths:
    - skills/help/SKILL.md
    - README.md
    - CHANGELOG.md
    - docs/specs/0004-help/requirements.md
    - docs/specs/0004-help/design.md
    - docs/specs/0004-help/tasks.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Done criteria

- [ ] Every R#.# verified by `npm test`, with every earlier test still green.
- [ ] `/aria-orchestrator:help` run once in a session, its output in the pull request.
- [ ] `Status:` updated in the three files.
