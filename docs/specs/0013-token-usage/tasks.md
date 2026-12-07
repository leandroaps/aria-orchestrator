# Tasks: token usage per run

**Spec ID:** 0013
**Status:** Draft

- [ ] **T1** Write the failing tests of `aria usage` (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R3.5, R3.6

  As in `design.md` §5. Fixture logs under `test/fixtures/token-usage/`
  are small, hand-written, and shaped like the real ones described in
  `requirements.md` §5: a main session with lines with and without
  `attributionSkill`, one message spread over three lines, a copy of a
  message in a second session file, a line on another branch, a non-JSON
  line, a direct subagent and a workflow agent with their `.meta.json`
  and workflow file, and one agent with no `.meta.json`. Message content
  carries the marker `SECRET-CONTENT-MARKER`, which R3.5 asserts appears
  nowhere in the output or in `usage.json`. The CLI cases run with
  `--sessions-dir` pointing at a copy of the fixtures in an `mkdtemp`
  directory and an explicit `cwd` in an `mkdtemp` repository (built with
  `test/helpers/workspace.mjs`) whose run manifest names the fixture
  branch; nothing reads the real `~/.claude`. Import the module as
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

- [ ] **T2** Implement `lib/token-usage.mjs` and `aria usage` (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R3.5, R3.6

  As in `design.md` §1 and §2. Make T1's tests green without editing them;
  a test that looks wrong goes back to `test`. No dependency, no network.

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

- [ ] **T3** Close-out step, README and CHANGELOG (`content`) → R4.1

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
- T2: `lib/token-usage.mjs` imports only `node:` modules and makes no
  network call; the only file it writes is `usage.json` in the run
  directory.

## Manual/external verification

- R4.1: the Lead runs `aria usage <run-id>` on this spec's own run after
  `aria run close` and adds the table to this pull request.

## Done criteria

- [ ] `npm test` green.
- [ ] Every R#.# verified by `npm test`, or by the manual check above.
- [ ] `security` reviewed the plan before dispatch and the change before
  done (`lib/**`, `bin/**`, `skills/**`; reads the owner's session logs).
- [ ] After `aria run close`: version bumped and CHANGELOG section written
  (`CLAUDE.md`), `Status:` updated in the three files.
- [ ] The draft pull request marked ready for review.
