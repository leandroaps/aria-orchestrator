# Design: plan deadlock check, carried-over tasks and the approval-channel match

**Spec ID:** 0009
**Status:** Draft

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

In `lib/run-controller.mjs` `createCommand`:

1. Read the source run's manifest: same spec, state `cancelled` or `failed`
   (R2.3).
2. For each task the source run accepted, read its accepted record (the
   delta and the content digests the controller stored at `accept`).
3. Carry it when (a) every changed path has, at `HEAD`, the accepted
   content (`git show HEAD:<path>` digest equals the stored digest; a
   deleted path is absent at `HEAD`), (b) the working tree is clean for
   those paths, and (c) the task's `task-meta` and cited requirements are
   the same in both plans (R2.1, R2.2, R2.4).
4. Write the carried task's state as accepted with `carried_from` and append
   `task_carried` (R2.6).
5. The plan contract gains a `carried` list (task, source run, accepted
   digest), so `planDigest` covers it and `run plan` prints it (R2.5).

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

## 5. Verification

| Requirement | Proof |
|---|---|
| R1.1 to R1.4 | `test/spec-graph.test.mjs`: the 0007 shape gives the finding and a non-zero exit; the 0008 final shape gives none; `run create` refuses on the 0007 shape |
| R2.1 to R2.6 | `test/run-cli.test.mjs`, in a temporary repository: a cancelled run with T1 accepted and committed carries T1; a changed or uncommitted file keeps it pending; another spec's run or a running run is refused; a changed `task-meta` keeps it pending; `run plan` lists the carried task and the digest changes with the carried set; `task_carried` is in the events |
| R3.1 to R3.4 | `test/tool-guard.test.mjs`: every command of §3 |
