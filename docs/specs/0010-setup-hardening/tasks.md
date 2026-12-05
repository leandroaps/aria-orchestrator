# Tasks: setup hardening

**Spec ID:** 0010
**Status:** Draft

- [ ] **T1** Write the failing tests for the `aria init` and `setup` fixes (`test`) → R1.1, R1.2, R1.3, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R4.1, R4.2

  As in `design.md` §2. Build every fixture at test time in a temporary
  workspace, as the existing tests in `test/init-cli.test.mjs` do. Record
  the red run in the handoff.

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

- [ ] **T2** Refuse unsafe path characters, write the config last, report write failures and hide `--from` content (`engine`) → R1.1, R1.2, R1.3, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2

  As in `design.md` §1. Its check runs only the init tests: `npm test`
  would include T1's skill tests, red until T3.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/init.mjs
    - bin/aria.mjs
  verification:
    - node --test test/init-cli.test.mjs test/cli.test.mjs
  ```

- [ ] **T3** Name the grants in the Write option and record the fixes (`content`) → R4.1, R4.2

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

- T1: the red run shows every R1, R2, R3 and R4 case red.
- T2: `git diff` on `bin/aria.mjs` shows no changed line outside the `init`
  handler; the non-JSON message keeps only the digits of the parser's
  position, never `error.message`. `writeInit` deletes no file.
- T3: the skill still writes nothing before Write and still never
  pre-approves `aria init` without `--dry-run` (spec 0005 R3.8).

## Manual/external verification

- R4.1, R4.2: after the final review, the Lead runs
  `/aria-orchestrator:setup` once in a scratch git repository and checks
  that the Write option's description names each agent and its paths.
