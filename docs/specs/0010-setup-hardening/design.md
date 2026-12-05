# Design: setup hardening

**Spec ID:** 0010
**Status:** Implemented (run 20261205T023842Z-73c20d, commit ae402c4; S0010-FINAL-1 fixed by the Lead outside the run in 1a0e1b1 and bdf1427, owner decision); npm test 474/474. R3.2 is verified only conditionally: this machine's Node puts no position in JSON.parse errors, so the test requires it only when the parser gives one. R4.1 and R4.2 are verified by the skill-text tests; the manual /setup check in a scratch repository is not done yet. Final security review: Low/Info only, open in issues #64 (FINAL-2), #65 (FINAL-3), #66 (FINAL-4)

## 1. Approach

Small changes in the two places spec 0005 put the logic, with no new
module.

### `lib/init.mjs` (engine)

- **R1.1, R1.2, R1.3.** `planInit` already checks every `allowedPaths` and
  `defaultVerification` entry against `CONTROL_CHARACTER` before building
  the file list (spec 0005 R2.9, R2.13). Widen the pattern to
  `/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/` and add a second check, on
  `allowedPaths` only, for a backtick. Both produce a problem naming the
  agent, like the existing check, so `refuseInit` reports them and nothing
  is written. Write U+2028 and U+2029 as `\u2028` and `\u2029` escapes in
  the source: as raw characters they end a regex literal and the file no
  longer parses.
- **R2.1, R2.4.** `planInit` pushes `aria.config.json` first. Keep the plan's
  order for `--dry-run` output, but have `writeInit` write every other file
  first and the config last.
- **R2.2, R2.5.** `writeInit` records each path once written. On a failure it
  throws an error carrying `{ failed, written }` (a small `InitWriteError`
  class, exported), instead of the raw `fs` error.

### `bin/aria.mjs` (engine)

- **R2.2, R2.3, R2.5.** `init` wraps `writeInit` in `try`/`catch`. On an
  `InitWriteError` it reports through `refuseInit`-style output: the human
  message names the failed file and lists `written`; `--json` prints
  `{ ok: false, problems, written }`. Exit 1. Any other error is rethrown,
  as today.
- **R3.1, R3.2.** Replace `error.message` in the non-JSON branch with
  `--from file "<name>" is not valid JSON` plus ` (at position N)` when
  `/position (\d+)/` matches the parser's message. Only the digits are kept
  from the message.

- **R3.3, R3.4.** When the config came from `--from`, the problems from
  `normalizeConfig` are redacted before they are printed (human and
  `--json`): the `(found: …)` part is dropped, including the joined list of
  the read-only `allowedPaths` message, and `<path>.<key>: unknown key`
  lines under one parent path become one `<path>: N unknown key(s)` line,
  keeping each "did you mean" suggestion (a name the config defines, not
  file content). `lib/config.mjs` is not changed: `aria validate` keeps
  its full messages for the repository's own config. Where the redaction
  lives (a `planInit` option or a helper `bin/aria.mjs` applies) is the
  engine's choice, inside the two files of T2.

### `skills/setup/SKILL.md` (content)

- **R4.1, R4.2.** Step 2's option list: Write's description becomes
  "write these files, granting: `<agent>`: `<paths>`; … ; read-only:
  `<agent>`", built from the dry-run JSON's `config.agents`. The skill
  already forbids inventing values (spec 0005 R3.2); the same sentence
  covers the description.

## 2. Tests

- `test/init-cli.test.mjs`: a `--from` config with a backtick path, one
  with `\u0085`, one with ` `: exit 1, the agent named, the workspace
  unchanged (R1). For R2.1 and R2.4, `writeInit` called directly
  with a target planted after `planInit`, as spec 0005's R2.12 test does:
  an `InitWriteError` naming it, and no `aria.config.json`. For R2.2, R2.3
  and R2.5, the CLI run against a workspace whose `.claude/agents/` exists
  with mode `0o555`, so the agent file's create fails: exit 1, no
  `aria.config.json`, the failed path and the written `.gitignore` named,
  no `    at ` stack line in stderr, and the `--json` shape. Skip that case
  when the tests run as root. A non-JSON `--from` file holding `SECRET_VALUE_123`: exit 1,
  stderr names the file and does not contain `SECRET_VALUE_123` (R3.1, R3.2).
  A valid-JSON `--from` file whose `allowedPaths` is the string
  `SECRET_VALUE_456`, and one with an unknown root key `SECRET_KEY_789`:
  exit 1, the field path named, neither secret in stdout or stderr, human
  and `--json` (R3.3, R3.4). The `\u2028` and `\u2029` cases of R1.2 are
  separate tests.
- `test/setup-skill.test.mjs`: the skill text states R4.1 and R4.2.

## 3. Migrations and rollout

None: no stored data changes. A config that was written before 0.2.1 with
a backtick or a C1 character in a path is not re-checked; `aria init`
never reads an existing config (spec 0005 R2.5).

## 4. Risks and alternatives considered

- **Escape backticks instead of refusing them (#38).** Rejected: an escaped
  entry would still render differently in different Markdown readers, and
  refusing matches how R2.13 already treats unsafe characters.
- **Roll back on a failed write (#41).** Rejected: removing files after a
  failure can remove a file that another process created in between;
  writing the config last gives the same retry with no deletion.
- **Drop the position from the JSON error (#42).** Rejected: the position
  helps fix the file and carries no content.
