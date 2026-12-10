# Design: keep the approved plan, explain the carry, reserve the plan commands

**Spec ID:** 0014
**Status:** Implemented (run 20261209T004016Z-ba2467, commit dd0f6d1; every R#.# verified by npm test, 608/608). R4.9 and R4.10 added after the final security review and fixed by the Lead outside the run (826137d, e34aa4d), with SEC-0014-F2 to F4 and R1, R3, R4; accepted residuals in design.md §4: obfuscated invocations and unlisted wrappers (SEC-0014-R2), the controller exemption covering every controller step (SEC-0014-P2)

Precedents: spec 0009 (`--carry`, `carriedTasks`, the R2 checks), spec 0011
(the `carriedEntryProblem` re-check, no run-state text in refusals), and the
tool guard's `LEAD_ONLY_RUN` (`hooks/tool-guard.mjs`). This spec extends
them without changing what they decided.

## 1. Approach

### R1: `approved-plan.json`

- `recordApproval` (`lib/run-state.mjs`) already computes `currentDigest`
  from `runContract(root, manifest)`. Right after `saveManifest`, it writes
  that same contract with `writeJsonAtomic` to
  `<run>/approved-plan.json` (R1.1, R1.6). The digest is computed once and
  the file holds exactly what was hashed.
- `presentPlan` keeps writing `plan.json` as today and never touches
  `approved-plan.json` (R1.2).
- `approvedSourcePlan` (`lib/run-controller.mjs`):
  - If `approved-plan.json` exists, it reads that file and applies the
    current checks (spec, `nodes`, digest equal to `approval.digest`, human
    event prefix). If the digest does not match, it returns `null` with no
    fallback (R1.5, R1.3).
  - If the file does not exist, it reads `plan.json` as today (R1.4).
- Both callers, `carriedTasks` and `carriedEntryProblem`, use it unchanged.
  The re-check of spec 0011 therefore also reads the approved plan.

### R2: `not_carried`

`carriedTasks(root, source, contract)` returns
`{ carried, notCarried }` instead of an array. Each `continue` becomes a
push to `notCarried` with the constant of the check that failed (R2.4). The
`catch` pushes `could not be decided` (R2.5). When there is no approved plan,
or the git trees cannot be read, every node gets the matching reason (R2.3).
`createCommand` returns `not_carried` only when `carry` was given (R2.6). A
source with the wrong spec or state still throws before `carriedTasks`
runs, as today, and a plan with graph problems is still refused by
`createRun`, so no output is returned at all.

### R3: tie the entry to the source's completion

In `carriedEntryProblem`, after the source plan check:

1. Read the source's `events.jsonl` (`readJsonl`). If no event has
   `type` `task_completed` or `task_carried` with `task === entry.task`,
   return `source run did not complete this task` (R3.1).
2. `readTaskState(root, entry.source_run, entry.task)`. If it is missing, or
   its `end_tree !== entry.end_tree`, return
   `source run records another end_tree` (R3.2).

Both texts are constants (R3.3). `refuseUnbackedCarried` and
`carriedIsValid` pick them up with no further change. A legitimate carry
passes, because `carriedTasks` only builds entries from a source state that
is `completed`, has a `task_completed`/`task_carried` event and the same
`end_tree` (R3.4).

### R4: tool guard

In `hooks/tool-guard.mjs`, `subagentRunStateProblem` gains the payload, or
the actor's raw `agent_type`, as an argument:

- `LEAD_ONLY_RUN` stays as it is (R4.6).
- A new function, `ariaSubcommand(command)`, reads the command the way the
  guard's other readers do: heredoc bodies dropped (`withoutHeredocBodies`),
  backslash-newline joined, split into segments on `||`, `&&`, `;`, `|` and
  newline, each segment tokenised with `shellTokens` (which drops the
  quotes, SEC-0014-P1). In a segment, the program is the first token, or the
  first non-option token after `node`. If its base name is `aria` or
  `aria.mjs`, the function returns the non-option tokens that follow it
  (`["run", "plan", …]`, `["usage", …]`). A `run plan` that is only an
  argument of another program (`grep 'run plan'`) is not a subcommand
  (R4.7, R4.8).
- `run create` and `run plan` are denied unless
  `payload.agent_type === "aria-orchestrator:controller"` (R4.1, R4.2). The
  comparison uses the raw type, not `actorOf`, so a bare `controller` type
  from another source does not pass.
- `usage` is denied for every subagent (R4.3).
- `run status` matches none of the patterns (R4.5).
- The lead path (`payload.agent_id` absent) never reaches this function
  (R4.4).

The deny messages name the main session (and the controller for R4.1), as
`LEAD_ONLY_RUN`'s does.

## 2. Interfaces and data

`<run>/approved-plan.json`: the same shape as `plan.json` (the plan contract
`runContract` returns). It is written only by `recordApproval`.

`run create --carry` output gains:

```json
"not_carried": [
  { "task": "T2", "reason": "verification fails at HEAD" }
]
```

The reasons, in check order:

| Reason | Check in `carriedTasks` |
|---|---|
| `source run has no approved plan` | `approvedSourcePlan` returned null |
| `git tree unreadable` | `snapshotTree`/`rev-parse HEAD^{tree}` failed or not a tree id |
| `task changed since the source plan` | absent from the source plan, or another `node_digest`; or, once the task is known to be completed in the source, another `body` |
| `task has no verification` | `node.verification` empty |
| `not completed in the source run` | state not `completed` or invalid `end_tree` (checked before the body); no `task_completed`, or for a carried source task not on the source's carried list (checked after `empty delta`, SEC-0014-R4) |
| `empty delta` | no changed files |
| `evidence does not prove the source tree` | missing or failed evidence, or another task or tree |
| `delta does not hold at the current tree` | `deltaHolds` false |
| `verification fails at HEAD` | a verification command is red at HEAD |
| `could not be decided` | an exception |

`task` is the new plan's node id, which comes from the spec, not from run
state.

## 3. Migrations and rollout

- Nothing destructive. Runs approved before this spec have no
  `approved-plan.json` and keep the current behaviour (R1.4). The plan
  contract and `planDigest` do not change, so existing approvals stay valid.
- The new guard rules apply once the plugin with this code is installed and
  the session restarted (the `aria-plugin-pin` routine). Until then, the
  installed 0.2.5 guard applies.
- The run of this very spec uses the installed 0.2.5 controller, so its own
  approval will not produce `approved-plan.json`. That is expected.

## 4. Risks and alternatives considered

- **Alternative: `run plan` refuses once a run is approved.** Rejected as the
  main fix. A replan after an approval is legitimate (`approved →
  awaiting_approval`), and the presented plan must change for the owner to
  approve the new one. Keeping the approved plan in its own file fixes the
  cause without blocking the replan.
- **Alternative: key the approved plans by digest
  (`approved-plans/<digest>.json`).** Rejected. Only the approval the
  manifest records counts, so one file that is replaced with it is enough.
- **Residual: obfuscated invocations** (variables, `eval`, aliases, a
  wrapper the guard does not list: `find -exec`, `npm exec`, `env -S`,
  `script`, and a differently cased `Aria` on a case-insensitive disk;
  SEC-0014-R2). Quoting, options before the subcommand
  and line continuations are covered by R4.7 (SEC-0014-P1); value-taking
  options, prefixes, wrappers, subshells, groups, command substitution and
  `&` by R4.9 (SEC-0014-F1), then redirections, a quoted subcommand,
  options after a prefix, quoted assignments and `sh -c` (SEC-0014-R1), all
  fixed by the Lead after the run. The reader cuts the line only outside
  quotes, so quoted text that names `aria run plan` is data (SEC-0014-R3).
  It still errs on the side of denying: a wrapper's argument named `aria`
  is read as the program (`xargs grep aria usage` is denied). The guard's
  list of value-taking options is pinned to the CLI's `OPTIONS` by a test. The guard is textual, so a subagent can still get around it. The
  effect is limited: for `run plan`, the approved plan is now safe (R1) and
  an approval still needs the owner's click; for `usage`, the output is a
  token table and `usage.json`, which no gate reads.
- **Risk: another caller of `run create`/`run plan` from a subagent.** The
  only one today is `aria-plan`'s controller step, which passes
  `agentType: "aria-orchestrator:controller"` (`workflows/aria-plan.js`). The
  R4.2 test pins the exemption for that exact type.
- **Shipped check order** (SEC-0014-F3): the `body` comparison runs after
  the completion check, so a task both changed and never completed reports
  `not completed in the source run`. `carriedEntryProblem` compares
  `node_digest` only: a carried entry was built by `carriedTasks`, which
  already compared the body.
- **Write order** (SEC-0014-F4): `recordApproval` writes
  `approved-plan.json` before the manifest says `approved` (fixed by the
  Lead after the run), so a failed write leaves the run unapproved.
- **Accepted: the controller exemption covers every controller step**
  (SEC-0014-P2). The hook payload names the agent type, not the workflow
  step, and `aria-execute` and `aria-review` also run their control steps
  as `aria-orchestrator:controller`. If one of them ran `run plan` after the
  plan changed, the run would drop back to `awaiting_approval`: a stall, not
  an approval, because the owner's click is still required.
- **R3 raises the bar; it does not authenticate** (SEC-0014-P6). The source
  run's `events.jsonl` and task state are as hand-writable as the carried
  list. R3 makes a forged entry need three consistent edits in two runs
  instead of one; signing run state stays a non-goal.
- **Risk: R3 breaks a legitimate carry.** R3.4 is tested on a run built by
  `run create --carry` itself.

## 5. Tests

- `test/run-state.test.mjs`: R1.1, R1.2 (record approval, present again with
  another plan, compare bytes), R1.6.
- `test/run-cli.test.mjs`: R1.3–R1.5 (carry with `plan.json` rewritten after
  the approval, the issue #88 scenario), R2.1–R2.6 (one source per reason
  that can be built in a temp repo; at least: no approved plan, task changed,
  not completed, verification red at HEAD), R3.1–R3.4 (a hand-added entry
  whose source never completed the task; another `end_tree`; a legitimate
  carry passes; the refusal text has no entry value). R1.5/R2.3 also with an
  `approved-plan.json` that matches `approval.digest` under an approval whose
  provenance is invalid: no approved plan (SEC-0014-P7).
- `test/tool-guard.test.mjs`: R4.1–R4.6 with payloads for the lead, a
  `general-purpose` agent, `aria-orchestrator:security`, a bare `controller`
  and `aria-orchestrator:controller`, using both `aria …` and
  `node bin/aria.mjs …` forms, plus the R4.7 forms (`aria run 'plan' R`,
  `aria "run" plan R`, `aria \` + newline + `run plan R`, `aria 'usage' R`,
  `aria --json usage R`) and the R4.8 form
  (`aria run status R | grep 'run plan'`).

Every repository and run is built in an `mkdtemp` directory, as in spec 0011.
