# Design: release skill

**Spec ID:** 0003
**Status:** Draft

## 1. Approach

- **`aria release verify <version>`** in `lib/release.mjs` and
  `bin/aria.mjs`: `git ls-remote --tags origin` for the tag (peeled with
  `^{}` for an annotated tag), the consumed approval from the registry of
  spec 0002, `git show <commit>:<file>` for each version file, and
  `gh release view <tag> --json isDraft,body` for the release (R1.1 to
  R1.5).
- **`skills/release/SKILL.md`**: the protocol of R2.2 as numbered steps,
  each with its command and what a refusal means (R2.3); a short
  versioning section (R2.4); a "Common rationalizations" table adapted from
  Addy's, limited to the rows that apply to a tag release. Effort `medium`
  in `lib/model-policy.mjs`: the steps are commands, the judgement is the
  bump, which the owner makes.
- **`orchestrate`**: one line in its close-out (R2.5).
- **Notices**: a row in `THIRD_PARTY_NOTICES.md`, at the commit already
  cited there (R2.6).
- **Install**: the README's install section with the pinned marketplace
  command and the update path (R3.1, R3.2); step 3 of the skill names it
  among the files `prepare`'s pull request updates (R3.3).

## 2. Interfaces and data

- `lib/release.mjs`, `bin/aria.mjs`, `lib/model-policy.mjs`: `engine`.
- `skills/release/SKILL.md`, `skills/orchestrate/SKILL.md`,
  `THIRD_PARTY_NOTICES.md`, `README.md`, `CHANGELOG.md`: `content`.
- `test/release-verify.test.mjs`: `test`.

## 3. Migrations and rollout

None.

## 4. Risks and alternatives considered

- **An `aria-release` workflow**, as the roadmap first said: rejected for
  now. A workflow pays off when agents work in parallel or a cheap model
  runs many steps. Here the commit and the tag push belong to the Lead
  (subagents are denied both), the approval is a click in the main
  session, and the rest are single commands. A workflow would add a
  controller turn per command and no parallelism. Revisit if a release
  grows steps an agent can do alone (for example, drafting the CHANGELOG
  from merged specs).
- Verifying the release body word for word: kept, normalised only for
  surrounding whitespace, so an edited release shows up.

## 5. Verification

`npm test`: `test/release-verify.test.mjs` against temporary repositories
with a bare `origin` and a stub `gh` on the `PATH`; `aria validate
contracts` for the skill.
