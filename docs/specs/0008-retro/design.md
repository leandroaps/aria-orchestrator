# Design: retro

**Spec ID:** 0008
**Status:** Draft

## 1. Approach

Two parts with a hard line between them: a deterministic, read-only
command that collects the evidence (engine), and a skill the Lead runs
that reasons over it and proposes (content). The command decides nothing;
the skill writes nothing but, after the owner's choice, a draft spec.

### `aria retro <run-id> [--json]` (R1)

`lib/retro.mjs` exports `retroReport(root, runId)`. It reads, through the
existing readers in `lib/run-state.mjs` (never re-parsing the files by
hand):

- the manifest, for the run's state and spec;
- `defects.json`, for each defect key's task, owner, category,
  requirement and attempts (R1.1);
- each task state, for `attempt`, `state` and the last `findings`, joined
  to the defects by task (R1.1, R1.2, R1.3).

It returns:

```json
{
  "run_id": "…", "spec": "…", "state": "cancelled",
  "defects": [{ "key": "…", "task": "T2", "owner": "engine",
                "category": "verification_failed", "requirement": "*",
                "attempts": 1, "findings": ["…"] }],
  "retried": [{ "task": "T2", "attempts": 2 }],
  "unfinished": [{ "task": "T3", "state": "failed" }]
}
```

`bin/aria.mjs` wires the command: `--json` prints this object; without it,
a report rendered from the locale strings (R1.6). An unknown run id exits
non-zero before reading anything else (R1.4). The command opens files for
reading only; R1.5 is tested by hashing `.aria/` and the tree before and
after.

### The `retro` skill (R2)

`skills/retro/SKILL.md` gives the Lead a fixed sequence:

1. Check the run is terminal (R2.7), then run `aria retro <run-id> --json`.
2. Group defects that share a cause (same category and finding shape).
3. For each group, propose one item, classified per R2.1, with the order
   of preference `check` → `guard` → `prompt` → `none` (R2.2).
4. For `check` and `guard`, find the prose the check replaces: grep
   `AGENTS.md`, `CLAUDE.md`, `skills/` and `agents/` for the rule the
   check enforces, and cite file and line, or say none (R2.3).
5. Cite the defect behind each item (R2.4).
6. Ask the owner, one multi-select `AskUserQuestion`, which items to keep
   (R2.5).
7. Kept items become one draft spec through the `spec` skill (R2.6); each
   kept `check` or `guard` becomes a test task before its implementation,
   and its redundant prose a deletion in the same spec.

## 2. Interfaces and data

| File | Owner | Change |
|---|---|---|
| `lib/retro.mjs` | `engine` | new: `retroReport` |
| `bin/aria.mjs` | `engine` | `aria retro <run-id> [--json]`, help line |
| `lib/model-policy.mjs` | `engine` | `retro` entry |
| `locales/**` | `content` | report strings |
| `skills/retro/SKILL.md` | `content` | new skill |
| `README.md`, `CHANGELOG.md` | `content` | skill line, Unreleased entry |
| `test/retro-cli.test.mjs`, `test/retro-skill.test.mjs`, `test/fixtures/retro/**` | `test` | tests and fixture runs |

## 3. Migrations and rollout

None. Read-only over existing run files.

## 4. Risks and alternatives considered

- **Letting the retro apply its proposals.** Rejected: a retro proposes
  changes to guard code and prompts, the files the approval gate exists
  for. The draft spec puts them through the same gate.
- **An `aria-retro` workflow.** Rejected for v0.2: the reasoning step
  needs the owner's choice in the main session anyway.
- **Reading handoff files.** Rejected as a source of truth: they are
  worker-written and a run may not keep them. The controller's own files
  are the record.
- **Risk: proposals that only add prose.** Mitigated by R2.2 and R2.3: a
  `prompt` proposal must justify why no check fits, and a check must name
  the prose it retires.

## 5. Verification

| Requirement | Proof |
|---|---|
| R1.1 to R1.4, R1.6 | `test/retro-cli.test.mjs` over fixture runs in `test/fixtures/retro/`: one with a retried and a blocked task, one clean, an unknown id |
| R1.5 | `test/retro-cli.test.mjs`: hash of the fixture tree before and after equal |
| R2.1 to R2.7 | `test/retro-skill.test.mjs`: `skills/retro/SKILL.md` states each rule (the four classes, the preference, the redundant-text citation, the defect citation, the owner's choice before writing, the draft spec only, the terminal-run check); `aria validate contracts` green |
