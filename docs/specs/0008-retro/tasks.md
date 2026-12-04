# Tasks: retro

**Spec ID:** 0008
**Status:** Draft

- [ ] **T1** Write the failing tests for `aria retro` and the `retro` skill (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R2.13, R2.14, R2.15, R3.1

  Fixture runs under `test/fixtures/retro/`: one cancelled run with a task
  accepted on attempt 2, a task blocked after three failures of one defect
  and a task left `failed`, whose spec directory is not in the fixture
  (R1.7); one clean run in `ready_for_review`. `test/retro-cli.test.mjs`
  runs `aria retro` on them and asserts the JSON of `design.md` §1, the
  readable report, the non-zero exit for an unknown id, and that the
  fixture tree hashes the same before and after.
  `test/retro-skill.test.mjs` asserts `skills/retro/SKILL.md` exists and
  states each rule of R2, and `THIRD_PARTY_NOTICES.md` the credit of R3.1,
  as listed in `design.md` §5.

  Record the red run in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/retro-cli.test.mjs
    - test/retro-skill.test.mjs
    - test/fixtures/retro/**
  verification:
    - node --check test/retro-cli.test.mjs
    - node --check test/retro-skill.test.mjs
  ```

- [ ] **T2** Add `aria retro` and the `retro` model-policy entry (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7

  As in `design.md` §1. Read through `lib/run-state.mjs`'s readers.

  Its check runs only the CLI tests: `npm test` would include T1's skill
  tests, red until T3 (the deadlock of spec 0007's T2). T3 runs the full
  suite, which covers T2's change too.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/retro.mjs
    - bin/aria.mjs
    - lib/model-policy.mjs
  verification:
    - node --test test/retro-cli.test.mjs test/cli.test.mjs
  ```

- [ ] **T3** Write the `retro` skill, README line, CHANGELOG entry and notice (`content`) → R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R2.13, R2.14, R2.15, R3.1

  As in `design.md` §1. Adapt the method of Matt Pocock's `retro`
  (mattpocock-skills 1.3.1, MIT), not its text, and credit it in
  `THIRD_PARTY_NOTICES.md` in the file's existing format (R3.1).

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - skills/retro/SKILL.md
    - README.md
    - CHANGELOG.md
    - THIRD_PARTY_NOTICES.md
  verification:
    - node --test test/retro-skill.test.mjs test/retro-cli.test.mjs
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T1: the red run shows every R1 and R2 case red.
- T2: `aria retro` opens no file for writing and creates no directory
  (read the diff, not only the test).
- T3: the skill never tells the Lead to edit code, config, hooks, skills or
  agents; its only write is the draft spec after the owner's choice. No
  sentence is copied from the source skill.

## Manual/external verification

- R2.5, R2.6, R2.8 to R2.10, R2.13: the Lead runs `/aria-orchestrator:retro` once on run
  `20261204T023716Z-8c812a` (spec 0007, cancelled: T2 refused twice, the
  deadlock), with that session's log and pull request #44's review
  comments, and records in the pull request the
  proposals it made and what the owner kept. The tool guard false positive
  (#49) and T2's deadlock should both come out as proposals.
  (`20261204T025254Z-1f2192` recorded no defect, so it is not the test.)

## Done criteria

- [ ] Every R#.# verified by `npm test` or the manual check above.
- [ ] `security` reviewed the change (impact rule `plugin-guard-code`).
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
