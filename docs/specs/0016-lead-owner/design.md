# Design: `lead` as a task owner

**Spec ID:** 0016
**Status:** Draft

## 1. Approach

**One rule, two callers (R1, R2).** Add to `lib/execution-graph.mjs`:

```js
export const LEAD = "lead";
export function leadTaskProblems(task, config) // → string[]
```

`task` is a graph node plus a flag that says whether its task-meta
declared `allowed_paths` and `verification` (the node alone cannot tell
an omitted key from a declared one, because `verification` falls back
to `FALLBACK_VERIFICATION`). The function returns one message per
breach of R2.1 to R2.5, each one naming the task id.

`buildExecutionGraph`, for owner `lead`:

- sets `allowed_paths` to the task-meta list, or `[]` when the key is
  missing; agent exclusions never apply (R1.3);
- sets `verification` to the task-meta list, or `[]` when the key is
  missing, never `FALLBACK_VERIFICATION` (R1.3, R2.2);
- sets `unknownOwner: false`;
- sets `ownerProblems: leadTaskProblems(...)`. Every other owner gets
  `ownerProblems: []`.

`graphFindings` (`lib/validate.mjs`) reports `task.ownerProblems`, and
for a `lead` task it skips the territory loop, which has no territory
to check against. `planContract` (`lib/run-state.mjs`) copies
`ownerProblems` to the node as `owner_problems` **only when the list is
not empty**, and `graphProblems` reports them, so `createRun` refuses
the run (R2.6). An agents-only plan gains no key and keeps its digest
(R1.4). A plan with owner problems never creates a run, so the key
never reaches a stored contract.

**Agent overlap (R2.3).** For each positive path `p` of the `lead`
task, and each agent `a` with positive pattern `q` such that
`globsOverlap(p, q)`: the path is allowed only if `p` lies inside one
of `a`'s exclusions, that is, some exclusion `x` of `a` has
`globBase(p)` starting with `globBase(x)`. Otherwise the message is
`T3: lead path ".github/**" overlaps the territory of "engine" (lib/**)`.
The `lead` task's own exclusions (`!…`) are ignored here. They only
narrow the task.

**Sensitive set (R2.4).** A constant `LEAD_SENSITIVE` in
`lib/execution-graph.mjs`: directories `.aria/**`, `.git/**` and
`node_modules/**` and the files `.claude/settings.local.json` and
`aria.config.json` (`CONFIG_FILE`), compared with `globsOverlap`. Then
a segment check on the path's literal part (the part before any `*`):
any segment matching `/^\.env/`, `/^\.dev\.vars/` or `/\.pem$/`. A bare
`**` overlaps everything and is refused. This is a narrower copy of the
tool guard's `SENSITIVE_WRITE`. The guard keeps its own list, because
`hooks/` imports `lib/` and not the other way round.

**Unsafe paths (R2.5).** `..` as a segment, or a path starting with
`/`.

**Reserved name (R3).** `checkAgent` in `lib/config.mjs` adds the
problem `agents.lead: the name "lead" is reserved for the main session`.
The schema adds `"propertyNames": { "not": { "const": "lead" } }` to
`agents`.

**Unchanged paths (R4).** `actorTerritory` already gives the main
session the `allowed_paths` of a running `lead` node, and subagents
only those of their own nodes. `acceptCommand` already compares the
handoff's agent with `task.owner` and the delta with `allowed_paths`.
T1 pins this behaviour with tests, and T2 does not touch
`hooks/tool-guard.mjs` or `acceptCommand`.

## 2. Interfaces and data

- Graph node: new field `ownerProblems: string[]` (in memory only).
- Contract node: `owner_problems` only when not empty. It is never
  stored, because `createRun` refuses first.
- `aria validate graph` messages: one per breach, prefixed with the
  task id, as the existing findings are.

## 3. Migrations and rollout

No stored data changes. Existing runs keep their digests (R1.4). A
project with an agent named `lead` gets a config error after the
upgrade. No known config has one, and the error names the fix.

## 4. Risks and alternatives considered

- **Implicit territory (every path outside the agents' territories).**
  Rejected by the owner. It is unbounded, the guard cannot express it as
  globs, and it would include anything a project adds later.
- **Remove the `lead` wording.** Rejected. It keeps `.github/**` work
  outside the run, with no territory or evidence check at all.
- **Reusing the guard's `SENSITIVE_WRITE`.** It is a list of regexes
  over concrete paths, not globs, and lives in `hooks/`. A glob list in
  `lib/` fits the graph check, at the cost of two lists to keep aligned.
  T1 adds a test that every directory in `LEAD_SENSITIVE` is also denied
  by the guard.
- **Residual:** a `lead` path may still name a file that a project
  treats as sensitive but ARIA does not know about (for example
  `.npmrc`). `security` reviews each plan with `lead` paths that touch
  CI or credentials (the `ci-cd` impact rule covers `.github/**`).

## 5. Verification

- `test/validate.test.mjs`: R1.1, R1.3, R2.1 to R2.5 through
  `graphFindings` and `buildExecutionGraph` on fixture specs.
- `test/run-state.test.mjs`: R1.2, R1.4 (the digest of an agents-only
  fixture plan equals a recorded constant), R2.6.
- `test/config.test.mjs`, `test/config-schema.test.mjs`: R3.1, R3.2.
- `test/tool-guard.test.mjs`: R4.1, R4.2.
- `test/run-cli.test.mjs`: R4.3, R4.4 (start, handoff with
  `agent: "lead"`, accept).
- `test/contracts.test.mjs`: R5.1, R5.2, by text.
