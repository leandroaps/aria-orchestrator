# Tasks: retro

**Spec ID:** 0008
**Status:** Draft

- [ ] **T1** Write the failing tests for `aria retro` and the `retro` skill (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7

  Fixture runs under `test/fixtures/retro/`: one cancelled run with a task
  accepted on attempt 2, a task blocked after three failures of one defect
  and a task left `failed`; one clean closed run. `test/retro-cli.test.mjs`
  runs `aria retro` on them and asserts the JSON of `design.md` §1, the
  readable report, the non-zero exit for an unknown id, and that the
  fixture tree hashes the same before and after.
  `test/retro-skill.test.mjs` asserts `skills/retro/SKILL.md` exists and
  states each rule of R2, as listed in `design.md` §5.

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

- [ ] **T2** Add `aria retro` and the `retro` model-policy entry (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6

  As in `design.md` §1. Read through `lib/run-state.mjs`'s readers.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/retro.mjs
    - bin/aria.mjs
    - lib/model-policy.mjs
  verification:
    - node --test test/retro-cli.test.mjs test/cli.test.mjs
    - npm test
  ```

- [ ] **T3** Write the `retro` skill, its report strings, README line and CHANGELOG entry (`content`) → R1.6, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7

  As in `design.md` §1. Open question 1 is settled before this task; if
  text is adapted from the source, its attribution goes in
  `THIRD_PARTY_NOTICES.md`.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - skills/retro/SKILL.md
    - locales/**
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
- T2: `aria retro` opens no file for writing (read the diff, not only the
  test).
- T3: the skill never tells the Lead to edit code, config, hooks, skills or
  agents; its only write is the draft spec after the owner's choice.

## Manual/external verification

- R2.5, R2.6: the Lead runs `/aria-orchestrator:retro` once on run
  `20261203T231929Z-73000b` (spec 0006) and records in the pull request
  the proposals it made and what the owner kept.

## Done criteria

- [ ] Every R#.# verified by `npm test` or the manual check above.
- [ ] `security` reviewed the change (impact rule `plugin-guard-code`).
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
