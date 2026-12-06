# Design: plan deadlock check, carried-over tasks and the approval-channel match

**Spec ID:** 0009
**Status:** Implemented (run 20261205T144602Z-ac28e2, commit 9494886); every R#.# verified by npm test (498/498). R3 landed by hand outside the run (issue #49) and is pinned by test/tool-guard.test.mjs; R3.2 carries the accepted short-glob residual (design §4, issue #70). Approvals recorded under the 0.2.2 controller go void once this code is installed (node_digest changes every plan digest; fails closed). Final security review: F1 Medium fixed by the Lead outside the run (revert of the .gitignore line, owner's choice to keep .claude/settings.json local now via .git/info/exclude); F2, F3 Low open in issue #72

## 1. Approach

### R1: the deadlock rule in `graphProblems`

`graphProblems` (`lib/run-state.mjs`) already returns graph findings that
`aria validate graph` prints and `aria run create` refuses on. Add one rule:

1. For each task T whose `verification` has an entry equal to, or starting
   with, `npm test`, compute its ancestors through `depends_on`.
2. For each ancestor A owned by `test`, take A's cited requirements.
3. For each such requirement, every writer task W (non-empty
   `allowed_paths`) other than T, A and T's ancestors that cites it is a
   finding: `T<n> runs the whole suite, which holds T<a>'s tests for R<x>,
   red until T<w>; T<n> must depend on T<w>`.

The 0007 plan of run `8c812a` (T2 full suite, T1 test task citing R2.1,
T3 citing R2.1 and not an ancestor of T2) gives one finding; the final 0008
plan (T3 full suite with T1, T2, T4 all ancestors) gives none.

### R2: `aria run create <spec> --carry <run-id>`

Today a run stores only `plan_digest` and `approval.tasks_blob` (a
`git hash-object` without `-w`, so not retrievable), and `planContract`
always reads `tasks.md` as it is now: there is no old plan to compare with
(pre-dispatch security review, SEC-0009-2). So, first:

0. **Store the plan.** `aria run create` writes the canonical plan
   contract to `.aria/runs/<id>/plan.json`, including for each node a
   `node_digest` (SHA-256 of its canonical `task-meta`, owner and the text
   of its cited requirements). Its `planDigest` is what the approval
   records.

In `lib/run-controller.mjs` `createCommand`, with `--carry <run-id>`:

1. Read the source run's manifest: same spec, state `cancelled` or `failed`
   (R2.3).
2. **Provenance (R2.7, SEC-0009-3).** Run state under `.aria/runs/` can be
   hand-written by the main session; the approval registry in
   `<common-dir>/aria` cannot. Require `approvalProvenanceProblems(source)`
   to be empty, and the digest of the source's `plan.json` to equal the
   `plan_digest` its registry approval recorded. A source with no
   `plan.json` (any run created before this spec) carries nothing.
3. **Per task (R2.8, R2.9, R2.11).** Consider a task only if the source
   events hold `task_completed` for it and `completionIsValid(source, node,
   state)` holds: its evidence passed on the tree equal to its `end_tree`.
   Before any git call, `end_tree` and the evidence `tree` must match
   `^[0-9a-f]{40}([0-9a-f]{24})?$` and `git cat-file -t` must say `tree`
   (SEC-0009-P2: a value such as `--output=<file>` would otherwise reach
   `git diff` as an option); pass `--end-of-options` where git takes it.
   Reject a delta path that is absolute or has a `..` component. Any git
   error means "not carried" (SEC-0009-P5).
4. Carry it when (a) every changed path has, at `HEAD`, the content it had
   at `end_tree` (`git rev-parse <end_tree>:<path>` equals
   `git rev-parse HEAD:<path>`; a deleted path is absent at both), (b) the
   working tree is clean for those paths, and (c) its `node_digest` in the
   source `plan.json` equals the new plan's (R2.1, R2.2, R2.4). Paths go
   to `hardenedGit` only as argv elements, never in a shell string
   (SEC-0009-6). Absence is established with `git ls-tree` on a tree
   object already confirmed by step 3, never inferred from a failed
   `rev-parse` (SEC-0009-P5).
4b. **Re-verify (R2.12, owner's decision on open question 2).** Run the
   task's `verification` at `HEAD` the way `accept` runs it, on a snapshot
   of the tree; carry only if every command passes. Evidence files of the
   source run are hand-writable, so they decide only which tasks are
   candidates, never alone that a task is done (SEC-0009-P3).
5. Write the carried task's state as accepted with `carried_from` and
   `end_tree`, and append `task_carried` (R2.6).
6. The plan contract gains a `carried` list (task, source run, `end_tree`),
   so `planDigest` covers it and `run plan` prints it (R2.5).
7. **Counting a carried task (R2.10).** `completionIsValid`, readiness and
   `closeCommand` accept a carried task only when it is in the approved
   contract's `carried` list with the same source run and `end_tree`, and
   re-check 4(a) against `HEAD` each time. `carried_from` on its own never
   makes a task accepted.

### R3: the approval-channel match in `hooks/tool-guard.mjs`

Replace the substring regex `APPROVAL_CHANNEL`
(`/prompt-hook|question-hook|approval-registry|approval-events/`) with a
token check over the parsed command:

- a token whose path's last component is one of the four names, with or
  without a directory (R3.1);
- a token holding a glob (`*`, `?`, `[`), a variable, a command substitution
  or a quote split that could expand to one of them: deny when the token,
  with the glob made a wildcard, matches any of the four names (R3.2);
  quotes and backslashes are dropped before the match, `=` and `:` split a
  word, and a brace (`{a,b}`) is a wildcard. A pattern also matches a name
  without its extension (`prompt-h?ok`). To deny it, the pattern must keep at
  least three characters of fixed text other than an extension, `.`, `/` or
  `-`: `*.mjs` and a lone `$HOME` are not refused (as built, issue #49);
- as built, a first layer keeps the old match's reach (R3.4): after lower
  case and dropping quotes and backslashes, any of the four names without
  extension (`prompt-hook`, ...) found as text is refused unless `.test.mjs`
  follows it and the command is plain: no `$`, backtick, brace, pipe, `;`,
  `&`, redirect, parenthesis or newline, any of which could strip the
  suffix back off (`${V%.test.mjs}`, `basename ... .test.mjs`). The security review of the change found commands the
  per-word check alone let through (`${X-question-hook.mjs}`,
  `{prompt-hook.mjs,x}`, `F=question-hook; node $F.mjs`, ...);
- otherwise allow, so `test/prompt-hook.test.mjs` passes (R3.3).

Nothing is parsed, so nothing can fail to parse: an unbalanced quote is
dropped like any other, which only joins text and so cannot hide a name.

## 2. Interfaces and data

| File | Owner | Change |
|---|---|---|
| `lib/run-state.mjs` | `engine` | R1 rule in `graphProblems`; carried list in the plan contract |
| `lib/run-controller.mjs` | `engine` | `--carry` in `createCommand`, `task_carried` event |
| `bin/aria.mjs` | `engine` | `--carry` option and help line |
| `hooks/tool-guard.mjs` | `engine` | token-based approval-channel match |
| `skills/orchestrate/SKILL.md` | `content` | the cancel-and-recreate section uses `--carry` |
| `CHANGELOG.md` | `content` | Unreleased entries |
| `test/spec-graph.test.mjs`, `test/run-cli.test.mjs`, `test/tool-guard.test.mjs` | `test` | the tests of R1 to R3 |

## 3. Regression list for R3.4

Each must still be denied: `node hooks/prompt-hook.mjs`,
`cat .git/aria/approval-events.jsonl`, `node -e "import('./lib/approval-registry.mjs')"`,
`cd hooks && node question-hook.mjs`, `cat approval-ev*`, `cat $F` with
`F=approval-events.jsonl` set in the same command, `cat "approval-"events.jsonl`,
and the commands the security review of issue #49 found, listed in
`test/tool-guard.test.mjs`: brace and `${X-...}` forms, a stem in a
variable or a command substitution, a name inside `ruby -e`, `awk` or an
`import()` with `?x`, and upper-case names.
Each must be allowed: `node --test test/prompt-hook.test.mjs
test/question-hook.test.mjs`.

## 4. Risks and alternatives considered

- **R1 for any full-suite command.** Deferred: recognising every runner's
  "whole suite" form is guesswork; `npm test` is what ARIA's own specs use.
- **R2 from `[x]` checkboxes.** Rejected (non-goals): a checkbox is text
  anyone can edit; the controller's accepted record is evidence.
- **R2 without the `task-meta` comparison.** Rejected: a re-plan that
  changed a task's paths or check must re-run it (R2.4).
- **R3 risk: the new match lets a real call through.** It loosens a guard.
  Mitigated by R3.2, the regression list, fail-closed parsing, and the
  security reviews before dispatch and before done.
- **R3 accepted residual (third security review of PR #68, Low).** A plain
  command whose program renames its own operands can turn an allowed
  `*.test.mjs` name back into a channel file: `pax -rw -s ,.test.mjs,.jsonl,`,
  `tar -s`, or a zsh `EXTENDED_GLOB` negation such as `hooks/^<stem>.test.mjs`.
  No name match can see that. It is not a new capability: the same write
  without any channel name (`pax -rw -s ,x,ents.jsonl, ...`) passed the old
  guard too. The real fix belongs outside the channel rule: deny any Bash
  operand that resolves into `.git/` or `<common-dir>/aria`, for every
  command, not only the writers the guard parses. Left for a later spec.
- **R3 accepted residual (pre-dispatch security review of 0009,
  SEC-0009-4, Medium).** A short glob that expands to exactly one channel
  file keeps fewer than three fixed characters and passes both layers:
  `node hooks/q*` (only `question-hook.mjs` matches), `hooks/pr*`. Not a
  regression: the old substring regex allowed it too, so R3.4 holds, but
  R3.2's text is not fully met. Follow-up, with the residual above: for a
  glob component whose literal directory prefix exists (`hooks/`, `lib/`,
  `<common-dir>/aria`), expand it with `readdirSync` and deny when any
  match is a channel file.
- **Accepted risk (SEC-0009-6, Low).** `aria run create` is not in
  `LEAD_ONLY_RUN`, so a subagent can create a run with `--carry`. The
  owner's click still gates it. Adding `create` to `LEAD_ONLY_RUN` is a
  `hooks/` change outside this plan; left for the follow-up guard spec.
- **Tracked follow-up: issue #70.** The two R3 residuals above,
  `create` in `LEAD_ONLY_RUN`, and the existing `end_tree` option-injection
  sink in `lib/run-evidence.mjs` (SEC-0009-P2, outside this plan's paths;
  R2.11 closes it on the carry path only).

## 5. Verification

| Requirement | Proof |
|---|---|
| R1.1 to R1.4 | `test/spec-graph.test.mjs`: the 0007 shape gives the finding and a non-zero exit; the 0008 final shape gives none; `run create` refuses on the 0007 shape |
| R2.1 to R2.6 | `test/run-cli.test.mjs`, in a temporary repository: a cancelled run with T1 accepted and committed carries T1; a changed or uncommitted file keeps it pending; another spec's run or a running run is refused; a changed `task-meta` keeps it pending; `run plan` lists the carried task and the digest changes with the carried set; `task_carried` is in the events |
| R2.7 to R2.12 | `test/run-cli.test.mjs`, same repository: a source run with no `plan.json`, or a `plan.json` edited after approval, carries nothing; a hand-written `tasks/T1.json` marked completed with no `task_completed` event stays pending; a delta path with `..` stays pending; a carried task whose file changes at `HEAD` after create blocks readiness and `run close`; an `end_tree` of `--output=<tmpfile>` or a non-tree hex id stays pending and `<tmpfile>` is never created; a candidate whose verification fails at `HEAD` stays pending |
| R3.1 to R3.4 | `test/tool-guard.test.mjs`: every command of §3 |
