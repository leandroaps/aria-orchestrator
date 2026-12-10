# Tasks: token usage per run

**Spec ID:** 0013
**Status:** Implemented (R1.9 covers linked files, not a linked `<session>/workflows` directory: SEC-0013-F1, F2 and F3 are handled by spec 0015)

- [x] **T1** Write the failing tests of `aria usage` (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R3.5, R3.6, R3.7; landed in `test/token-usage.test.mjs`, fixtures (1695ddb)

  As in `design.md` §5. Fixture logs under `test/fixtures/token-usage/`
  are small, hand-written, and shaped like the real ones described in
  `requirements.md` §5: a main session with lines with and without
  `attributionSkill`, one message spread over three lines, a copy of a
  message in a second session file, a line on another branch, a non-JSON
  line, a direct subagent and a workflow agent with their `.meta.json`
  and workflow file, one agent with no `.meta.json`, a symbolic link to a
  log (R1.9), and a workflow name holding `|` and a control character
  (R3.7).

  R3.5 (SEC-0013-P2): the marker `SECRET-CONTENT-MARKER` is in message
  content, in the non-JSON line, in the line with a malformed usage (R1.5)
  and in a broken `.meta.json`; each success and failure case asserts it
  is absent from stdout, stderr and `usage.json`.

  No real logs (SEC-0013-P3, P6): never open `~/.claude` or
  `$CLAUDE_CONFIG_DIR`; take the format only from `requirements.md` §5 and
  `design.md` §2. Fixtures hold no `/Users/` or home path and no real
  session id. The CLI cases run with `--sessions-dir` pointing at a copy of
  the fixtures in an `mkdtemp` directory, an explicit `cwd` in an `mkdtemp`
  repository (built with `test/helpers/workspace.mjs`) whose run manifest
  names the fixture branch, and an env whose `HOME` and
  `CLAUDE_CONFIG_DIR` are `mkdtemp` directories. The default directory is
  tested only through `sessionsDir(root, env)` with an injected env. Import the module as
  `lib/token-usage.mjs` with the functions of `design.md` §1. Record the
  red run in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/token-usage.test.mjs
    - test/fixtures/token-usage/**
  verification:
    - node --check test/token-usage.test.mjs
  ```

- [x] **T4** Narrow the parser-text assertion of the R1.6 test (`test`) → R1.6, R3.5; landed in `test/token-usage.test.mjs` (b74ae1d)

  Added after run 20261207T142334Z-b0ca38 was blocked (owner's decision,
  2026-12-07). In `test/token-usage.test.mjs`, the test "R1.6 R3.5 non-JSON
  lines are skipped…" asserts `!/Unexpected|position|JSON/i` on the
  warnings, while the R2.4 test requires the warnings to name
  `agent-a2.meta.json` and `wf3.json`; every `.json` name matches `/JSON/i`,
  so no implementation passes both. Assert only on text Node's JSON parser
  produces (e.g. `/Unexpected token|Unexpected end|in JSON at position|is
  not valid JSON/`), keeping R3.5's intent. Change nothing else. Red run:
  the test fails against the previous T2 attempt kept in
  `.aria/patches/0013-T2-*`; after T4 the same file is consistent.

  ```yaml task-meta
  id: T4
  depends_on: [T1]
  allowed_paths:
    - test/token-usage.test.mjs
  verification:
    - node --check test/token-usage.test.mjs
  ```

- [x] **T2** Implement `lib/token-usage.mjs` and `aria usage` (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R3.5, R3.6, R1.9, R3.7; landed in `lib/token-usage.mjs`, `bin/aria.mjs` (b74ae1d)

  As in `design.md` §1 and §2. Make T1's tests green without editing them;
  a test that looks wrong goes back to `test`. No dependency, no network.
  A previous attempt (31 of 32 tests green before T4) is kept in
  `.aria/patches/0013-T2-bin-aria.patch` and
  `.aria/patches/0013-T2-token-usage.mjs`; start from it.

  ```yaml task-meta
  id: T2
  depends_on: [T1, T4]
  allowed_paths:
    - lib/token-usage.mjs
    - bin/aria.mjs
  verification:
    - node --test test/token-usage.test.mjs
    - npm test
  ```

- [x] **T3** Close-out step, README and CHANGELOG (`content`) → R4.1; landed in SKILL step 12, README, CHANGELOG (1695ddb)

  `skills/orchestrate/SKILL.md` step 12: after `aria run close`, run
  `aria usage <run-id>` and add its table to the pull request description
  under a `Token usage` heading. `README.md`: the command in the command
  list. `CHANGELOG.md`: an Unreleased entry.

  ```yaml task-meta
  id: T3
  depends_on: [T1]
  allowed_paths:
    - skills/orchestrate/SKILL.md
    - README.md
    - CHANGELOG.md
  verification:
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T1: the red run fails because `lib/token-usage.mjs` does not exist, not
  for another reason; no test reads `~/.claude` or `$CLAUDE_CONFIG_DIR`
  of the machine.
- T1: fixtures contain no `/Users/` path, no session id that exists in
  the real sessions directory and no prose other than the synthetic
  marker (SEC-0013-P3).
- T2: `lib/token-usage.mjs` imports only `node:` modules and makes no
  network call; the only file it writes is `usage.json` in the run
  directory. The `bin/aria.mjs` diff is limited to the `usage` command,
  its `COMMANDS` entry, the help text and its import (SEC-0013-P5).
- T3: the `skills/orchestrate/SKILL.md` diff is limited to step 12
  (SEC-0013-P5).

## Manual/external verification

- R4.1: the Lead runs `aria usage <run-id>` on this spec's own run after
  `aria run close` and adds the table to this pull request.

## Done criteria

- [x] `npm test` green (580 tests, run 20261208T181716Z-cd5052).
- [x] Every R#.# verified by `npm test`, or by the manual check above (R4.1: table in PR #84).
- [x] `security` reviewed the plan before dispatch and the change before
  done (`lib/**`, `bin/**`, `skills/**`; reads the owner's session logs).
- [x] After `aria run close`: version bumped and CHANGELOG section written
  (`CLAUDE.md`), `Status:` updated in the three files.
- [x] The draft pull request marked ready for review (PR #84).
