# Design: release prepare

**Spec ID:** 0001
**Status:** Draft

## 1. Approach

A new module, `lib/release.mjs`, with pure functions over text and a thin
layer that reads git and files:

- `parseChangelog(text)`: the sections, in order, each with its heading,
  version (or `Unreleased`), `###` headings and entries.
- `proposeBump(unreleased, current)`: R2.1 to R2.3.
- `releaseFindings(root, config)`: R1.2 to R1.6, all collected (R1.7). Git
  runs through `hardenedGit` from `lib/run-evidence.mjs`, as `push-gate`
  does; the remote tag check is `git ls-remote --tags origin`.
- `setVersion(text, version)`: replaces the value of the top-level
  `"version"` key only, found by parsing the JSON and locating that key
  at depth 1, so formatting and key order stay (R3.1).
- `prepareRelease(root, config, version)`: computes every new file content
  in memory first, writes each to a temporary file beside it and renames
  them all; on any error it restores the files already renamed from their
  originals kept in memory (R3.5).

`bin/aria.mjs` gains `release check`, `release prepare <version>` and
`release notes <version>`, with `--json` (R5.3) and the usual exit codes.

`schema/aria.config.schema.json` and `lib/config.mjs` gain the `release`
object (R5.1, R5.2), with the same containment checks as `specs.dir`.

## 2. Interfaces and data

- `lib/release.mjs`, `bin/aria.mjs`, `lib/config.mjs`,
  `schema/aria.config.schema.json`: `engine`.
- `test/release.test.mjs`, with fixtures under `test/fixtures/release/`:
  `test`.
- The CLI section of `README.md` and the CHANGELOG entry: `content`.

## 3. Migrations and rollout

None. A config without `release` gets the defaults.

## 4. Risks and alternatives considered

- Version in `package.json` read from the tag at build time, as Addy's
  skill suggests: rejected, a Claude Code plugin's `plugin.json` must hold
  its version literally.
- A bump from Conventional Commits: rejected, the CHANGELOG is already
  curated and the commits of this project do not follow that format.
- Pre-1.0 breaking changes bump minor (R2.1), per semver's rule that 0.y.z
  may change at any time; the owner can still choose any greater version.

## 5. Verification

`npm test`: `test/release.test.mjs` against temporary git repositories with
a bare `origin`, as the run controller's tests do.
