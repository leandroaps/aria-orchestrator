# Tasks: release on every merge to main

**Spec ID:** 0012
**Status:** Implemented (T1–T3, the Lead's `.github`, `CLAUDE.md` and `ci-cd` rule, 0.2.4 bump); R1.8 pending the owner's required-check setting; R2.1–R2.3 and R2.5 observable only after merge

- [x] **T1** Write the failing tests of the version check (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R1.6, R1.7, R2.4 — landed in 8fef335 (red run recorded; green with the script, 29/29)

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

- [x] **T2** Process and docs (`content`) → R3.1, R3.2, R3.3 — landed in 8fef335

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

- [x] **T3** Accept SHA-pinned actions in the Node 24 check (`test`) → R2.7 — landed in 879a2a2 (red run recorded; 6/6)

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

## Lead's work outside the tasks

Landed in 4914b37. Under its own heading so that the plan parser does not
count it as part of the last task's body (SEC-0012-F1); the requirements it
covers are listed under "Manual/external verification".

The script and the two workflows (`.github/scripts/release-version.mjs`,
`.github/workflows/ci.yml`, `.github/workflows/release.yml`), the root
`CLAUDE.md` and the `ci-cd` impact rule in `aria.config.json` are not a
task of this plan. None of them is an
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

- R1.8 (required job): **pending.** The owner adds `version` to the
  required checks of `main` in the branch protection settings; today only
  `test` is required (SEC-0012-F2), so a red `version` job does not block a
  merge yet.
- R1.1 to R1.7, R2.4: `test/release-version.test.mjs`, green in `npm test`
  (548/548) and `node .github/scripts/release-version.mjs check --base
  origin/main` prints `version 0.2.4: ok`.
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
  records its output. Recorded: `required: ["security"]`, rules
  `governance` and `ci-cd`.

## Accepted risks (closing security review)

- SEC-0012-F3: the Node 24 check trusts the `# vN` comment next to a SHA
  pin. Today's pins were checked upstream (checkout v5, setup-node v5); a
  future pin change is caught by the required `security` review of the
  `ci-cd` rule, which confirms SHA and tag.
- SEC-0012-F4: `ci.yml`'s `version` job uses `@v5` tags, not SHA pins, as
  `design.md` §1 limits pinning to the job holding a write token. It holds
  `contents: read`, no secret, and persists no credentials.
- SEC-0012-F5: the run's `plan.json` keeps the first presented plan, while
  the approval binds the later digest. Plugin behaviour, to file as an
  issue together with `aria run plan` writing to the run (SEC-0012-P0).

## Done criteria

- [x] `npm test` green with the Lead's `.github` change (T1's tests pass): 548/548.
- [ ] Every R#.# verified by `npm test`, or by the manual checks above: R1.8 pending (owner setting); R2.1–R2.3, R2.5 checked after merge.
- [x] `security` reviewed the plan before dispatch and the change before
  done (CI/CD with a write token).
- [x] Close-out: version 0.2.4 in both files and the CHANGELOG section (0077d96).
- [x] `Status:` updated in the three files (by the Lead at close-out).
- [ ] The draft pull request marked ready for review.
