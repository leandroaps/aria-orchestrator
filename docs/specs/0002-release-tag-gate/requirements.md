# Requirements: release tag gate

**Spec ID:** 0002
**Status:** Draft

## 1. Summary

A release becomes public when its tag reaches the remote. Today nothing in
ARIA guards that: `git push --tags` passes `push-gate` unchecked,
`gh release create` without `--verify-tag` creates the tag on GitHub
directly, and the `pr` agent's `gh api repos/…` allowance can send a POST.
When v0.1.0 was tagged, only Claude Code's auto mode stopped an unapproved
push. This spec makes the owner's click the only way a release tag leaves
the machine, as the plan approval is for a run. Second of three specs for
ARIA's release; it builds on `aria release` from spec 0001.

## 2. Goals

- A release tag reaches the remote only after the owner clicked an
  approval for that version at that commit, recorded by the question hook.
- Every path ARIA can see that publishes a tag or a release goes through
  that check.

## 3. Non-goals

- Guarding commands the owner types in their own terminal or with `!`:
  hooks do not see them, and the owner may publish by hand.
- Branch protection or GitHub rulesets; CI stays the guarantee for branches.
- Deleting or moving a published tag.

## 4. User stories and acceptance criteria

### R1. As the owner, I want to approve a release by clicking, so that a model cannot approve it for me

- **R1.1** WHEN `aria release plan <version>` runs, the command SHALL print the release approval question for `<version>` at the commit of the remote's default branch, with the commit's first 12 hex digits in the question.
- **R1.2** IF the version files at that commit do not hold `<version>`, or `aria release check` would report R1.2 or R1.4 to R1.6 there, THEN `plan` SHALL refuse.
- **R1.3** WHEN the owner clicks the yes option of exactly that question in the main interactive session, the question hook SHALL record a release approval with the version and the full commit.
- **R1.4** IF the question was answered with pre-filled `answers`, from a subagent, or differs from the template in any key or text, THEN the hook SHALL record no release approval, with the same rejection reasons as the plan approval.
- **R1.5** The release question's texts SHALL live in `locales/<locale>.json`, in every supported locale.

### R2. As the owner, I want a tag push refused without my approval, so that a release cannot be published by mistake

- **R2.1** WHEN a `git push` names a tag (`<prefix><version>`, `refs/tags/…`, or a refspec whose source is a tag), `push-gate` SHALL allow it only if an unconsumed release approval exists for that version, the local tag points at the approved commit, and the version files at that commit hold the version.
- **R2.2** IF any condition of R2.1 fails, THEN `push-gate` SHALL refuse the push and name the failed condition and the command that fixes it.
- **R2.3** IF a `git push` carries `--tags`, `--follow-tags`, `--all` or `--mirror`, THEN `push-gate` SHALL refuse it and tell the Lead to push the one tag by name.
- **R2.4** WHEN a tag push is allowed, `push-gate` SHALL consume that approval, so a second push of the same version needs a new click.
- **R2.5** IF one `git push` names more than one tag, THEN `push-gate` SHALL refuse it.

### R3. As the owner, I want a GitHub release created only for an approved tag, so that `gh` is not a way around the gate

- **R3.1** IF `gh release create` runs without `--verify-tag`, THEN the hook SHALL refuse it.
- **R3.2** IF `gh release create <tag> --verify-tag` runs and `<tag>` is not on the remote at the commit of a release approval consumed by R2.4, THEN the hook SHALL refuse it.
- **R3.3** IF a `gh api` command sends anything other than a GET to a `releases` or `git/refs` or `git/tags` endpoint, THEN the hook SHALL refuse it, for the Lead and for every subagent.
- **R3.4** The `pr` agent's `gh api` allowance SHALL accept only GET requests.

### R4. As the owner, I want subagents kept out of releases entirely, so that only the Lead and I publish

- **R4.1** IF a subagent runs `aria release plan`, `gh release` (any subcommand but `view` and `list`), or any `git push`, THEN the tool guard SHALL deny it.

### R5. As someone installing the plugin, I want every hook disclosed, so that nothing it runs or writes is a surprise

The Anthropic Directory's security scan rejects behaviour a plugin does not
disclose; this is also what an owner needs before trusting the guards.

- **R5.1** The README's "Hooks" table SHALL have one row per entry of `hooks/hooks.json`, naming its event, its matcher and its script.
- **R5.2** Each row SHALL state what the hook can deny and every path it writes, or that it writes nothing.
- **R5.3** The "Hooks" section SHALL state that no hook makes a network request.
- **R5.4** IF an entry of `hooks/hooks.json` has no row in the table, or a row names an event, matcher or script that `hooks/hooks.json` does not, THEN `npm test` SHALL fail naming it.

## 5. Constraints and assumptions

- The release approval reuses the approval registry
  (`lib/approval-registry.mjs`): same directory, same file checks, same
  hook digest, a new event type.
- A wrapped push (`sh -c`, `eval`, an alias) is already refused by
  `push-gate`; the same reading covers tag pushes.

## 6. Open questions

- None.
