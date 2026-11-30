# Requirements: release skill

**Spec ID:** 0003
**Status:** Draft

## 1. Summary

Specs 0001 and 0002 give the commands and the gate; nothing yet tells the
Lead in what order to use them, or checks afterwards that the release came
out whole. This spec adds the `release` skill, the Lead's protocol from
"is this ready?" to "the release is verified", adapted from Addy Osmani's
`git-workflow-and-versioning` and `shipping-and-launch`, and
`aria release verify`. Last of three specs for ARIA's release.

## 2. Goals

- One protocol that takes a project from a ready `main` to a verified
  release, with the owner deciding the version and clicking the approval.
- A check after publishing that the tag, the version files, the CHANGELOG
  and the GitHub release agree.
- One documented install path, pinned to a release.

## 3. Non-goals

- Deploying, rollout, monitoring and rollback of a running service:
  everything of `shipping-and-launch` past its pre-release checklist.
- An `aria-release` workflow. Every step is the Lead's (a commit, a click,
  a push) or a single command; see design.md, section 4.
- Releasing from any branch but the remote's default branch.

## 4. User stories and acceptance criteria

### R1. As the owner, I want to know a release came out whole, so that a half-published release is caught at once

- **R1.1** WHEN `aria release verify <version>` runs and every condition of R1.2 to R1.4 holds, the command SHALL exit 0.
- **R1.2** IF the tag `<prefix><version>` is not on the remote, or points at a commit other than the one recorded in the consumed release approval, THEN `verify` SHALL report a finding.
- **R1.3** IF a version file at the tag's commit does not hold `<version>`, THEN `verify` SHALL report a finding naming the file.
- **R1.4** IF the GitHub release for the tag does not exist, is a draft, or its body differs from `aria release notes <version>` beyond surrounding whitespace, THEN `verify` SHALL report a finding.
- **R1.5** IF `verify` reports any finding, THEN it SHALL exit 1 and list every finding.

### R2. As the Lead, I want one protocol for a release, so that I never skip a step or take one the owner did not approve

- **R2.1** The plugin SHALL ship a `release` skill that passes `aria validate contracts`.
- **R2.2** The skill SHALL give these steps in this order: `aria release check`; the owner picks the version, the proposed one as the recommended option; `aria release prepare` on a branch `release/<version>`; commit and a pull request opened by the `pr` agent; after the owner merges, `aria release plan` and the approval question exactly as printed; an annotated tag on the approved commit and a push of that one tag; `gh release create --verify-tag` with the notes from `aria release notes`; `aria release verify`.
- **R2.3** The skill SHALL state that a refusal from `check`, `plan`, the push gate or `verify` stops the release, and that the Lead reports it instead of working around it.
- **R2.4** The skill SHALL state the versioning rules: the bump matches what consumers can observe, a doubtful change counts as breaking, and a CHANGELOG entry is written with the change, not at release time.
- **R2.5** The `orchestrate` skill's close-out SHALL remind the Lead that a change consumers can observe needs a CHANGELOG entry under `## Unreleased`.
- **R2.6** `THIRD_PARTY_NOTICES.md` SHALL list the `release` skill with the two source files and what was adapted.

### R3. As someone adopting ARIA, I want one documented way to install it, so that I get a released version and know how to update

ARIA is distributed through its own marketplace, this repository. The
Anthropic Directory accepts command hooks, workflow scripts and `bin/` only
from Verified organizations, and ARIA's rules are enforced by exactly those
(submission attempt of 2026-11-30, recorded in `docs/validation/0002.md`).

- **R3.1** The README's install section SHALL give the marketplace command pinned to the latest release tag (`leandroaps/aria-orchestrator#v<version>`), the install command, and how to move to a newer release.
- **R3.2** The install section SHALL state that ARIA is not in the Anthropic Directory and why, in one or two sentences.
- **R3.3** The `release` skill SHALL include updating the tag in the install section as part of `aria release prepare`'s pull request.

## 5. Constraints and assumptions

- `gh` is installed and authenticated where releases are published.
- The release approval and its consumption are those of spec 0002.

## 6. Open questions

- None.
