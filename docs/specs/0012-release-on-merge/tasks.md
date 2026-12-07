# Tasks: release on every merge to main

**Spec ID:** 0012
**Status:** Draft

- [ ] **T1** Write the failing tests of the version check (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R2.4

  As in `design.md` §5: import the pure functions of
  `.github/scripts/release-version.mjs` and run its CLI with `node` against
  `mkdtemp` git repositories. Record the red run in the handoff (the script
  does not exist yet).

  Isolation (SEC-0012-P5): create and change the temporary repositories
  only through the `git()` helper of `test/helpers/workspace.mjs`; give
  every CLI spawn an explicit `cwd` inside the temporary repository and an
  `env` whose `GITHUB_OUTPUT` points to a temporary file; never run
  `git config --global`, and never touch the real repository.

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - test/release-version.test.mjs
  verification:
    - node --check test/release-version.test.mjs
  ```

- [ ] **T2** Process and docs (`content`) → R3.1, R3.2, R3.3

  `skills/orchestrate/SKILL.md` step 12 (R3.1, R3.3): one conditional
  paragraph before "Mark the draft pull request…": where the project's
  `CLAUDE.md` or `AGENTS.md` requires a release on every merge, bump the
  version and write the CHANGELOG section as that file describes, before
  marking the pull request ready. No file name, version field or CHANGELOG
  layout of this repository in the skill; with no such rule, the skill
  says nothing about versions, and "Merge and deploy stay outside this
  skill" stays. `README.md`: the status line no longer names a version.
  `CHANGELOG.md`: Unreleased entries for this spec (moved to 0.2.4 at
  close-out).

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

- [ ] **T3** Accept SHA-pinned actions in the Node 24 check (`test`) → R2.7

  Added after approval (owner's decision, 2026-12-07): the release job pins
  its actions by commit SHA (`design.md` §1), and
  `test/node-version.test.mjs` ("every action in the workflows runs on
  Node 24") reads the major only from an `@vN` ref, so it fails on
  `release.yml`. Make it also accept `uses: <action>@<40 hex> # vN`, reading
  the major from the trailing comment, and fail on a SHA with no `# vN`
  comment. `@vN` refs keep working. Red run: the current test fails on
  `release.yml` at commit 4914b37.

  ```yaml task-meta
  id: T3
  depends_on: [T1]
  allowed_paths:
    - test/node-version.test.mjs
  verification:
    - node --test test/node-version.test.mjs
  ```

The script and the two workflows (`.github/scripts/release-version.mjs`,
`.github/workflows/ci.yml`, `.github/workflows/release.yml`; R1.1 to R1.8,
R2.1 to R2.11), the root `CLAUDE.md` (R3.4) and the `ci-cd` impact rule in
`aria.config.json` (R4.1) are not a task of this plan. None of them is an
agent's territory, and `aria validate graph` refuses `lead` as a task owner
(it fails "owner \"lead\" is not an agent", although the spec skill
allows it; issue to follow). As spec 0009's R3, the Lead writes them by
hand on this branch after T1 and T2 are accepted, as in `design.md` §1,
makes T1's tests green with `npm test`, and commits them as one separate
commit whose SHA goes to the closing `security` review, which reads that
diff against the checks below.

## Lead checks before accepting

- T1: the red run fails only in `test/release-version.test.mjs`; the test
  spawns the CLI with an explicit `cwd` and a temporary `GITHUB_OUTPUT`,
  and builds repositories only through `test/helpers/workspace.mjs`.
- T2: step 12's bump paragraph is conditional on the project's
  `CLAUDE.md`/`AGENTS.md` and names no file of this repository (R3.3).
- To make T1 green the Lead edits only `.github/**`; any change to
  `test/release-version.test.mjs` goes back to `test`.
- Lead's `.github` change: `release.yml` has no `${{ … }}` inside a `run:`; job permissions are
  exactly `contents: write` and `actions: write`; the `if:` names this
  repository, `push` and `refs/heads/main`; no `workflow_dispatch`
  trigger; checkout has `persist-credentials: false`; `GH_TOKEN` only on
  the `gh` steps; the tag lookup is `git ls-remote --exit-code` and only
  exit 2 counts as absent; every action in the release job is pinned by
  SHA.
- Lead's `.github` change: `ci.yml`'s `version` job runs on `pull_request` only and holds
  `contents: read`.
- Lead's config change: `aria classify` on `.github/workflows/release.yml`
  reports `security` required by rule `ci-cd` (R4.1); `CLAUDE.md` states
  the rule of R3.4.

## Manual/external verification

- R1.8 (required job): the owner adds `version` to the required checks of
  `main` in the branch protection settings.
- R2.1, R2.2, R2.5: after this spec's pull request merges, the owner sees
  release v0.2.4 marked Latest at the merge commit and a `site` run started
  by the `release` workflow.
- R2.3: the owner (or the Lead) reruns the `release` workflow on that merge
  commit; it ends green and creates nothing.
- R2.6, R2.7, R2.8, R2.9, R2.10, R2.11: the Lead and the closing `security` review read
  `release.yml` against the Lead checks above.
- R3.4: the Lead writes `CLAUDE.md`; the closing `security` review and the
  owner read it in the pull request.
- R4.1: the Lead runs the `aria classify` command of `design.md` §5 and
  records its output.

## Done criteria

- [ ] `npm test` green with the Lead's `.github` change (T1's tests pass).
- [ ] Every R#.# verified by `npm test`, or by the manual checks above.
- [ ] `security` reviewed the plan before dispatch and the change before
  done (CI/CD with a write token).
- [ ] Close-out: version 0.2.4 in both files and the CHANGELOG section.
- [ ] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
