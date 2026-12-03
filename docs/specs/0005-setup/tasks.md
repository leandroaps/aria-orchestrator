# Tasks: setup

**Spec ID:** 0005
**Status:** Implemented (PR #35); R3.2 to R3.7 checked in a real session on 2026-12-03; security F1 to F5 (Low/Info) tracked in issues #38 to #42

- [x] **T1** Write the failing tests for `aria init` (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R2.13, R4.3 — landed in 77b96e4, accepted in run 20261203T020351Z-b3bd00

  `test/init-cli.test.mjs` builds fixture repositories in a temp directory
  (`git init`, then files) and calls `main` from `bin/aria.mjs`
  in-process. It covers each directory list and its fallback (R1.3, R1.4),
  each test command in order and the npm placeholder (R1.6, R1.7), the
  `--json` shape (R1.2), `--dry-run` writing nothing (R1.1), and the written
  config passing `validate config` (R1.9, R2.1). It also covers every
  `.gitignore` case (R2.2), agent files created and kept (R2.3, R2.4), and
  each refusal leaving the tree byte-for-byte unchanged, `.gitignore`
  included (R2.5, R2.7, R2.8, R2.9). It covers agent names with `../`, `/`,
  an uppercase letter or a newline refused with nothing written (R2.10).
  It covers `.claude/agents` as a symbolic link to a directory outside the
  repository, and `aria.config.json` and `.gitignore` as dangling symbolic
  links, each refused with nothing written inside or outside the
  repository (R2.11). It also checks that `writeInit` fails, and does not
  overwrite, when a target file appears between `planInit` and the write
  (R2.12). It checks that a path or verification entry containing a newline
  is refused with nothing written (R2.13). Finally, it checks that the missing-config error of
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

- [x] **T2** Implement `lib/init.mjs`, the `init` command, the missing-config hint and the `setup` model policy (`engine`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R1.8, R1.9, R2.1, R2.2, R2.3, R2.4, R2.5, R2.6, R2.7, R2.8, R2.9, R2.10, R2.11, R2.12, R2.13, R4.3 — landed in bd966d5, accepted in run 20261203T020351Z-b3bd00

  The change to `lib/config.mjs` is only the missing-file hint (R4.3). The
  verification runs the suites of every file this task may edit, so a
  regression in the guard code fails here and not in T4.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - lib/init.mjs
    - lib/config.mjs
    - lib/model-policy.mjs
    - bin/aria.mjs
  verification:
    - node --test test/init-cli.test.mjs test/config.test.mjs test/config-schema.test.mjs test/cli.test.mjs test/run-cli.test.mjs test/approval-flow.test.mjs test/tool-guard.test.mjs test/validate.test.mjs test/contracts.test.mjs test/status-cli.test.mjs test/impact.test.mjs test/spec-graph.test.mjs test/run-state.test.mjs test/e2e.test.mjs
  ```

- [x] **T3** Write the failing tests for the skills and the README (`test`) → R3.1, R3.2, R3.3, R3.4, R3.5, R3.6, R3.7, R3.8, R4.1, R4.2, R4.4 — landed in 77b96e4, accepted in run 20261203T020351Z-b3bd00

  `test/setup-skill.test.mjs` checks that `skills/setup/SKILL.md` exists
  (R3.1). It checks that the body runs `aria init --dry-run --json` (R3.2)
  and asks with `AskUserQuestion` naming Write, Adjust and Cancel (R3.3). It
  checks that the body uses `--from` with a temporary file outside the
  repository (R3.4) and runs `aria validate config` after writing (R3.5).
  It checks that the body states the Cancel and already-exists stops (R3.6,
  R3.7). It checks that the frontmatter has no `allowed-tools` entry
  that would pre-approve `aria init` without `--dry-run` (R3.8). It checks
  that `skills/orchestrate/SKILL.md` offers
  `/aria-orchestrator:setup` when the config is missing (R4.1). It checks
  that the README's Configuration section names `/aria-orchestrator:setup`
  and `aria init` before `templates/aria.config.json` (R4.4).
  `test/help-skill.test.mjs` gains `setup` in Start and expects step 1 to
  be `/aria-orchestrator:setup` (R4.2). Record the red run.

  ```yaml task-meta
  id: T3
  depends_on: [T1]
  allowed_paths:
    - test/setup-skill.test.mjs
    - test/help-skill.test.mjs
  verification:
    - node --check test/setup-skill.test.mjs
    - node --check test/help-skill.test.mjs
  ```

- [x] **T4** Write the `setup` skill and update `help`, `orchestrate`, the README, the CHANGELOG and spec 0004's divergence note (`content`) → R3.1, R3.2, R3.3, R3.4, R3.5, R3.6, R3.7, R3.8, R4.1, R4.2, R4.4 — landed in 31957f2, accepted in run 20261203T020351Z-b3bd00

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

## Lead checks before accepting

- T3 depends on T1 (run 20261203T012650Z-bca80d, cancelled): T1 and T3 have
  the same owner, and while T1 waited for a retry the controller started
  T3. T3's files then entered T1's delta and blocked the run. The
  dependency keeps the two from interleaving until the controller is fixed.

- T1 (security L1, pre-plan review of run 20261203T010920Z-fde23c): every
  refusal test asserts a byte-for-byte unchanged tree, and the R2.10 and
  R2.11 cases are present, before T1 is accepted.

## Manual/external verification

- R3.2 to R3.7 in a real session: the Lead runs
  `claude --plugin-dir <this branch>` on a scratch git repository with
  `src/`, `test/` and a `package.json` test script, then runs
  `/aria-orchestrator:setup`, picks Adjust once and then Write, and pastes
  the transcript in the pull request. Running it again must stop on R3.7.

## Done criteria

- [x] Every R#.# verified by `npm test`, with every earlier test still green: 389 tests passed and 0 failed in the closing gates of run 20261203T020351Z-b3bd00.
- [x] The manual session above, run after merge on 2026-12-03 and recorded in PR #35 (comment) and below.
- [x] `security` reviewed the change (aria-review, blocks_closing false): the `lib/**` and `.claude/agents/**` handling, `skills/setup/SKILL.md` and `skills/orchestrate/SKILL.md` (consent), and the full diffs of `bin/aria.mjs` and `lib/config.mjs`, which must hold only the `init` command and the hint (S0005-P5).
- [x] `Status:` updated in the three files (by the Lead at close-out).
- [x] The draft pull request marked ready for review.

## Close-out notes

- Runs 20261203T010920Z-fde23c and 20261203T012256Z-748102 were cancelled to amend the spec after the pre-plan security reviews. Runs 20261203T012650Z-bca80d and 20261203T014516Z-df5732 blocked on controller and workflow defects (issue #36, issue #37), not on the work. Run 20261203T020351Z-b3bd00 was dispatched by the Lead under the manual protocol and closed.
- T3's handoff names test/help-skill.test.mjs as the place of R4.1 and R4.4. Their tests are in test/setup-skill.test.mjs. The coverage exists; only the evidence text is wrong.
- Final security review, nothing blocking, left for a follow-up spec:
  - F1 (Low): backticks in a `--from` path can add prose to the generated agent file; restrict the characters or escape them.
  - F2 (Low): R2.13 misses C1 controls and U+2028/U+2029.
  - F3 (Low): the setup question does not name the agents and paths in the Write option.
  - F4 (Info): writeInit writes the config first, so a later failure leaves a partial setup and prints a stack trace.
  - F5 (Info): a non-JSON `--from` error echoes an excerpt of the file.
  - Tracked as issues #38 (F1), #39 (F2), #40 (F3), #41 (F4) and #42 (F5).
- Manual session (2026-12-03), `claude --plugin-dir` at main 8a647b5 on a scratch git repository with `src/`, `test/` and a `package.json` test script:
  - R3.2: the summary matched `aria init --dry-run --json` exactly (code `src/**`, test `test/**`, both `npm test`; security read-only; no warnings; three files).
  - R3.3: one `AskUserQuestion` with Write, Adjust and Cancel.
  - R3.4: Adjust asked what to change; "rename the agent code to backend" produced a temporary config outside the repository and a new proposal with `backend` and `.claude/agents/backend.md`, then the same question again.
  - R3.5: Write created `aria.config.json`, `.gitignore` (`.aria/`) and `.claude/agents/code.md`; `aria validate config` reported it valid.
  - R3.6: Cancel wrote nothing; `git status --short` showed only `package.json`, `src/` and `test/`.
  - R3.7: a second run with the config present said so and stopped, offering no overwrite.
  - Seen in passing: the skill's first attempt to write the temporary file with a shell heredoc failed (the owner's shell aliases `cat`); it recovered by writing the file with an edit tool.