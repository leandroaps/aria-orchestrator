# Requirements: safe output for aria usage

**Spec ID:** 0015
**Status:** Implemented (run 20261210T020450Z-79f9bc, commits 5ec021c, 746462e; every R#.# verified by npm test, 599/599, and R2.1 by the manual check on PR #91). `tableName` now doubles backslashes before escaping control characters, not after (SEC-0015-F2, stricter). Accepted residual: the lstat/open race (design.md §4)

## 1. Summary

The final security review of spec 0013 (PR #84) found three Low issues in
`aria usage`, left as known risks in `docs/specs/0013-token-usage/design.md`
§4 and filed as issues #85, #86 and #87:

- SEC-0013-F1 (#85): a symbolic link on the `<session>/workflows` directory
  is followed, so a `workflowName` from outside the sessions directory can
  reach the table.
- SEC-0013-F2 (#86): attribution names are escaped for the table but not
  for GitHub Markdown. Once the Lead pastes the table into a pull request,
  `@login` notifies a user and an image name loads a remote image.
- SEC-0013-F3 (#87): the Skipped lines and Warnings lists, and the
  `sessions` field of `usage.json`, name session files of every branch,
  and the Lead currently cuts the lists out of the pull request by hand.

This spec closes the three issues. After it, stdout of `aria usage` is
exactly the table to paste, and nothing it names comes from another branch
or from outside the sessions directory.

## 2. Goals

- No file reached through a symbolic link below the sessions directory is
  read, whichever path component is the link.
- Pasting stdout of `aria usage` into a pull request mentions no one, loads
  no image and makes no link from an attribution name.
- No session id of another branch appears in stdout, stderr or
  `usage.json`.
- Step 12 of the orchestrate skill needs no manual trimming: the Lead pastes
  stdout as it is.

## 3. Non-goals

- Closing the race between `lstat` and `open` on a path that changes while
  the command runs. Exploiting it needs write access to the owner's
  `~/.claude`; see `design.md` §4.
- Refusing a sessions directory that is itself a symbolic link (for
  example a `~/.claude` linked to a dotfiles folder).
- Changing what is counted, how it is attributed, the columns, the order or
  the exit codes of spec 0013, other than R3.4 below.
- Neutralising Markdown anywhere other than the attribution names of the
  table (the `Total` label and the numbers are fixed text).
- Issues #70, #74–#79, #82 and #88–#89.

## 4. User stories and acceptance criteria

The terms "the sessions directory" and "a counted message" are those of
`docs/specs/0013-token-usage/requirements.md` §4. Every criterion of spec
0013 stays in force unless one below says otherwise.

### R1. As the owner, I want no file read through a linked directory, so that names in the table come only from my sessions directory

- **R1.1** IF a `<session>` directory, a `subagents` directory or any directory below it is a symbolic link, THEN `aria usage` SHALL read no file through it.
- **R1.2** IF the `<session>/workflows` directory is a symbolic link, THEN `aria usage` SHALL read no workflow file through it.
- **R1.3** WHEN a workflow file is not read because of R1.2, the workflow name SHALL be `unknown` and the output SHALL list the warning of spec 0013 R2.4, naming the file.
- **R1.4** WHEN the sessions directory itself is reached through a symbolic link, `aria usage` SHALL read it and give the same rows and totals as for the directory it points to.

### R2. As the Lead, I want the table safe to paste into a pull request, so that a name cannot mention anyone or load anything

- **R2.1** In the Markdown table, each attribution name SHALL be written inside a code span.
- **R2.2** IF an attribution name contains backticks, THEN its code span SHALL be delimited by one more backtick than the longest run of backticks in the name.
- **R2.3** IF an attribution name begins or ends with a backtick, THEN the code span SHALL hold one space between each delimiter and the name.
- **R2.4** Inside the code span, the escaping of spec 0013 R3.7 (control characters, line breaks, `|` and `\`) SHALL still apply, so that every table row keeps exactly seven cells.
- **R2.5** The `Total` row's label SHALL stay the plain word `Total`.

### R3. As the owner, I want the output to name only my run's branch, and stdout to be only the table, so that nothing else leaks into a public pull request

- **R3.1** The `sessions` field of `usage.json`, and of the `--json` output, SHALL list only sessions that hold at least one counted message.
- **R3.2** Skipped-line counts (spec 0013 R1.6) SHALL be reported only for files that hold at least one counted message.
- **R3.3** Warnings (spec 0013 R2.4) SHALL name only files read to attribute a counted message.
- **R3.4** WHEN `aria usage` succeeds without `--json`, stdout SHALL hold only the Markdown table, and the Skipped lines and Warnings lists SHALL be written to stderr.
- **R3.5** WHEN `aria usage` succeeds with Skipped lines or Warnings, it SHALL still exit 0.

### R4. As the Lead, I want the documents to match the code, so that no one trims the output by hand or trusts a stale known risk

- **R4.1** Step 12 of `skills/orchestrate/SKILL.md` SHALL tell the Lead to paste stdout of `aria usage` unchanged, and that what it writes to stderr is not for the pull request.
- **R4.2** `docs/specs/0013-token-usage/` SHALL cite spec 0015 where it records SEC-0013-F1, F2 and F3 (the `Status:` lines and `design.md` §4), and T2's `→` list in its `tasks.md` SHALL include R1.9 and R3.7.
- **R4.3** The privacy note in `docs/specs/0013-token-usage/requirements.md` §5 SHALL say that the table on stdout is meant for the pull request and the rest of the output stays local.

## 5. Constraints and assumptions

- Node has no `openat`, so a check on a directory and the later `open` of
  a file under it are separate calls. R1 is met by `lstat` on every path
  component below the sessions directory before a file is opened, with the
  files themselves still opened with `O_NOFOLLOW` (spec 0013 R1.9).
- GitHub renders a code span literally: no mention, no link, no image, no
  issue reference. In a table cell GitHub still splits on an unescaped `|`,
  even inside a code span, which is why R2.4 keeps the `\|` escape. A
  backslash doubled by R2.4 may show as two backslashes inside the code
  span; the name stays readable and the row stays intact.
- `lib/**`, `bin/**` and `skills/**` match the impact rule
  `plugin-guard-code`: `security` reviews the plan before dispatch and the
  change before done.

## 6. Open questions

None.
