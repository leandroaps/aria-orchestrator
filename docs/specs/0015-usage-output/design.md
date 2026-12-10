# Design: safe output for aria usage

**Spec ID:** 0015
**Status:** Implemented (run 20261210T020450Z-79f9bc, commits 5ec021c, 746462e; every R#.# verified by npm test, 599/599, and R2.1 by the manual check on PR #91). `tableName` now doubles backslashes before escaping control characters, not after (SEC-0015-F2, stricter). Accepted residual: the lstat/open race (design.md §4)

## 1. Approach

The whole change is in `lib/token-usage.mjs` and in the `usage` command of
`bin/aria.mjs`. It builds on spec 0013 and does not revisit any decision
in it.

**Linked directories (R1).** `logFiles` and `walkAgents` already call
`kindOf` (an `lstat`) on every `<session>`, `subagents` and walked
directory, and skip a link, so R1.1 holds today and its tests are
regression tests. The gap is the workflow file: `workflowPath` is built as
`<dir>/<session>/workflows/<wf-id>.json`, and `readName` checks only its last
component. The fix is a helper, `insideWithoutLinks(dir, path)`. It runs
`lstat` on each component of `path` below `dir` and returns false when one
of them is a symbolic link or is missing. `readName` calls it before
opening. On false, the name becomes `unknown` and the R2.4 warning of spec
0013 is listed (R1.2, R1.3). `dir` itself is not checked, so a linked
sessions directory still works (R1.4). Files are still opened with
`O_NOFOLLOW`.

**Code spans (R2).** `tableName` keeps its escaping, which is spec 0013
R3.7 and this spec's R2.4. A new function, `codeSpan(text)`, wraps the
escaped name:

- the delimiter is `n` backticks, where `n` is one more than the longest
  run of backticks in the text, or 1 when there is none (R2.1, R2.2);
- the text gets one space inside each delimiter when it begins or ends with
  a backtick (R2.3).

`renderTable` writes `codeSpan(tableName(row.name))` for each row and the
plain word `Total` for the totals row (R2.5).

**Branch-only output (R3).** `collectUsage` keeps a file's skipped count in
a local variable. When the file ends, it adds that count to `skipped`, and
the file's session to `sessions`, only when the file counted at least one
message (R3.1, R3.2). Warnings are already produced only while a counted
message is attributed; R3.3 pins that down with a test.

`renderTable` returns only the table. A new function, `renderNotes(result)`,
returns the Skipped lines and Warnings lists, or `""` when both are empty.
The `usage` command writes the table to stdout and the notes, when there
are any, to stderr, and exits 0 (R3.4, R3.5). `--json` is unchanged apart
from the filtered `sessions` and `skipped_lines`.

**Documents (R4).** Step 12 of `skills/orchestrate/SKILL.md` says to paste
stdout as it is. The spec 0013 files cite this spec for SEC-0013-F1 to F3,
add R1.9 and R3.7 to T2's list, and correct the privacy note.

## 2. Interfaces and data

| Item | Change | Owner |
|---|---|---|
| `lib/token-usage.mjs` | `readName` checks every path component below the sessions directory (it needs that directory: pass it in or keep it on the file entry); new `codeSpan`, `renderNotes`; `renderTable` returns the table only; `collectUsage` filters `sessions` and `skipped` | `engine` |
| `bin/aria.mjs` `usage` | notes to stderr; no other change | `engine` |
| `usage.json` | same fields; `sessions` and `skipped_lines` only for files with a counted message | `engine` |
| `skills/orchestrate/SKILL.md` step 12 | one sentence | `content` |
| `docs/specs/0013-token-usage/*.md` | citations, T2's list, §5 wording | `content` |
| `CHANGELOG.md` | `### Security` entry under Unreleased | `content` |

## 3. Migrations and rollout

No stored data changes shape. An old `usage.json` keeps the sessions of
other branches it already lists; it lives only under the git-ignored
`.aria/` and is replaced the next time `aria usage` runs for that run.

## 4. Risks and alternatives considered

- **Open files relative to a directory descriptor (`O_DIRECTORY|O_NOFOLLOW`).**
  Rejected: Node has no `openat`, so a descriptor of the directory cannot be
  used to open a file in it. `lstat` per component is what Node offers.
- **Accepted residual: a race between `lstat` and `open`.** A component can
  be swapped for a link after the check. This needs write access to the
  owner's `~/.claude/projects/<slug>` while the command runs, which already
  allows editing the logs directly. Only a `workflowName` string could leave
  the machine, with control characters escaped and, after R2, inside a code
  span.
- **Escape each Markdown character instead of a code span.** Rejected:
  GitHub's autolinks, mentions, issue references and HTML have more triggers
  than a short escape list covers. A code span turns off all of them at
  once.
- **Only filter by branch, and keep the lists on stdout (#87, option 1
  alone).** Rejected: the lists would still name this branch's session ids
  in a public pull request, and the Lead would still need to cut them out.
  Filtering and stderr together leave stdout as the table and nothing else.
- **Only move the lists to stderr (#87, option 2 alone).** Rejected:
  `usage.json` and `--json` would still list other branches' sessions.
- **Risk: a file with a non-JSON line and no counted message is no longer
  reported.** Accepted: that file adds nothing to the run's numbers, and its
  branch cannot be known from the broken line.

## 5. Verification

| R | How | Green means |
|---|---|---|
| R1.1–R1.4 | `test/token-usage.test.mjs`: a copy of the fixtures in an `mkdtemp` directory where a `<session>`, `subagents`, a walked directory, or `<session>/workflows` is replaced by a link to a directory outside it, the outside one holding a name marker; and a link to the whole fixture directory passed as `--sessions-dir` | no row, warning, stdout, stderr or `usage.json` holds the outside marker; R1.3 shows `unknown` and the warning; R1.4 rows and totals equal the unlinked run's |
| R2.1–R2.5 | same file: `renderTable` with names `@login`, `[text](https://example.invalid)`, `<img src=x>`, `#123`, a name with a backtick run, a name beginning and one ending with a backtick, a name with `\|` | each name sits in a code span of the required length; a row split on unescaped `\|` gives seven cells; the last row starts with `\| Total \|` |
| R3.1–R3.3 | same file: a fixture session on another branch with a non-JSON line and an agent with no `.meta.json` | its session id appears in no output and not in `usage.json` |
| R3.4, R3.5 | same file: the CLI on fixtures with a skipped line and a warning | stdout is exactly the table; stderr holds both lists; exit 0 |
| R4.1–R4.3 | `node bin/aria.mjs validate contracts` and reading the diff | step 12 and the spec 0013 files say what R4 asks |
