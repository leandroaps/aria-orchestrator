# Tasks: release on every merge to main

**Spec ID:** 0012
**Status:** Draft

- [ ] **T1** Write the failing tests of the version check (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R2.4

  As in `design.md` §5: import the pure functions of
  `.github/scripts/release-version.mjs` and run its CLI with `node` against
  `mkdtemp` git repositories. Record the red run in the handoff (the script
  does not exist yet).

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/release-version.test.mjs
  verification:
    - node --check test/release-version.test.mjs
  ```

- [ ] **T2** Process and docs (`content`) → R3.1, R3.2

  `skills/orchestrate/SKILL.md` step 12: before marking the pull request
  ready, bump the patch version in `.claude-plugin/plugin.json` and
  `package.json` and move the `## Unreleased` entries into
  `## <version> — <date>`; the merge publishes it. `README.md`: the status
  line no longer names a version. `CHANGELOG.md`: Unreleased entries for
  this spec (moved to 0.2.4 at close-out).

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - skills/orchestrate/SKILL.md
    - README.md
    - CHANGELOG.md
  verification:
    - node bin/aria.mjs validate contracts
  ```

The script and the two workflows (`.github/scripts/release-version.mjs`,
`.github/workflows/ci.yml`, `.github/workflows/release.yml`; R1.1 to R1.8,
R2.1 to R2.8) are not a task of this plan. `.github/**` is no agent's
territory, and `aria validate graph` refuses `lead` as a task owner (it
fails "owner \"lead\" is not an agent", although the spec skill allows
it; issue to follow). As spec 0009's R3, the Lead writes them by hand on
this branch after T1 and T2 are accepted, as in `design.md` §1, makes
T1's tests green with `npm test`, and the closing `security` review reads
them against the checks below.

## Lead checks before accepting

- T1: the red run fails only in `test/release-version.test.mjs`.
- Lead's `.github` change: `release.yml` has no `${{ … }}` inside a `run:`; job permissions are
  exactly `contents: write` and `actions: write`; the `if:` names this
  repository; every action in the release job is pinned by SHA.
- Lead's `.github` change: `ci.yml`'s `version` job runs on `pull_request` only and holds
  `contents: read`.

## Manual/external verification

- R1.8 (required job): the owner adds `version` to the required checks of
  `main` in the branch protection settings.
- R2.1, R2.2, R2.5: after this spec's pull request merges, the owner sees
  release v0.2.4 marked Latest at the merge commit and a `site` run started
  by the `release` workflow.
- R2.3: the owner (or the Lead) reruns the `release` workflow on that merge
  commit; it ends green and creates nothing.
- R2.6, R2.7, R2.8: the Lead and the closing `security` review read
  `release.yml` against the Lead checks above.

## Done criteria

- [ ] `npm test` green with the Lead's `.github` change (T1's tests pass).
- [ ] Every R#.# verified by `npm test`, or by the manual checks above.
- [ ] `security` reviewed the plan before dispatch and the change before
  done (CI/CD with a write token).
- [ ] Close-out: version 0.2.4 in both files and the CHANGELOG section.
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
