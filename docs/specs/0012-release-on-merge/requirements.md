# Requirements: release on every merge to main

**Spec ID:** 0012
**Status:** Draft

## 1. Summary

The owner decided (2026-12-07) that every pull request merged on `main`
ships a release. The installed plugin was still 0.2.2 while specs 0009 and
0011 sat unreleased on `main`, and ARIA runs on itself through that
installed plugin. Today a release is a separate pull request, a tag the
owner pushes by hand (the push gate refuses tag pushes from the session)
and a `gh release create` run from the session. This spec moves the release
into the pull request that carries the change: the pull request bumps the
version and writes its CHANGELOG section, CI refuses one that does not, and
a GitHub Actions workflow publishes the tag and the release when it merges.

## 2. Goals

- Every merge on `main` produces the tag `v<version>` at the merge commit
  and a GitHub release whose notes are that version's CHANGELOG section,
  with no step by hand.
- A pull request that would merge without a new, consistent version is
  red in CI before the owner reviews it.
- The owner's review and merge of the pull request is the approval of the
  release: what ships is in the diff they merge.

## 3. Non-goals

- Bumping the version or writing the CHANGELOG from CI. The pull request
  carries them, so the owner reviews them; no bot commits to `main`.
- Minor and major bumps decided by a tool. The author picks the version;
  the check only requires it to be greater than `main`'s.
- Specs 0001 to 0003 (`aria release` commands, the tag gate and the
  `release` skill for projects that use ARIA). They describe the product;
  this spec is this repository's own pipeline. They stay Draft.
- Deleting, moving or re-publishing a release that already exists.

## 4. User stories and acceptance criteria

### R1. As the owner, I want a pull request without a proper version bump to be red, so that every merge can be released

Here "the version" is `version` in `.claude-plugin/plugin.json` on the
pull request's head, and "main's version" the same field on its base.

- **R1.1** IF the version does not match `MAJOR.MINOR.PATCH` (digits only), THEN the version check SHALL fail.
- **R1.2** IF the version is not greater than main's version by semantic version order, THEN the version check SHALL fail.
- **R1.3** IF `version` in `package.json` differs from the version, THEN the version check SHALL fail.
- **R1.4** IF `CHANGELOG.md` has no `## <version> — YYYY-MM-DD` heading, or the section under it is empty, THEN the version check SHALL fail.
- **R1.5** IF the `## Unreleased` section of `CHANGELOG.md` holds any entry, THEN the version check SHALL fail.
- **R1.6** IF the tag `v<version>` already exists in the repository, THEN the version check SHALL fail.
- **R1.7** WHEN the version check fails, it SHALL print which of R1.1 to R1.6 failed, and SHALL exit non-zero.
- **R1.8** WHEN a pull request targets `main`, CI SHALL run the version check as a required job.

### R2. As the owner, I want a merge to publish its release by itself, so that the installed plugin never lags `main`

- **R2.1** WHEN a commit is pushed to `main` and the tag `v<version>` does not exist, the release workflow SHALL create the tag `v<version>` at that commit and a GitHub release named `v<version>` whose notes are the version's CHANGELOG section.
- **R2.2** The release created by R2.1 SHALL be marked as the latest release.
- **R2.3** IF the tag `v<version>` already exists when the release workflow runs, THEN it SHALL create nothing and exit zero.
- **R2.4** IF the version, `package.json` or the CHANGELOG section fails R1.1, R1.3 or R1.4 on the pushed commit, THEN the release workflow SHALL fail and create no tag and no release.
- **R2.5** WHEN the release workflow creates a release, it SHALL start the `site` workflow, so that the project page shows the new release.
- **R2.6** The release workflow SHALL run only on pushes to `main` of `leandroaps/aria-orchestrator`, never on a pull request or a fork.
- **R2.7** The release workflow SHALL hold no permission other than `contents: write` and `actions: write`.
- **R2.8** No value read from the repository (the version, the CHANGELOG text) SHALL be expanded by the workflow into a shell command line; it reaches commands only through files or environment variables.

### R3. As the Lead, I want the close-out to write the release, so that a spec's pull request passes R1

- **R3.1** The orchestrate skill's close-out SHALL tell the Lead to bump the patch version in `.claude-plugin/plugin.json` and `package.json` and to move the `## Unreleased` entries into a `## <version> — <date>` section, before marking the pull request ready.
- **R3.2** The README status line SHALL NOT name a version, so that a release does not have to edit it.

## 5. Constraints and assumptions

- A release created with `GITHUB_TOKEN` does not trigger other workflows
  (GitHub's rule against recursive runs), so the `release: published`
  trigger of `site.yml` does not fire; `workflow_dispatch` is the exception
  GitHub allows, hence R2.5 and `actions: write`.
- `main` merges through pull requests reviewed by the code owner
  (`.github/CODEOWNERS`). A direct push to `main` would also be released;
  branch protection is outside this spec.
- `.github/**` is no agent's territory in `aria.config.json`: its task is
  the Lead's. The impact rule `plugin-guard-code` does not match it, but a
  workflow with write permission is CI/CD security: `security` reviews
  before dispatch and before done. The `.github` files are written by the
  Lead outside the run's tasks (tasks.md).
- v0.2.3 was released by hand (PR #81). This spec's own pull request
  carries 0.2.4 and is the first release made by the workflow.

## 6. Open questions

None.
