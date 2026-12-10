# Requirements: token usage per run

**Spec ID:** 0013
**Status:** Implemented (R1.9 covers linked files, not a linked `<session>/workflows` directory: SEC-0013-F1, F2 and F3 are handled by spec 0015)

## 1. Summary

The owner wants to find which parts of ARIA cost the most tokens, to make
them cheaper and to set `tokenLimit` budgets from real numbers
(interview, 2026-12-07). Spec 0012 ran about a dozen agents across three
workflows, and the only numbers anywhere were the workflows' own output
tokens: the main session and the input and cache tokens, most of the cost,
were recorded by Claude Code's session logs and read by nothing. This spec
adds `aria usage <run-id>`: it reads those logs for the run's branch, counts
every token type per skill, agent and workflow, keeps the result in the run
record and prints a table the Lead adds to the pull request.

## 2. Goals

- At close-out, one command prints the token usage of a spec's pull request,
  split by skill (main session), agent and workflow, and keeps it in
  `.aria/runs/<run-id>/usage.json`.
- The totals equal the sum of the usage Claude Code recorded for that
  branch, with no message counted twice.
- A log format the command does not understand stops it with an error; it
  never prints numbers it could not read.

## 3. Non-goals

- Budgets, warnings or stopping a run on usage. `tokenLimit` of
  `aria-execute` is unchanged.
- Cost in money, prices per model, or any network call.
- Dashboards, charts or a report comparing specs. The saved `usage.json`
  files are the input for that later.
- Token cost of `aria` CLI commands: they call no model.
- Changing what the workflows return (`tokens`, `turn_tokens`).
- Sessions started from a different directory (another worktree): Claude
  Code stores them under another project directory. `--sessions-dir` can
  point at one; finding them automatically is out of scope.

## 4. User stories and acceptance criteria

Here "the sessions directory" is `<claude-config>/projects/<slug>`, where
`<claude-config>` is `$CLAUDE_CONFIG_DIR` or `~/.claude`, and `<slug>` is
the repository root's absolute path with every character other than
`A–Z`, `a–z` and `0–9` replaced by `-`; `--sessions-dir <dir>` replaces it.
"A counted message" is an assistant message that R1.2 selects.

### R1. As the owner, I want every token of a run's branch counted once, so that the totals are the real cost

- **R1.1** WHEN `aria usage <run-id>` runs, it SHALL read every `*.jsonl` file directly in the sessions directory (main sessions) and every `agent-*.jsonl` file under `<sessions-dir>/<session>/subagents/`, at any depth (subagents and workflow agents).
- **R1.2** It SHALL count only lines whose `type` is `assistant` and whose `gitBranch` equals the `branch` in the run's `manifest.json`.
- **R1.3** It SHALL count each `message.id` once across all files, whatever the number of lines or files that carry it.
- **R1.4** For each counted message it SHALL add `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` and `output_tokens` from `message.usage` to the message's attribution (R2).
- **R1.5** IF a counted message has no `message.id` or no `message.usage`, or one of the four fields of R1.4 is not a non-negative integer, THEN the command SHALL exit 1, name the file and line number, and print no table and write no `usage.json`.
- **R1.6** IF a line is not valid JSON, THEN the command SHALL skip it and report the number of skipped lines per file.
- **R1.7** IF the sessions directory does not exist, or no line matches R1.2, THEN the command SHALL exit 1 with a message naming the directory and the branch, and write no `usage.json`.
- **R1.8** IF `<run-id>` names no run, THEN the command SHALL exit 1 and write nothing.
- **R1.9** The command SHALL NOT follow a symbolic link while listing or reading log, `.meta.json` or workflow files.

### R2. As the owner, I want each token attributed to the skill, agent or workflow that spent it, so that I can see which part costs the most

- **R2.1** A counted message from a main-session file SHALL be attributed to `skill <attributionSkill>` when the line has a non-empty `attributionSkill`, else to `conversation`.
- **R2.2** A counted message from `<session>/subagents/agent-<id>.jsonl` SHALL be attributed to `agent <agentType>`, with `agentType` read from `agent-<id>.meta.json` beside it.
- **R2.3** A counted message from `<session>/subagents/workflows/<wf-id>/agent-<id>.jsonl` SHALL be attributed to `workflow <workflowName> / <agentType>`, with `workflowName` read from `<session>/workflows/<wf-id>.json` and `agentType` from the agent's `.meta.json`.
- **R2.4** IF the `.meta.json` or the workflow file is missing, is not valid JSON, or has no non-empty name, THEN the missing name SHALL be `unknown` and the output SHALL list a warning naming the file.
- **R2.5** Every counted message SHALL be attributed to exactly one row.

### R3. As the owner, I want the result printed for the pull request and kept with the run, so that later specs can be compared

- **R3.1** WHEN the command succeeds, it SHALL print a Markdown table with one row per attribution and the columns `input`, `cache write`, `cache read`, `output`, `total` and `messages`, sorted by `total` descending, followed by a `Total` row.
- **R3.2** The `Total` row SHALL equal the sum of the rows in every column.
- **R3.3** WHERE `--json` is given, the command SHALL print the same rows and totals as JSON instead of the table.
- **R3.4** WHEN the command succeeds, it SHALL write the rows, the totals, the branch, the run id, the session ids read and the skipped-line counts to `.aria/runs/<run-id>/usage.json`, replacing an earlier one.
- **R3.5** Nothing the command writes (stdout, stderr, every warning and error, and `usage.json`) SHALL contain text taken from a log line, a `.meta.json` or a workflow file other than token counts, attribution names, session ids, file names, line numbers, the branch and the run id; in particular no parser error message and no part of a malformed line.
- **R3.6** `aria --help` SHALL list `usage <run-id>` with `--sessions-dir` and `--json`.
- **R3.7** Before an attribution name is printed, its control characters SHALL be escaped, and in the Markdown table `|` and line breaks in it SHALL be escaped, so that a name cannot break the table or the terminal.

### R4. As the Lead, I want the close-out to add the table to the pull request

- **R4.1** The orchestrate skill's close-out SHALL tell the Lead to run `aria usage <run-id>` after `aria run close` and to add its table to the pull request description under a `Token usage` heading.

## 5. Constraints and assumptions

- Claude Code's session log format is not a documented API. What this spec
  relies on was read from the logs of this repository on 2026-12-07 (Claude
  Code writing `attributionSkill`, `gitBranch` and `message.usage` on
  assistant lines; one message spread over up to four lines with identical
  usage; subagent `.meta.json` with `agentType`; workflow files with
  `workflowName`). R1.5 and R2.4 make a change visible instead of silent.
- The command reads every line in memory but outputs and stores only the
  fields R3.5 allows. The logs hold the owner's conversations: the table on
  stdout is meant for the pull request, and the rest of the output stays
  local; `.aria/` is git-ignored.
- Tokens spent after `aria usage` runs (adding the table to the pull
  request, the merge) are not in the table it prints; a later run of the
  command includes them.
- `lib/**`, `bin/**` and `skills/**` match the impact rule
  `plugin-guard-code`: `security` reviews before dispatch and before done.

## 6. Open questions

None.
