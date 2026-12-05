# Requirements: setup hardening

**Spec ID:** 0010
**Status:** Implemented (run 20261205T023842Z-73c20d, commit ae402c4; S0010-FINAL-1 fixed by the Lead outside the run in 1a0e1b1 and bdf1427, owner decision); npm test 474/474. R3.2 is verified only conditionally: this machine's Node puts no position in JSON.parse errors, so the test requires it only when the parser gives one. R4.1 and R4.2 are verified by the skill-text tests; the manual /setup check in a scratch repository is not done yet. Final security review: Low/Info only, open in issues #64 (FINAL-2), #65 (FINAL-3), #66 (FINAL-4)

## 1. Summary

The final security review of spec 0005 (`aria init` and the `setup` skill)
found five Low/Info defects, tracked as issues #38 to #42 and listed as
known issues of 0.2.0. Since 0.2.0, the site's Setup page sends every new
user through `/aria-orchestrator:setup` first, so these defects now sit on
the first thing a user runs. This spec fixes them for 0.2.1.

## 2. Goals

- No text taken from a `--from` config can change the prose of a
  generated agent file.
- A failed `aria init` can be run again without cleaning up by hand, and
  says what it wrote before it failed.
- No error from `aria init` prints the content of the file it was given.
- The owner can see what Write grants from the question dialog alone.

## 3. Non-goals

- New `aria init` features, or changes to what it infers (spec 0005 R1).
- Rolling back files that were already written when a write fails. The
  config is written last instead, so a retry works (R2).
- Editing spec 0005's text. Its R2.13 stays as written; R1.2 below extends
  it, and spec 0005 is cited, not rewritten.
- The impact rule of issue #54: fixed in its own pull request (#57) before
  this spec runs, so this run's plan already requires `security`.

## 4. User stories and acceptance criteria

### R1. As a user, I want `aria init` to refuse a config that could change a generated file's prose, so that a `--from` file cannot slip instructions into an agent

- **R1.1** IF an entry of `allowedPaths` contains a backtick (`` ` ``), THEN `aria init` SHALL exit 1 naming the agent, and SHALL write nothing, with or without `--dry-run`. (Issue #38.)
- **R1.2** IF an entry of `allowedPaths` or `defaultVerification` contains a C1 control character (U+0080 to U+009F), U+2028 or U+2029, THEN `aria init` SHALL exit 1 naming the agent, and SHALL write nothing, as spec 0005 R2.13 does for C0 controls and U+007F. (Issue #39.)
- **R1.3** The checks of R1.1 and R1.2 SHALL run before the first file is written, as spec 0005 R2.9 requires of its checks.

### R2. As a user, I want a failed `aria init` to leave a state I can retry, so that I never clean up a half-written setup by hand

- **R2.1** WHEN `aria init` writes, the system SHALL write `aria.config.json` after every other file it creates or appends to. (Issue #41.)
- **R2.2** IF writing a file fails, THEN `aria init` SHALL exit 1 with a message that names the file that failed and lists every file already written in that run.
- **R2.3** IF writing a file fails, THEN `aria init` SHALL NOT print a stack trace.
- **R2.4** IF writing a file fails, THEN `aria init` SHALL NOT have written `aria.config.json`, so that running it again is not refused by spec 0005 R2.5.
- **R2.5** WHEN `aria init --json` fails to write a file, the system SHALL print `{ ok: false, problems, written }`, where `written` lists the paths already written.

### R3. As a user, I want `aria init` errors to never echo my files, so that a wrong `--from` path does not leak its content into the terminal or the session

- **R3.1** IF the `--from` file is not valid JSON, THEN `aria init` SHALL exit 1 with a message that names the file and SHALL NOT include any part of the file's content. (Issue #42.)
- **R3.2** WHERE the JSON parser reports a position, the message of R3.1 SHALL include that position as a number.
- **R3.3** WHEN the config came from `--from` and is refused for a problem of its shape (spec 0005's config checks), each problem `aria init` prints SHALL name the field path and what was expected, and SHALL NOT include a value taken from the file. (Pre-dispatch security finding S0010-PLAN-1.)
- **R3.4** WHEN the config came from `--from` and holds keys the config does not define, `aria init` SHALL report how many there are under each parent path, with any "did you mean" suggestion, and SHALL NOT print the unknown key names. Agent names, which R1 requires an error to name, stay named.

### R4. As a user, I want the Write option to say what it grants, so that I can approve from the question dialog alone

- **R4.1** The `setup` skill SHALL tell the Lead to give the Write option a description that names each write agent and the paths it may write, taken from the `aria init --dry-run --json` output and never invented. (Issue #40.)
- **R4.2** The skill SHALL tell the Lead to name the read-only agents in the Write option's description as read-only.

## 5. Constraints and assumptions

- `aria init` stays dependency-free and synchronous, as in spec 0005.
- Node 24's `JSON.parse` error message includes an excerpt of the input
  (the reason for R3.1), and may include `position N`.
- A backtick has no meaning in a glob that `aria` matches (`lib/impact.mjs`
  treats it as a literal), so refusing it removes no useful config.

## 6. Open questions

None.
