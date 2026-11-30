# Design: release tag gate

**Spec ID:** 0002
**Status:** Draft

## 1. Approach

- **Template.** `locales/en.json` and `locales/pt-BR.json` gain a `release`
  block beside `approval`: "Publish release {version} at commit {prefix}?",
  "Yes, publish {version}", "No". `lib/approval-template.mjs` gains
  `releaseQuestion` and `matchReleaseTemplate`, built like the plan's,
  with a semver group for `{version}` (R1.5).
- **Recording.** `hooks/question-hook.mjs` tries the release template after
  the plan template, with the same pre-check mark and payload checks
  (R1.3, R1.4). `lib/approval-registry.mjs` gains a `release_approval` line
  type (`event_id`, `version`, `commit`, `hook_digest`, instant) and a
  `release_consumed` line type, with the same exact-key-set and exclusive
  creation rules.
- **Plan.** `aria release plan <version>` (in `bin/aria.mjs`, over
  `lib/release.mjs` from spec 0001) resolves the remote default branch,
  runs the 0001 checks on that commit, and prints the question (R1.1,
  R1.2).
- **Push gate.** `pushIntent` gains `"tag"`; `readCommand` stops skipping
  tag pushes. A new `checkTagPush` reads the registry, resolves the local
  tag with `git rev-parse <tag>^{commit}`, reads the version files at that
  commit with `git show`, and appends `release_consumed` on success
  (R2.1 to R2.5).
- **`gh`.** `hooks/push-gate.mjs` also reads `gh release create` and
  `gh api` (R3.1 to R3.3); the remote tag is read with
  `git ls-remote --tags origin`. `hooks/tool-guard.mjs` narrows the `pr`
  allowance to `gh api -X GET` or no method with no `-f`/`-F`/`--input`
  (R3.4), and denies subagents the commands of R4.1.

- **Disclosure.** The README's "Hooks" table becomes one row per
  `hooks.json` entry (seven today, with `SubagentStop`), with columns for
  event, matcher, script, what it can deny and what it writes:
  `.git/aria/approval-events.jsonl` and the pre-check marks beside it,
  `.aria/` run state, or nothing. `test/hooks-disclosure.test.mjs` keeps
  the table and `hooks.json` in step (R5.1 to R5.4). This prepares the
  submission to the Anthropic Directory after v0.2.

## 2. Interfaces and data

- `locales/*.json`: `content`.
- `lib/approval-template.mjs`, `lib/approval-registry.mjs`,
  `lib/push-gate.mjs`, `hooks/question-hook.mjs`, `hooks/push-gate.mjs`,
  `hooks/tool-guard.mjs`, `bin/aria.mjs`: `engine`.
- `test/release-gate.test.mjs`, `test/hooks-disclosure.test.mjs`: `test`.

## 3. Migrations and rollout

The registry file gains two line types; old lines stay valid. An installed
plugin keeps the old gate until it is updated: the gate guards the version
of the plugin that is installed, not the one in the working tree.

## 4. Risks and alternatives considered

- Commands the owner types are not seen (non-goal). A GitHub ruleset on
  `v*` tags would cover them; left to the owner.
- Detecting `gh api` intent textually can miss an obfuscated call, as with
  any Bash heuristic; R3.3 refuses the plain forms and the `pr` agent's
  allowance becomes GET-only, which is the case that matters for agents.
- A lightweight tag is accepted: the commit check is what matters, and
  `git tag -a` is the skill's convention (spec 0003), not a rule.

## 5. Verification

`npm test`: `test/release-gate.test.mjs` runs the hooks as processes, as
`test/tool-guard.test.mjs` does, against temporary repositories with a
bare `origin`.
