# Design: help

**Spec ID:** 0004
**Status:** Implemented on `feat-0004-help` (PR #30, not merged); `/aria-orchestrator:help` not yet run in a session (the installed plugin is v0.1.0, without it)

## 1. Approach

- **`skills/help/SKILL.md`**: frontmatter `name: help`, `effort: low`,
  `disable-model-invocation: true` and a description with a trigger. The
  body is four `##` sections, one per group of R1.3, each a list of
  `` `/aria-orchestrator:<name>` `` and one line; then "## The `aria`
  command", which tells Claude to run `aria --help` and print its output
  as is (R1.4); then "## First steps" (R1.5). The skill tells Claude to
  print the lists as written, without commentary.
- **Model policy**: `help: { effort: "low" }` in `lib/model-policy.mjs`.
- **Test**: `test/help-skill.test.mjs` reads `skills/*/` and the `help`
  skill, takes each `/aria-orchestrator:<name>` per `##` section, and
  checks R2.1 to R2.3.
- When a spec adds a skill (0003 adds `release`), its content task adds the
  line to `help`; the test of R2.1 fails the spec's run until it does.

## 2. Interfaces and data

- `skills/help/SKILL.md`, `README.md`, `CHANGELOG.md`: `content`.
- `lib/model-policy.mjs`: `engine`.
- `test/help-skill.test.mjs`: `test`.

## 3. Migrations and rollout

None. The site's "First steps" gains the help command in a site pull
request after this spec lands (`site/**` is no agent's territory).

## 4. Risks and alternatives considered

- **An `aria help` CLI command printing the skills too**: rejected, the
  CLI does not know which plugin skills the session loaded, and a skill is
  what a user types in Claude Code.
- **Generating the list from each skill's description at run time**:
  rejected, the descriptions are written for the model's routing, not for
  a user; one curated line each reads better, and R2 keeps the list whole.

## 5. Verification

`npm test` (`test/help-skill.test.mjs` and the model policy through
`validate contracts`).
