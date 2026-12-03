# Tasks: setup

**Spec ID:** 0005
**Status:** Draft

- [ ] **T1** Write the failing tests for `aria init` (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R4.3

  `test/init-cli.test.mjs` builds fixture repositories in a temp directory
  (`git init`, then files) and calls `main` from `bin/aria.mjs`
  in-process. It covers each directory list and its fallback (R1.3, R1.4),
  each test command in order and the npm placeholder (R1.6, R1.7), the
  `--json` shape (R1.2), `--dry-run` writing nothing (R1.1), and the written
  config passing `validate config` (R1.9, R2.1). It also covers every
  `.gitignore` case (R2.2), agent files created and kept (R2.3, R2.4), and
  each refusal leaving the tree byte-for-byte unchanged (R2.5, R2.7, R2.8,
  R2.9). Finally, it checks that the missing-config error of
  `validate config` names `/aria-orchestrator:setup` and `aria init`
  (R4.3). Record the red run of `npm test` in the handoff.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/init-cli.test.mjs
    - test/fixtures/init/**
  verification:
    - node --check test/init-cli.test.mjs
  ```

- [ ] **T2** Implement `lib/init.mjs`, the `init` command, the missing-config hint and the `setup` model policy (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R4.3

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/init.mjs
    - lib/config.mjs
    - lib/model-policy.mjs
    - bin/aria.mjs
  verification:
    - node --test test/init-cli.test.mjs
  ```

- [ ] **T3** Write the failing tests for the skills and the README (`test`) → R3.1, R3.2, R3.3, R3.4, R3.5, R3.6, R3.7, R4.1, R4.2, R4.4

  `test/setup-skill.test.mjs` checks that `skills/setup/SKILL.md` exists
  (R3.1). It checks that the body runs `aria init --dry-run --json` (R3.2)
  and asks with `AskUserQuestion` naming Write, Adjust and Cancel (R3.3). It
  checks that the body uses `--from` with a temporary file outside the
  repository (R3.4) and runs `aria validate config` after writing (R3.5).
  It checks that the body states the Cancel and already-exists stops (R3.6,
  R3.7). It checks that `skills/orchestrate/SKILL.md` offers
  `/aria-orchestrator:setup` when the config is missing (R4.1). It checks
  that the README's Configuration section names `/aria-orchestrator:setup`
  and `aria init` before `templates/aria.config.json` (R4.4).
  `test/help-skill.test.mjs` gains `setup` in Start and expects step 1 to
  be `/aria-orchestrator:setup` (R4.2). Record the red run.

  ```yaml task-meta
  id: T3
  depends_on: []
  allowed_paths:
    - test/setup-skill.test.mjs
    - test/help-skill.test.mjs
  verification:
    - node --check test/setup-skill.test.mjs
    - node --check test/help-skill.test.mjs
  ```

- [ ] **T4** Write the `setup` skill and update `help`, `orchestrate`, the README, the CHANGELOG and spec 0004's divergence note (`content`) → R3.1, R3.2, R3.3, R3.4, R3.5, R3.6, R3.7, R4.1, R4.2, R4.4

  ```yaml task-meta
  id: T4
  depends_on: [T2, T3]
  allowed_paths:
    - skills/setup/SKILL.md
    - skills/help/SKILL.md
    - skills/orchestrate/SKILL.md
    - README.md
    - CHANGELOG.md
    - docs/specs/0004-help/requirements.md
  verification:
    - npm test
    - node bin/aria.mjs validate contracts
  ```

## Manual/external verification

- R3.2 to R3.7 in a real session: the Lead runs
  `claude --plugin-dir <this branch>` on a scratch git repository with
  `src/`, `test/` and a `package.json` test script, then runs
  `/aria-orchestrator:setup`, picks Adjust once and then Write, and pastes
  the transcript in the pull request. Running it again must stop on R3.7.

## Done criteria

- [ ] Every R#.# verified by `npm test`, with every earlier test still green.
- [ ] The manual session above recorded in the pull request.
- [ ] `security` reviewed the change (`lib/**` and `.claude/agents/**` handling).
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
