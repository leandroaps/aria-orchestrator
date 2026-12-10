# Design: token usage per run

**Spec ID:** 0013
**Status:** Implemented (R1.9 covers linked files, not a linked `<session>/workflows` directory: SEC-0013-F1, F2 and F3 are handled by spec 0015)

## 1. Approach

A new module, `lib/token-usage.mjs`, with no dependencies, split so that
the logic is testable without the real `~/.claude`:

- `sessionsDir(root, env)`: the default directory of R1 (`$CLAUDE_CONFIG_DIR`
  or `~/.claude`, then `projects/<slug>`, the slug replacing every
  character outside `[A-Za-z0-9]` with `-`).
- `logFiles(sessionsDir)`: the main-session files (`*.jsonl` directly in
  the directory) and the agent files (`<session>/subagents/**/agent-*.jsonl`),
  each with its kind (`main`, `agent`, `workflow`) and, for agents, the path
  of its `.meta.json` and, for workflow agents, of
  `<session>/workflows/<wf-id>.json` (R1.1). Entries are listed with
  `lstat`; a symbolic link is skipped, never followed (R1.9).
- `collectUsage(files, { branch })`: reads each file line by line,
  `JSON.parse` per line (a failure adds to the file's skipped count, R1.6;
  the parser's message, which quotes the input, is discarded, R3.5),
  keeps only `type === "assistant"` with `gitBranch === branch` (R1.2), and
  a `Set` of `message.id` across all files (R1.3). For a kept line it reads
  only `message.id`, `message.usage`'s four fields (R1.4, R1.5),
  `attributionSkill` and nothing else; the parsed object is dropped right
  after, so no content leaves the function (R3.5). Attribution (R2.1–R2.4)
  is resolved once per file. Returns `{ rows, totals, sessions, skipped,
  warnings }`, or throws a `UsageFormatError` with file and line (R1.5).
  Every warning and error message is built only from a file name, a line
  number and a fixed text: never from `error.message` of a parse, nor
  from the line (R3.5).
- `renderTable(result)`: the Markdown table of R3.1 and R3.2; numbers with
  thousands separators, the `Total` row last. Names pass through
  `escapeControl` (`lib/terminal-text.mjs`, as `retro` does), then `|` and
  line breaks are escaped (R3.7).

`bin/aria.mjs` gains `usage <run-id>` (`--sessions-dir`, `--json`), next to
`retro <run-id>`: it reads the run's manifest with the run-state helpers
(an unknown or malformed run id fails as other run commands do, R1.8),
collects, then writes `usage.json` with `writeJsonAtomic` (R3.4) and prints
the table or the JSON (R3.1, R3.3). Exit 1 on R1.5 and R1.7. The help text
lists it under its own "Usage" heading (R3.6).

The orchestrate skill's step 12 gains one sentence after `aria run close`
(R4.1). README's command list gains the command; CHANGELOG an entry.

## 2. Interfaces and data

`usage.json` (and `--json`):

```json
{
  "run_id": "20261207T…",
  "branch": "docs-0013-token-usage",
  "generated_at": "2026-12-07T15:00:00.000Z",
  "rows": [
    { "name": "skill aria-orchestrator:orchestrate", "input": 12, "cache_write": 3400,
      "cache_read": 912000, "output": 8100, "total": 923512, "messages": 40 }
  ],
  "totals": { "input": 0, "cache_write": 0, "cache_read": 0, "output": 0, "total": 0, "messages": 0 },
  "sessions": ["f7f6e807-…"],
  "skipped_lines": { "f7f6e807-….jsonl": 1 },
  "warnings": ["agent-a12.meta.json missing: agent unknown"]
}
```

`total` = input + cache write + cache read + output.

| File | Change | Owner |
|---|---|---|
| `test/token-usage.test.mjs`, `test/fixtures/token-usage/**` | tests and fixture logs | `test` |
| `lib/token-usage.mjs` | new | `engine` |
| `bin/aria.mjs` | `usage` command and help | `engine` |
| `skills/orchestrate/SKILL.md`, `README.md`, `CHANGELOG.md` | R4.1, command list, entry | `content` |

## 3. Migrations and rollout

No stored data changes; `usage.json` is a new file in an existing,
git-ignored run directory. A run closed before this spec can still be
measured: the command only needs its manifest and the logs.

## 4. Risks and alternatives considered

- **Sum the workflows' own `tokens`.** Rejected in the interview: output
  only, and no main session.
- **Attribute the main session by scanning for `Skill` tool calls.**
  Rejected: Claude Code already writes `attributionSkill` on every assistant
  line, which is the same rule ("last skill loaded") without reading
  message content.
- **Filter sessions by time window (run created → closed).** Rejected by
  the owner: it misses the spec writing and the close-out.
- **Risk: the log format changes.** R1.5 stops on a missing usage; R2.4
  keeps numbers right and flags a missing name. A new field is ignored.
- **Risk: privacy.** The logs hold full conversations. The module reads
  only the named fields into its result, outputs nothing else (R3.5, tested
  with a fixture whose content holds a marker string), and calls no
  network.
- **Known risk, outside this spec (SEC-0013-P7):** the tool guard does
  not keep subagents from running `run plan` (which rewrites run state;
  seen in specs 0012 and 0013) or `usage` (which writes `usage.json`).
  Approval still needs the owner's click and no gate reads `usage.json`;
  making both lead-only is left to a later engine spec.
- **Known risks found in the final review (Low, handled by spec 0015):**
  SEC-0013-F1: a symbolic link on the `<session>/workflows` directory
  itself is followed, so a `workflowName` from outside the sessions
  directory can reach the table (needs write access to `~/.claude`).
  SEC-0013-F2: names are escaped for the table, not for GitHub Markdown
  (`@login`, links, images); the Lead reads the table before pasting it.
  SEC-0013-F3: the Skipped lines and Warnings lists name session files of
  any branch; the Lead leaves them out of the pull request.
- **Risk: large logs.** Files are read line by line; the `Set` of message
  ids is the only state that grows with the log.

## 5. Verification

| R | How | Green means |
|---|---|---|
| R1.1–R1.9, R2.1–R2.5, R3.1–R3.5, R3.7 | `test/token-usage.test.mjs`: the module on fixture logs under `test/fixtures/token-usage/`, and the CLI with `--sessions-dir` against a run created in an `mkdtemp` repository | the counts equal the hand-summed fixture values; each failure case exits 1 with its file and line; the marker string from message content appears in no output and not in `usage.json` |
| R3.6 | same file: `aria --help` | lists `usage <run-id>` |
| R4.1 | `node bin/aria.mjs validate contracts` + reading the diff | step 12 names `aria usage` after `aria run close` |
