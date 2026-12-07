# Design: release on every merge to main

**Spec ID:** 0012
**Status:** Draft

## 1. Approach

One small Node script holds every rule, and two workflow jobs call it:

- `.github/scripts/release-version.mjs`, no dependencies, Node from
  `.nvmrc`. Subcommands:
  - `check --base <ref>`: the R1 checks on the working tree against the
    `plugin.json` at `<ref>` (read with `git show <ref>:.claude-plugin/plugin.json`,
    the ref passed as an argv element after `--end-of-options`). Prints one
    line per failed rule (`R1.2: 0.2.3 is not greater than 0.2.3`) and exits 1
    (R1.7). Tag existence: `git rev-parse -q --verify refs/tags/v<version>`
    after a `fetch --tags` done by the workflow (R1.6).
  - `publish-info`: the R1.1, R1.3 and R1.4 checks only (R2.4), then writes
    `version` to `$GITHUB_OUTPUT` and the section to a notes file given as
    an argument. It never calls git or the GitHub API.
  - Pure functions exported for the tests: `parseVersion`, `compareVersions`,
    `changelogSection(text, version)`, `unreleasedEntries(text)`,
    `checkRelease({ version, packageVersion, baseVersion, changelog, tagExists })`
    returning the list of failed rules.
- `ci.yml` gains a `version` job on `pull_request` only: checkout with
  `fetch-depth: 0`, `git fetch --tags`, then
  `node .github/scripts/release-version.mjs check --base "$BASE_SHA"` with
  `BASE_SHA: ${{ github.event.pull_request.base.sha }}` in `env` (R1.8, R2.8).
  Making it required is a branch-protection setting the owner switches on.
- `.github/workflows/release.yml`, on `push` to `main`:
  - `if: github.repository == 'leandroaps/aria-orchestrator'` (R2.6);
    `permissions: contents: write, actions: write` at job level, `contents:
    read` at workflow level (R2.7); `concurrency: release`, not cancelled.
  - Steps: checkout; `node … publish-info "$RUNNER_TEMP/notes.md"` (fails →
    nothing created, R2.4); if `gh release view "v$VERSION"` or the tag
    exists → stop with success (R2.3); else
    `gh release create "v$VERSION" --target "$GITHUB_SHA" --title "v$VERSION" --notes-file "$RUNNER_TEMP/notes.md" --latest`
    (R2.1, R2.2), then `gh workflow run site.yml --ref main` (R2.5).
  - `VERSION` comes from the step output into `env:`, never as
    `${{ steps.x.outputs.version }}` inside `run:` (R2.8); the script has
    already refused anything but digits and dots.
  - Third-party actions pinned by commit SHA in this job, since it holds a
    write token.
- Process (R3): the orchestrate skill's step 12 gains the bump; the README
  status line says "See the CHANGELOG for the current version" instead of
  `v0.2.3`.

## 2. Interfaces and data

| File | Change | Owner |
|---|---|---|
| `.github/scripts/release-version.mjs` | new | Lead, outside the run |
| `.github/workflows/ci.yml` | `version` job | Lead, outside the run |
| `.github/workflows/release.yml` | new | Lead, outside the run |
| `test/release-version.test.mjs` | tests of the pure functions and the CLI exit codes | `test` |
| `skills/orchestrate/SKILL.md`, `README.md`, `CHANGELOG.md` | R3, and this release's section | `content` |
| `package.json`, `.claude-plugin/plugin.json` | 0.2.3 → 0.2.4 | Lead, close-out |

## 3. Migrations and rollout

No stored data. Order matters only once: this spec's pull request must
carry 0.2.4 and its CHANGELOG section, or its own `version` job is red.
After merge the release workflow publishes v0.2.4; if it fails, the owner
can rerun it (R2.3 makes reruns safe) or publish by hand as before.

## 4. Risks and alternatives considered

- **A bot-maintained release PR (release-please style).** Rejected by the
  owner: two merges per change, against "every merge ships".
- **The workflow bumps and commits to `main`.** Rejected: unreviewed bot
  commits on `main`, and a guard needed so its own push does not release
  again.
- **Reusing `aria release` from spec 0001.** Not implemented yet, and it is
  product code for every project; this repository's pipeline should not
  wait on it. When 0001 lands, the script can call it.
- **Risk: a PR that only touches docs or a spec draft still needs a bump.**
  Accepted by the owner's rule: every merge ships.
- **Risk: two PRs open with the same next version.** The second to merge
  turns red on R1.2/R1.6 after rebasing on `main`; its author bumps again.
- **Risk: write token in CI.** Limited to one job on `push` to `main` of
  this repository, two permissions, pinned actions, no expression
  interpolation in `run:`.

## 5. Verification

| R | How | Green means |
|---|---|---|
| R1.1–R1.7 | `test/release-version.test.mjs`: `checkRelease` per rule; the CLI on a `mkdtemp` git repo for exit code and the `R1.x` line | each bad input fails exactly its rule; a good one passes |
| R2.4 | same file: `publish-info` on a bad version / missing section | exit 1, no notes file |
| R2.1 (notes) | same file: `changelogSection` on this repo's CHANGELOG for 0.2.2 | the section text, without the next heading |
| R1.8, R2.1–R2.3, R2.5–R2.8 | Lead + `security` read `ci.yml`/`release.yml`; after merge the owner sees v0.2.4 published and the site redeployed | release v0.2.4 Latest at the merge commit, `site` run started by `release` |
| R3.1, R3.2 | `npm test` (contracts) + reading the diff | step 12 names the bump; README has no version |
