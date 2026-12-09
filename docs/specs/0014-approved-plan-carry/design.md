# Design: keep the approved plan, explain the carry, reserve the plan commands

**Spec ID:** 0014
**Status:** Draft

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
- New `PLAN_RUN = /\b(aria|aria\.mjs)\b[^\n]*\brun\s+(create|plan)\b/`.
  It is denied unless `payload.agent_type === "aria-orchestrator:controller"`
  (R4.1, R4.2). The comparison uses the raw type, not `actorOf`, so a
  bare `controller` type from another source does not pass.
- New `USAGE = /\b(aria|aria\.mjs)\s+usage\b/`, denied for every subagent
  (R4.3). It requires `usage` as the word right after `aria`/`aria.mjs`, so
  `aria --help`, a `grep usage` or a path containing `usage` are not caught.
  Options placed before the subcommand (`aria --json usage`) are not caught
  either; §4 records this.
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
| `task changed since the source plan` | absent from the source plan, or another `node_digest` |
| `task has no verification` | `node.verification` empty |
| `not completed in the source run` | state not `completed`, invalid `end_tree`, or no `task_completed` (or, for a carried source task, not on the source's carried list) |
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
- **Residual: obfuscated invocations** (variables, `eval`, `aria --json
  usage`). The guard is textual, so a subagent can still get around it. The
  effect is limited: for `run plan`, the approved plan is now safe (R1) and
  an approval still needs the owner's click; for `usage`, the output is a
  token table and `usage.json`, which no gate reads.
- **Risk: another caller of `run create`/`run plan` from a subagent.** The
  only one today is `aria-plan`'s controller step, which passes
  `agentType: "aria-orchestrator:controller"` (`workflows/aria-plan.js`). The
  R4.2 test pins the exemption for that exact type.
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
  carry passes; the refusal text has no entry value).
- `test/tool-guard.test.mjs`: R4.1–R4.6 with payloads for the lead, a
  `general-purpose` agent, `aria-orchestrator:security`, a bare `controller`
  and `aria-orchestrator:controller`, using both `aria …` and
  `node bin/aria.mjs …` forms.

Every repository and run is built in an `mkdtemp` directory, as in spec 0011.
