# Tasks: retro

**Spec ID:** 0008
**Status:** Implemented (run 20261204T143223Z-78b368, commit 272e517); every R#.# verified by npm test (450/450); manual retro on run 20261204T023716Z-8c812a done from the repo's skill (the installed plugin 0.1.0 has no retro skill yet): 3 proposals kept, drafted as spec 0009; final security review: Low only, tracked in issues #52 to #54

- [x] **T1** Write the failing tests for `aria retro` and the `retro` skill (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R1.10, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R2.13, R2.14, R2.15, R2.16, R2.17, R2.18, R2.19, R2.20, R2.21, R2.22, R3.1 — tests landed in 7eccd28 (run 20261204T134832Z-762744); re-verified with no change in run 20261204T143223Z-78b368

  No static fixtures: `.aria/` is git-ignored at any depth, so they would
  be missing from the verification snapshot. `test/retro-cli.test.mjs`
  builds its runs at test time in a temporary workspace (as
  `createWorkspace` in `test/helpers/workspace.mjs` does): one cancelled
  run with a task accepted on attempt 2, a task blocked after three
  failures of one defect and a task left `failed`, whose spec directory
  is absent (R1.7), one finding holding `\u001b` and `\u009b` (R1.8, R1.10); one clean run in
  `ready_for_review`; one run with no `tasks/` and no `defects.json`. It
  runs `aria retro` on them and asserts the JSON of `design.md` §1, the
  readable report and the `--json` output with neither character raw, the non-zero exit and no
  report for an unknown id and for `../x`, and that a hash of file
  contents and directory entries of the whole workspace, `.git`
  included, is the same before and after.
  `test/retro-skill.test.mjs` asserts `skills/retro/SKILL.md` exists and
  states each rule of R2, that its frontmatter holds exactly the keys of
  R2.20, and `THIRD_PARTY_NOTICES.md` the credit of R3.1,
  as listed in `design.md` §5.

  Record the red run in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/retro-cli.test.mjs
    - test/retro-skill.test.mjs
  verification:
    - node --check test/retro-cli.test.mjs
    - node --check test/retro-skill.test.mjs
  ```

- [x] **T2** Add `aria retro` and the `retro` model-policy entry (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R1.10 — landed in 51f22d9 (run 762744, attempt 2: attempt 1 refused for evidence keys only); re-verified in run 78b368

  As in `design.md` §1.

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

- [x] **T3** Write the `retro` skill, its line in the `help` skill, README line, CHANGELOG entry and notice (`content`) → R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R2.13, R2.14, R2.15, R2.16, R2.17, R2.18, R2.19, R2.20, R2.21, R2.22, R3.1 — landed in 272e517 (run 78b368); two earlier attempts in run 762744 found the help-skill plan defects that T4 and the help line fix

  As in `design.md` §1. Adapt the method of Matt Pocock's `retro`
  (mattpocock-skills 1.3.1, MIT), not its text, and credit it in
  `THIRD_PARTY_NOTICES.md` in the file's existing format (R3.1). List the
  new skill in `skills/help/SKILL.md`, in one of its groups:
  `test/help-skill.test.mjs` requires every skill there (added after run
  20261204T134832Z-762744's T3 attempt 1 found it missing).

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2, T4]
  allowed_paths:
    - skills/retro/SKILL.md
    - skills/help/SKILL.md
    - README.md
    - CHANGELOG.md
    - THIRD_PARTY_NOTICES.md
  verification:
    - node --test test/retro-skill.test.mjs test/retro-cli.test.mjs
    - npm test
    - node bin/aria.mjs validate contracts
  ```

- [x] **T4** Add `retro` to the Review group the help test expects (`test`) → R2.1 — landed in c5757ff (run 762744); re-verified in run 78b368

  `test/help-skill.test.mjs` hard-codes the skills of each help group in
  `GROUPS`; add `retro` to `Review`. Found by T3 attempt 2 of run
  20261204T134832Z-762744: listing the skill in `skills/help/SKILL.md`
  fails that test until `GROUPS` names it. It runs before T3 finishes, so
  T3's `npm test` covers both.

  ```yaml task-meta
  id: T4
  depends_on: [T1]
  allowed_paths:
    - test/help-skill.test.mjs
  verification:
    - node --check test/help-skill.test.mjs
  ```

## Lead checks before accepting

- T1: the red run shows every R1 and R2 case red.
- T2: `aria retro` opens no file for writing and creates no directory
  (read the diff, not only the test); `lib/retro.mjs` imports only the
  read functions of `design.md` §1. `git diff` on `bin/aria.mjs` shows no
  changed line outside the `retro` dispatch entry, its handler and its
  help line; the `lib/model-policy.mjs` diff
  is one new `retro` skill entry, with the agent policy unchanged (T3's
  check runs this repository's `bin/aria.mjs`).
- T3: the skill never tells the Lead to edit code, config, hooks, skills or
  agents; its only write is the draft spec after the owner's choice. No
  sentence is copied from the source skill. The frontmatter in the diff
  holds exactly the keys of R2.20. The final security review reads
  `skills/retro/SKILL.md` in full.

## Manual/external verification

- R2.5, R2.6, R2.8 to R2.10, R2.13: after the final security review, the
  Lead runs `/aria-orchestrator:retro` once on run
  `20261204T023716Z-8c812a` (spec 0007, cancelled: T2 refused twice, the
  deadlock), with that session's log and pull request #44's review
  comments, and records in the pull request the
  proposals it made and what the owner kept. The tool guard false positive
  (#49) and T2's deadlock should both come out as proposals.
  (`20261204T025254Z-1f2192` recorded no defect, so it is not the test.)

## Done criteria

- [x] Every R#.# verified by `npm test` (450/450) or the manual check above (retro on run 20261204T023716Z-8c812a, recorded in PR #51).
- [x] `security` reviewed the change (impact rule `plugin-guard-code`): two pre-dispatch rounds and the final review of run 20261204T143223Z-78b368, Low only (#52 to #54).
- [x] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
