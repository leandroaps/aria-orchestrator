# Requirements: help

**Spec ID:** 0004
**Status:** Implemented (PR #30)

## 1. Summary

ARIA ships its skills as slash commands (`/aria-orchestrator:<skill>`), and
about 25 `aria` commands. Today they are listed only in the README and in
`aria --help`; nothing inside Claude Code tells a user what they can call.
This spec adds `/aria-orchestrator:help`, which lists both, and a test that
keeps it in step with the skills the plugin ships.

## 2. Goals

- One command a user types to see every slash command and every `aria`
  command, grouped by what they are for.

## 3. Non-goals

- Help for one command in depth: each skill's own description and
  `aria --help` stay the reference.
- An `aria init` that writes `aria.config.json` (a later spec).
- Listing Claude Code's own commands (`/plugin`, `/loop`).

## 4. User stories and acceptance criteria

### R1. As a user, I want to see what I can call, so that I do not have to read the README first

- **R1.1** The plugin SHALL ship a `help` skill, so that `/aria-orchestrator:help` runs it.
- **R1.2** WHEN the skill runs, it SHALL list every skill the plugin ships as `/aria-orchestrator:<name>`, each with one line on when to use it.
- **R1.3** The skill SHALL group the slash commands as Start (`orchestrate`, `interview`, `spec`, `follow-run`), Review (`security`, `pr-review`, `doubt-review`, `presenter`, `reality-check`), Engineering (`test`, `debugging`, `deprecation`, `source-grounding`) and Help (`help`).
- **R1.4** WHEN the skill runs, it SHALL show the `aria` commands by running `aria --help` and printing its output, never a copy kept in the skill.
- **R1.5** The skill SHALL end with the three first steps: copy `templates/aria.config.json`, write a spec with `/aria-orchestrator:spec`, run it with `/aria-orchestrator:orchestrate <spec>`.
- **R1.6** The skill SHALL set `disable-model-invocation: true`, so only the user starts it.

### R2. As a maintainer, I want the help to fail a test when it goes stale, so that a new skill is never missing from it

- **R2.1** IF a folder under `skills/` is not named in the `help` skill as `/aria-orchestrator:<folder>`, THEN `npm test` SHALL fail naming the folder.
- **R2.2** IF the `help` skill names `/aria-orchestrator:<name>` and no folder `skills/<name>/` exists, THEN `npm test` SHALL fail naming it.
- **R2.3** IF a skill appears in more than one group of R1.3, or in none, THEN `npm test` SHALL fail naming it.

## 5. Constraints and assumptions

- A skill runs on the session's model; its effort is set in
  `lib/model-policy.mjs` (`low`: it prints a list and runs one command).

## Divergence

Spec 0005 R4.2 replaces R1.3 and R1.5: the Start group also holds `setup`, and
step 1 of the first steps is `/aria-orchestrator:setup` instead of copying
`templates/aria.config.json`. R1.3 and R1.5 above are kept as written.

## 6. Open questions

- None.
