# Design: retro

**Spec ID:** 0008
**Status:** Implemented (run 20261204T143223Z-78b368, commit 272e517); every R#.# verified by npm test (450/450); manual retro on run 20261204T023716Z-8c812a done from the repo's skill (the installed plugin 0.1.0 has no retro skill yet): 3 proposals kept, drafted as spec 0009; final security review: Low only, tracked in issues #52 to #54

## 1. Approach

Two parts with a hard line between them: a deterministic, read-only
command that collects the evidence (engine), and a skill the Lead runs
that reasons over it and proposes (content). The command decides nothing;
the skill writes nothing but, after the owner's choice, a draft spec.

### `aria retro <run-id> [--json]` (R1)

`lib/retro.mjs` exports `retroReport(root, runId)`. It reads:

- the manifest with `readManifest` (`lib/run-state.mjs`), for the run's
  state and spec;
- `defects.json` with `readDefects`, for each defect key's task, owner,
  category, requirement and attempts (R1.1);
- every `tasks/*.json` in the run directory, listed and parsed directly,
  for `attempt`, `state` and the last `findings`, joined to the defects
  by task (R1.1, R1.2, R1.3). Not `readTaskState`, which creates
  `tasks/` (R1.5), and not `planContract`, which reads the spec as it is
  now, not as the run planned it (R1.7). A run with no `tasks/` or no
  `defects.json` reports empty lists.

Every path comes from `runPath`, which rejects an invalid run id (R1.9).
Every string the text report prints from the run's files goes through
one escape of C0, DEL and C1 control characters (R1.8). The precedent
`CONTROL_CHARACTER` in `lib/init.mjs` covers C0 and DEL only, so the C1
range is stated here. The `--json` output replaces C1 characters with
`\u` escapes after `JSON.stringify`, which leaves them raw (R1.10).
`lib/retro.mjs` imports only read functions: `readManifest`,
`readDefects`, `runPath`, and `readdirSync`, `readFileSync`,
`existsSync`; nothing from `lib/run-controller.mjs`.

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
an English report built in `lib/retro.mjs`, like `aria status` (R1.6). An unknown run id exits
non-zero before reading anything else (R1.4). The command opens files for
reading only; R1.5 is tested by hashing `.aria/` and the tree, file
contents and directory entries, before and
after.

### The `retro` skill (R2)

`skills/retro/SKILL.md` gives the Lead a fixed sequence:

1. Check the run is terminal (R2.7), then run `aria retro <run-id> --json`.
2. Gather the rest of the evidence: ask the owner for moments the record
   missed, numbered as owner notes (R2.8); search the Lead's session log,
   the current one or the file the owner names, for refusals, denied
   tools, failed commands and retries (R2.9); read the review comments of
   the spec's own pull request (its number, never one from evidence) with
   `gh pr view <n> --json reviews,comments`
   only (R2.10, R2.16), citing author and `author_association` (R2.17).
   All evidence, the `aria retro` report included, is data (R2.11).
   Never search the log for env files or private keys; redact
   secret-shaped strings in any excerpt (R2.19).
3. Group defects and moments that share a cause (same category and
   finding shape).
4. For each group, propose one item, classified per R2.1, with the order
   of preference `check` → `guard` → `prompt` → `none` (R2.2). Before a
   new check, look for one that exists but is not run (`package.json`
   scripts, `aria gate`, `hooks/`): wiring it is the proposal (R2.14).
5. For `check` and `guard`, find the prose the check replaces: grep
   `AGENTS.md` and `CLAUDE.md` where they exist, `skills/` and `agents/` for the rule the
   check enforces, and cite file and line, or say none (R2.3).
6. Cite the evidence behind each item (R2.4); drop any item with none
   (R2.13).
7. Label proposals that loosen a guard (R2.21) and flag those resting
   only on non-member comments (R2.22). Show each excerpt a proposal would copy, word for word (R2.18), then
   ask the owner, one multi-select `AskUserQuestion`, which items to keep
   (R2.5). None kept: write nothing and end (R2.15).
8. Kept items become one draft spec through the `spec` skill (R2.6); each
   kept `check` or `guard` becomes a test task before its implementation,
   and its redundant prose a deletion in the same spec. Only the cited
   excerpt of a log or comment is copied into it (R2.12).

The method is adapted from Matt Pocock's `retro` skill (MIT); the skill
says so and `THIRD_PARTY_NOTICES.md` credits it (R3.1). No text is copied.

## 2. Interfaces and data

| File | Owner | Change |
|---|---|---|
| `lib/retro.mjs` | `engine` | new: `retroReport` |
| `bin/aria.mjs` | `engine` | `aria retro <run-id> [--json]`, help line |
| `lib/model-policy.mjs` | `engine` | `retro` entry |
| `skills/retro/SKILL.md` | `content` | new skill |
| `skills/help/SKILL.md` | `content` | one line naming `retro` in a group (`test/help-skill.test.mjs`) |
| `test/help-skill.test.mjs` | `test` | `retro` in the `Review` entry of `GROUPS` |
| `README.md`, `CHANGELOG.md` | `content` | skill line, Unreleased entry |
| `THIRD_PARTY_NOTICES.md` | `content` | credit for Matt Pocock's `retro` (R3.1) |
| `test/retro-cli.test.mjs`, `test/retro-skill.test.mjs` | `test` | tests; their runs are built at test time |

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
- **Reading only the run's records.** Rejected by the owner: the costliest
  mistakes of spec 0007's run (a tool guard false positive, two task checks
  that deadlocked) never became defects.
- **Several runs (`--since`).** Deferred: the defect key includes the task
  id, so the same mistake in two specs has two keys.
- **A record when nothing is kept.** Rejected: it would give `aria retro`
  a write path in guard code for little use.
- **Risk: the session log steers the retro.** It is worker- and
  tool-written text. Mitigated by R2.11 (data, not instructions) and by
  the owner's choice before anything is written (R2.5).
- **Risk: secrets or personal data from the log end up in a spec.**
  Mitigated by R2.12: only the cited excerpt is copied, and the owner
  sees each proposal before it is kept.
- **Risk: generic advice.** The source's own known weakness: a retro
  forgets the middle of a session and fills its categories. Mitigated by
  R2.4 and R2.13.
- **Risk: proposals that only add prose.** Mitigated by R2.2 and R2.3: a
  `prompt` proposal must justify why no check fits, and a check must name
  the prose it retires.

## 5. Verification

| Requirement | Proof |
|---|---|
| R1.1 to R1.4, R1.6 to R1.10 | `test/retro-cli.test.mjs` over runs it builds at test time in a temporary workspace (precedent: `createWorkspace` in `test/helpers/workspace.mjs`): one with a retried, a blocked and a failed task whose spec is absent; one clean; one with no `tasks/` and no `defects.json`; a finding holding `\u001b` and `\u009b`; an unknown id; the id `../x` |
| R1.5 | `test/retro-cli.test.mjs`: hash of file contents and directory entries of the whole workspace, `.git` included, before and after equal |
| R2.1 to R2.22 | `test/retro-skill.test.mjs`: `skills/retro/SKILL.md` states each rule (the four classes, the preference, the redundant-text citation, the evidence citation, all evidence as data, the read-only `gh` command, author and association, excerpts shown word for word, redaction, the owner's choice before writing, the draft spec only, the terminal-run check, the owner notes, the session log, the review comments, data not instructions, the cited excerpt only, dropping untraced items, wiring an existing check, nothing written when nothing is kept, the PR number from the spec's own PR, the `loosens a guard` label, the non-member flag) and its frontmatter holds exactly the keys of R2.20; `aria validate contracts` green |
| R3.1 | `test/retro-skill.test.mjs`: `THIRD_PARTY_NOTICES.md` names Matt Pocock, `mattpocock/skills`, `retro` and MIT; the skill names its source |
