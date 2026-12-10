# Tasks: safe output for aria usage

**Spec ID:** 0015
**Status:** Implemented (run 20261210T020450Z-79f9bc, commits 5ec021c, 746462e; every R#.# verified by npm test, 599/599, and R2.1 by the manual check on PR #91). `tableName` now doubles backslashes before escaping control characters, not after (SEC-0015-F2, stricter). Accepted residual: the lstat/open race (design.md §4)

- [x] **T1** Write the failing tests (`test`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R3.5; landed in `test/token-usage.test.mjs` (5ec021c), red run 14 of 51 on assertions, checked by the Lead

  As in `design.md` §5, in `test/token-usage.test.mjs`, with the rules of
  spec 0013 T1: fixtures stay synthetic (no `/Users/` path, no real session
  id), and no test reads `~/.claude` or `$CLAUDE_CONFIG_DIR` of the machine.
  Links are made at run time in an `mkdtemp` copy of the fixtures, never
  committed. Change the existing tests only where this spec changes the
  behaviour: the table's name cells (R2.1) and the lists leaving stdout
  (R3.4). Each of those changes is named in the handoff.

  R1.1 and R3.3 already hold, so their tests are regression tests and pass
  before T2; every other new test fails before T2. Record the red run in the
  handoff, with the list of tests that pass before T2.

  SEC-0015-P4: one test feeds the Skipped lines and Warnings lists a file
  name holding `\u001b` and `\u202e`, and asserts both are escaped on
  stderr (spec 0013 escapes control characters in every printed name, and that stays in force for the lists, now on stderr).

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/token-usage.test.mjs
    - test/fixtures/token-usage/**
  verification:
    - node --check test/token-usage.test.mjs
  ```

- [x] **T2** Linked directories, code spans, branch-only output (`engine`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R3.5; landed in `lib/token-usage.mjs`, `bin/aria.mjs` (746462e)

  As in `design.md` §1 and §2. Make T1's tests green without editing them;
  a test that looks wrong goes back to `test`. The `bin/aria.mjs` diff is
  limited to the `usage` command and its import line. The Skipped lines
  and Warnings lists keep `escapeControl` on every file name and warning
  (SEC-0015-P4).

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/token-usage.mjs
    - bin/aria.mjs
  verification:
    - node --test test/token-usage.test.mjs
    - npm test
  ```

- [x] **T3** Close-out step, spec 0013 documents, CHANGELOG (`content`) → R4.1, R4.2, R4.3; landed in SKILL step 12, spec 0013 files, CHANGELOG (746462e)

  - `skills/orchestrate/SKILL.md` step 12: paste stdout of `aria usage`
    unchanged; what it writes to stderr stays out of the pull request.
    Change nothing else in the file.
  - `docs/specs/0013-token-usage/`: in the three `Status:` lines and
    `design.md` §4, cite spec 0015 for SEC-0013-F1, F2 and F3; in
    `tasks.md`, add to T2's `→` list the two spec 0013 criteria that R4.2
    names (T2 implements them, its list leaves them out); in `requirements.md`
    §5, replace "nothing is sent anywhere" with wording that says the
    table on stdout is meant for the pull request and the rest stays local.
    Create no requirement and renumber nothing.

  T3 runs after T2 because its verification runs `bin/aria.mjs`, which T2
  edits (SEC-0015-P1).
  - `CHANGELOG.md`: a `### Security` entry under `## Unreleased` naming
    #85, #86 and #87.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - skills/orchestrate/SKILL.md
    - docs/specs/0013-token-usage/requirements.md
    - docs/specs/0013-token-usage/design.md
    - docs/specs/0013-token-usage/tasks.md
    - CHANGELOG.md
  verification:
    - node bin/aria.mjs validate contracts
    - node bin/aria.mjs validate spec 0013-token-usage
  ```

## Lead checks before accepting

- T1 (SEC-0015-P5): the Lead runs `node --test test/token-usage.test.mjs`
  on T1's tree, not only reads the handoff. The red run fails on the new
  assertions, not on a syntax or fixture error; only R1.1 and R3.3 tests
  pass before T2; no symbolic link is committed under `test/fixtures/`.
- T2: `lib/token-usage.mjs` still imports only `node:` modules and still
  opens files with `O_NOFOLLOW`; the `bin/aria.mjs` diff stays inside
  `usage` and its import (SEC-0015-P2: any other hunk goes back to
  `engine`).
- T3 (SEC-0015-P3): the `skills/orchestrate/SKILL.md` diff is limited to
  step 12, and says to paste stdout of `aria usage <run-id>` only: no
  `--json`, no stderr merged (`2>&1`). The spec 0013 diff adds citations
  and wording only.

## Manual/external verification

- R2.1, R4.1: the Lead runs `aria usage <run-id>` on this spec's own run
  after `aria run close`, pastes stdout unchanged into this pull request
  under `Token usage`, and checks on GitHub that the names render as code
  and that the table has no Skipped lines or Warnings lists.

## Done criteria

- [x] `npm test` green (599 tests).
- [x] Every R#.# verified by `npm test`, or by the manual check above (R2.1: table in PR #91).
- [x] `security` reviewed the plan before dispatch and the change before
  done (`lib/**`, `bin/**`, `skills/**`).
- [x] After `aria run close`: `aria usage` table in the pull request,
  version bumped and CHANGELOG section written (`CLAUDE.md`), `Status:`
  updated in the three files.
- [ ] Issues #85, #86 and #87 closed by the pull request.
- [x] The draft pull request marked ready for review (PR #91).
