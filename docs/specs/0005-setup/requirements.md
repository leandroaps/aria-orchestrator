# Requirements: setup

**Spec ID:** 0005
**Status:** Implemented (PR #35); R3.2 to R3.7 checked in a real session on 2026-12-03; security F1 to F5 (Low/Info) tracked in issues #38 to #42

## 1. Summary

The first step of using ARIA is manual: the README, the site and
`/aria-orchestrator:help` (spec 0004, R1.5) tell the user to copy
`templates/aria.config.json` to the repository's root and edit the paths
each agent may write. The template's paths (`src/server/**`,
`src/app/**`) rarely match the repository, so the user has to learn the
config before writing a first spec. This spec adds `aria init`, which reads the
repository and proposes a config, and `/aria-orchestrator:setup`, which shows that
proposal and writes it only after the owner clicks to confirm. Spec 0004 left
this for a later spec (its non-goals).

## 2. Goals

- A user with no `aria.config.json` gets a valid one by running one slash
  command and clicking once, without opening the template or the schema.
- What gets proposed is decided by code (`aria init`), not by the model, so the
  same repository always gets the same proposal.
- Nothing is written before the owner's click, and an existing config is never
  overwritten.

## 3. Non-goals

- Splitting the implementation agent into `frontend` and `backend`: those
  agent templates are v0.3. The owner can rename or split agents with
  "Adjust" (R3.4).
- Updating, merging or upgrading an existing `aria.config.json`.
- Inferring `impactRules`. The governance files already require `security`
  through code (`lib/impact.mjs`).
- One agent per package in a monorepo.
- Repositories that are not git repositories.
- The site's "First steps" text: `site/**` is no agent's territory, so it
  changes in a site pull request after this spec lands, as in spec 0004.

## 4. User stories and acceptance criteria

### R1. As a user, I want ARIA to propose a config from my repository, so that I do not have to learn the config before using it

- **R1.1** WHEN `aria init --dry-run` runs, the system SHALL print the proposed config and every file it would write, and SHALL write nothing.
- **R1.2** WHEN `aria init --dry-run --json` runs, the system SHALL print one JSON object `{ ok, config, files, warnings }`. Each entry of `files` SHALL be `{ path, action }`, where `action` is one of `create`, `append` or `keep`.
- **R1.3** The proposal SHALL give the `test` agent (`mode: write`, `category: test`) `<dir>/**` for each of `test`, `tests`, `__tests__`, `spec` and `e2e` that exists at the repository root. IF none exists, THEN its paths SHALL be `["test/**"]`.
- **R1.4** The proposal SHALL give one implementation agent named `code` (`mode: write`, `category: implementation`) `<dir>/**` for each of `src`, `lib`, `app`, `apps`, `packages`, `server`, `client`, `components`, `pages`, `cmd`, `pkg` and `internal` that exists at the repository root. IF none exists, THEN its paths SHALL be `["src/**"]`.
- **R1.5** The proposal SHALL include a `security` agent with `mode: read-only`, `category: audit`, `allowedPaths: []` and `defaultVerification: []`.
- **R1.6** The proposal SHALL set every write agent's `defaultVerification` to the first test command it finds, in this order: `package.json` with a `scripts.test` that is not npm's placeholder (`pnpm test` when `pnpm-lock.yaml` exists, `yarn test` when `yarn.lock` exists, otherwise `npm test`); a `Makefile` with a `test:` target (`make test`); `Cargo.toml` (`cargo test`); `go.mod` (`go test ./...`).
- **R1.7** IF no test command is found, THEN each write agent's `defaultVerification` SHALL be `[]` and `warnings` SHALL say that no test command was found.
- **R1.8** The proposal SHALL set `$schema` to the schema URL in `templates/aria.config.json`, `version: 1`, `locale: "en"` and `specs.dir: "specs"`.
- **R1.9** The proposed config SHALL pass the same validation as `aria validate config`.

### R2. As a user, I want `aria init` to write the config safely, so that a first run never damages my repository

- **R2.1** WHEN `aria init` runs without `--dry-run`, the system SHALL write the proposal to `aria.config.json` at the git top level and exit 0.
- **R2.2** WHEN `aria init` writes, IF `.gitignore` has no line that ignores `.aria/`, THEN the system SHALL add the line `.aria/` to it, creating the file if it is missing.
- **R2.3** WHEN `aria init` writes, the system SHALL create `.claude/agents/<name>.md` for each write agent in the config other than `test` that has no such file. The file SHALL declare `name`, `description`, `model`, `effort` and `tools` and name the agent's territory.
- **R2.4** IF `.claude/agents/<name>.md` already exists, THEN the system SHALL leave it unchanged and report it as `keep`.
- **R2.5** IF `aria.config.json` already exists, THEN `aria init` SHALL exit 1 with a message naming the file, and SHALL write nothing, with or without `--dry-run`.
- **R2.6** WHEN `aria init --from <file>` runs, the system SHALL use that file's config in place of the inferred one, with R2.1 to R2.5 applying unchanged.
- **R2.7** IF the config given with `--from` fails the validation of R1.9, THEN `aria init` SHALL exit 1 listing every problem, and SHALL write nothing.
- **R2.8** IF the working directory is not inside a git repository, THEN `aria init` SHALL exit 1 and SHALL write nothing.
- **R2.9** The system SHALL make every check of R2.5, R2.7, R2.8, R2.10, R2.11 and R2.13 before it writes the first file.
- **R2.10** IF an agent name in the config does not match `^[a-z][a-z0-9-]*$`, THEN `aria init` SHALL exit 1 naming the agent, and SHALL write nothing.
- **R2.11** IF a file to be written, or any of its parent directories under the git top level, is a symbolic link, or resolves outside the git top level, THEN `aria init` SHALL exit 1 naming the path, and SHALL write nothing.
- **R2.12** The system SHALL create each new file so that the write fails if the file appeared after the checks of R2.9.
- **R2.13** IF an entry of `allowedPaths` or `defaultVerification` contains a newline or another control character, THEN `aria init` SHALL exit 1 naming the agent, and SHALL write nothing.

### R3. As a user, I want a slash command that sets ARIA up with my confirmation, so that nothing is written without my click

- **R3.1** The plugin SHALL ship a `setup` skill, so that `/aria-orchestrator:setup` runs it.
- **R3.2** WHEN the skill runs, it SHALL run `aria init --dry-run --json` and show the agents, their paths, their verification, the warnings and the files to be written, all taken from that output and never invented.
- **R3.3** The skill SHALL ask with `AskUserQuestion`, with the options Write, Adjust and Cancel, and SHALL write nothing before the owner picks Write.
- **R3.4** WHEN the owner picks Adjust, the skill SHALL ask what to change, write the changed config to a temporary file outside the repository, show the result of `aria init --from <file> --dry-run --json`, and ask again as in R3.3.
- **R3.5** WHEN the owner picks Write, the skill SHALL run `aria init`, with `--from <file>` when the config was adjusted, then run `aria validate config` and show its result.
- **R3.6** WHEN the owner picks Cancel, the skill SHALL write nothing.
- **R3.7** IF `aria init` reports that `aria.config.json` already exists, THEN the skill SHALL say so and stop, without offering to overwrite it.
- **R3.8** The skill's frontmatter SHALL NOT pre-approve a command that runs `aria init` without `--dry-run`, so that the write keeps Claude Code's permission prompt.

### R4. As a user, I want every entry point to send me to setup, so that I never have to find the manual step

- **R4.1** WHEN `/aria-orchestrator:orchestrate` runs and `aria.config.json` is missing, the skill SHALL offer `/aria-orchestrator:setup` with `AskUserQuestion` before any other step.
- **R4.2** The `help` skill SHALL list `/aria-orchestrator:setup` in the Start group, and its first step SHALL be `/aria-orchestrator:setup`, not copying `templates/aria.config.json`. This replaces spec 0004 R1.3 (the Start group) and R1.5 (step 1).
- **R4.3** IF `aria.config.json` is missing, THEN the error from any `aria` command that reads the config SHALL name `/aria-orchestrator:setup` and `aria init`.
- **R4.4** The README's Configuration section SHALL start with `/aria-orchestrator:setup` and `aria init`, and keep `templates/aria.config.json` as the reference for editing by hand.

## 5. Constraints and assumptions

- Node 24, ES modules, no dependencies, like the rest of `lib/`.
- `aria` runs from the plugin's `bin/`, which Claude Code puts on `PATH` for
  the session.
- With no running task, the tool guard does not limit where the main session
  writes, so the skill can run `aria init` outside a run.
- `aria.config.json` and `.claude/agents/**` are governance files: a change
  that writes them requires `security` in review (`lib/impact.mjs`). That is
  correct for this repository's own changes, and it does not affect a
  consumer running `aria init` locally.
- The generated agent file uses `model: sonnet`, `effort: medium`, the same
  as this repository's `engine` and `content` agents.

## 6. Open questions

- None.
