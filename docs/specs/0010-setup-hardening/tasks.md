# Tasks: setup hardening

**Spec ID:** 0010
**Status:** Implemented (run 20261205T023842Z-73c20d, commit ae402c4; S0010-FINAL-1 fixed by the Lead outside the run in 1a0e1b1 and bdf1427, owner decision); npm test 474/474. R3.2 is verified only conditionally: this machine's Node puts no position in JSON.parse errors, so the test requires it only when the parser gives one. R4.1 and R4.2 are verified by the skill-text tests; the manual /setup check in a scratch repository is not done yet. Final security review: Low/Info only, open in issues #64 (FINAL-2), #65 (FINAL-3), #66 (FINAL-4)

Every handoff's `evidence` has one key per requirement marked `ok`, each
the exact R#.# string, with the test or command that proves it:
`{"R1.1": "...", "R1.2": "..."}`. Ranges, groups and wildcards are
refused (spec 0006 R2.1; the installed plugin 0.1.0 does not yet say so).

- [x] **T1** Write the failing tests for the `aria init` and `setup` fixes (`test`) → R1.1, R1.2, R1.3, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R4.1, R4.2

  As in `design.md` §2. Build every fixture at test time in a temporary
  workspace, as the existing tests in `test/init-cli.test.mjs` do. Record
  the red run in the handoff.

  **Rework (owner decision, after run 20261205T021914Z-fe3552).** The
  tests landed in commit `021bfc0` (that run's T1, accepted). Its T2 was
  blocked by two defects in them, not in the implementation; this run's
  T1 fixes only those, in `test/init-cli.test.mjs`, and changes no
  assertion's intent:
  1. The `failingWrite` helper registers `t.after(() => chmodSync(agents,
     0o755))` after the fixture's cleanup, which has already removed the
     directory, so the hook throws ENOENT (R2.2 to R2.5 tests). Restore the
     mode before the cleanup runs, or skip the restore when the directory
     is gone.
  2. The R3.4 "unknown keys under one parent" test looks for
     `did you mean "allowedPaths"` in the `--json` output, where
     `JSON.stringify` escapes the quotes. Parse the JSON and check the
     problem string instead.
  The handoff records the run of `node --test test/init-cli.test.mjs`
  before and after the fix: the R2.2 to R2.5 and R3.4 tests must fail on
  the missing implementation, not on ENOENT or quote escaping.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/init-cli.test.mjs
    - test/setup-skill.test.mjs
  verification:
    - node --check test/init-cli.test.mjs
    - node --check test/setup-skill.test.mjs
  ```

- [x] **T2** Refuse unsafe path characters, write the config last, report write failures and hide `--from` content (`engine`) → R1.1, R1.2, R1.3, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4

  As in `design.md` §1. Its check runs every test file except
  `test/setup-skill.test.mjs`, whose R4 tests stay red until T3: T2 may
  edit `bin/aria.mjs`, which also holds the approval, accept and gate
  commands (pre-dispatch security finding S0010-PLAN-2).

  The implementation of the blocked run's T2 is saved, not committed, in
  `.aria/0010-T2.patch` (455 of 458 tests green, the 3 red ones being T1's
  defects). Apply it with `git apply .aria/0010-T2.patch` and review it
  against `design.md` rather than rewriting it; build U+2028 and U+2029
  with escapes, never raw characters, as the patch does.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/init.mjs
    - bin/aria.mjs
  verification:
    - node --test test/approval-flow.test.mjs test/brand.test.mjs test/cli.test.mjs test/config-schema.test.mjs test/config.test.mjs test/contracts.test.mjs test/e2e.test.mjs test/experience.test.mjs test/help-skill.test.mjs test/hooks-wiring.test.mjs test/impact.test.mjs test/init-cli.test.mjs test/loop.test.mjs test/manifests.test.mjs test/node-version.test.mjs test/prompt-hook.test.mjs test/push-gate.test.mjs test/question-hook.test.mjs test/retro-cli.test.mjs test/retro-skill.test.mjs test/run-cli.test.mjs test/run-evidence.test.mjs test/run-state.test.mjs test/site-workflow.test.mjs test/spec-graph.test.mjs test/status-cli.test.mjs test/status.test.mjs test/templates.test.mjs test/tool-guard.test.mjs test/validate.test.mjs test/workflow-steps.test.mjs test/workflows.test.mjs
  ```

- [x] **T3** Name the grants in the Write option and record the fixes (`content`) → R4.1, R4.2

  As in `design.md` §1. Add the 0.2.1 entries under `## Unreleased` in
  `CHANGELOG.md` (Fixed: issues #38 to #42), and remove those issues from
  the 0.2.0 Known issues only by adding "fixed in 0.2.1" to that line.

  ```yaml task-meta
  id: T3
  depends_on: [T1, T2]
  allowed_paths:
    - skills/setup/SKILL.md
    - CHANGELOG.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Lead checks before accepting

- T1: the red run shows every R1, R2, R3 and R4 case red, with a U+2028
  case and a U+2029 case among them.
- T2: `git diff` on `bin/aria.mjs` shows no changed line outside the
  `lib/init.mjs` import line, `refuseInit` and the `init` handler; the
  non-JSON message keeps only the digits of the parser's position, never
  `error.message`; no `--from` value or unknown key name reaches the
  redacted output. `writeInit` deletes no file.
- T3: the skill still writes nothing before Write and still never
  pre-approves `aria init` without `--dry-run` (spec 0005 R3.8).

## Manual/external verification

- R4.1, R4.2: after the final review, the Lead runs
  `/aria-orchestrator:setup` once in a scratch git repository and checks
  that the Write option's description names each agent and its paths.
