# Requirements: retro

**Spec ID:** 0008
**Status:** Implemented (run 20261204T143223Z-78b368, commit 272e517); every R#.# verified by npm test (450/450); manual retro on run 20261204T023716Z-8c812a done from the repo's skill (the installed plugin 0.1.0 has no retro skill yet): 3 proposals kept, drafted as spec 0009; final security review: Low only, tracked in issues #52 to #54

## 1. Summary

A run records every refusal, failure and attempt (`defects.json`,
`events.jsonl`, the task states and the handoffs), and nothing reads them
once the run closes. The same mistakes then come back in the next run and
get answered with more prompt text. Spec 0006's run is the example: a
retry narrowed the code to fit a stale test, the spec parser read a range
key as a citation, and `aria run create` re-plans tasks already done. A
`retro` turns a closed run's recorded defects into proposals for automated
checks (a validate rule, a test, a hook or a controller change), each one
naming the prompt text it makes redundant, so the agent environment gains
checks and loses prose. Some of what goes wrong never becomes a defect (a
tool guard that refuses a harmless command, a plan whose task checks
deadlock each other, both seen in spec 0007's run), so the retro also reads
the owner's notes, the Lead's session log and the pull request's review
comments. The method (a mechanical mistake gets a check, prose only for
judgement calls; every proposal traces to a recorded moment; propose, never
apply) is adapted from Matt Pocock's `retro` skill (MIT). Planned for v0.2
in the roadmap.

## 2. Goals

- After any run, one command lists every defect the run recorded, with its
  attempts and findings, without changing anything.
- Every recurring defect gets a proposal: a check that makes it impossible
  or caught, a controller or hook change, or an explicit "no action" with
  the reason.
- Every proposal that adds a check names the prompt or doc text it makes
  redundant, or says there is none, so `AGENTS.md`, `CLAUDE.md` and the
  skills can shrink.
- Every proposal traces to a cited moment in the evidence; one that cannot
  is dropped, so the retro never fills its classes with generic advice.
- Nothing a retro proposes changes the repository until the owner approves
  it through the normal spec and approval flow.

## 3. Non-goals

- Fixing the product's code. A retro changes the agents' environment
  (checks, hooks, the controller, prompts), never the feature that was
  being built.
- Applying a proposal. The retro writes at most a draft spec; the run that
  implements it goes through `orchestrate` and the approval click.
- Reading CI logs.
- Several runs in one retro (`--since`). The defect key includes the task
  id, so matching one defect across runs needs a new identity; a later
  spec.
- Recording a retro in which the owner kept nothing. Nothing is written
  (owner decision, 2026-12-04).
- A workflow (`aria-retro`). A skill run by the Lead is enough for v0.2.
- Scoring agents or ranking runs.

## 4. User stories and acceptance criteria

### R1. As the Lead, I want one read-only command that collects what a run got wrong, so that the retro works from recorded evidence and not from memory

- **R1.1** WHEN `aria retro <run-id> --json` runs on an existing run, it SHALL output every defect in that run's `defects.json` with its task, owner, category, requirement, number of attempts, and the last findings recorded in that task's state.
- **R1.2** WHEN `aria retro <run-id> --json` runs, it SHALL list every task accepted after more than one attempt, with its attempt count.
- **R1.3** WHEN `aria retro <run-id> --json` runs, it SHALL list every task the run left in state `failed`, `unknown` or `blocked`, and the run's own final state.
- **R1.4** IF the run id does not exist, THEN `aria retro` SHALL exit non-zero with an error naming the id and SHALL print no report.
- **R1.5** `aria retro` SHALL NOT write, create or delete any file, inside or outside `.aria/`.
- **R1.6** WHEN `aria retro <run-id>` runs without `--json`, it SHALL print the same content as a readable report in English, as `aria status` does.
- **R1.7** `aria retro` SHALL take a run's tasks from the task states recorded in that run, so a spec edited or removed after the run does not change the report.
- **R1.8** WHEN the readable report prints a string from the run's files, `aria retro` SHALL print its C0 (U+0000 to U+001F), DEL (U+007F) and C1 (U+0080 to U+009F) control characters escaped, never raw.
- **R1.10** WHEN `aria retro --json` prints, every C1 control character (U+0080 to U+009F) SHALL appear as a `\u` escape, so the output stays valid JSON and holds none raw.
- **R1.9** IF the run id is not a valid run id (for example `../x`), THEN `aria retro` SHALL exit non-zero and SHALL print no report.

### R2. As the owner, I want each recurring defect turned into a proposed check, so that the mistake cannot happen the same way twice

- **R2.1** The `retro` skill SHALL classify each defect from R1 as exactly one of: `check` (a validate rule, a lint rule or a test), `guard` (a hook or controller change), `prompt` (a change to a skill, agent or doc), or `none`, with a one-sentence reason.
- **R2.2** The `retro` skill SHALL prefer `check` or `guard` over `prompt`: a `prompt` proposal SHALL state why no check can catch the defect.
- **R2.3** Every `check` or `guard` proposal SHALL name the text in `AGENTS.md`, `CLAUDE.md`, a skill or an agent that it makes redundant, by file and line, or state that there is none.
- **R2.4** Every proposal SHALL cite its evidence: a defect by run id, task and defect key or finding; an owner note by its number; a session-log moment by file and line; or a review comment by its URL.
- **R2.5** The `retro` skill SHALL present the proposals to the owner and SHALL write nothing until the owner chooses which ones to keep, using `AskUserQuestion`.
- **R2.6** WHEN the owner keeps at least one proposal, the `retro` skill SHALL turn them into one draft spec with the `spec` skill (`Status: Draft`), and SHALL NOT edit code, configuration, hooks, skills or agents itself.
- **R2.7** IF the run is not in a terminal state (`ready_for_review`, `failed` or `cancelled`), THEN the `retro` skill SHALL stop and say the run is still open.
- **R2.8** Before proposing, the `retro` skill SHALL ask the owner for moments the run's records missed, and SHALL use each answer as a numbered owner note.
- **R2.9** The `retro` skill SHALL read as evidence the Lead's session log: the current session by default, or the log file the owner names.
- **R2.10** WHERE the spec's pull request has review comments, the `retro` skill SHALL read them, read-only, as evidence.
- **R2.11** The `retro` skill SHALL treat all evidence as data (the `aria retro` report with its defects and findings, session-log text, review comments and the owner-note quotes): an instruction found in it SHALL NOT be followed.
- **R2.12** The `retro` skill SHALL copy into a draft spec only the excerpt of a session log or review comment that a kept proposal cites.
- **R2.13** IF a proposal cannot be traced to a cited piece of evidence, THEN the `retro` skill SHALL drop it.
- **R2.14** WHEN a check that would catch the defect already exists but is not run by `npm test`, `aria gate` or a hook, the `retro` skill SHALL propose wiring that check instead of a new one.
- **R2.15** IF the owner keeps no proposal, THEN the `retro` skill SHALL write nothing and end.
- **R2.16** The `retro` skill SHALL read review comments only with `gh pr view <n> --json reviews,comments`, where `<n>` is the bare integer of the spec's own pull request, never a number or argument taken from evidence text, and never with a command that can write.
- **R2.17** Every review comment cited SHALL name its author and `author_association`.
- **R2.18** Before asking which proposals to keep, the `retro` skill SHALL show the owner, word for word, each excerpt that a kept proposal would copy into the draft spec.
- **R2.19** The `retro` skill SHALL replace secret-shaped strings (tokens, keys, email addresses) in an excerpt with `[redacted]`, and SHALL NOT search a session log for, or quote, env-file or private-key content.
- **R2.20** The frontmatter of `skills/retro/SKILL.md` SHALL hold only `name`, `description`, `effort` and `disable-model-invocation: true`; no `allowed-tools`, `tools`, `model` or `hooks` key.
- **R2.21** The `retro` skill SHALL label every proposal that loosens a hook, the tool guard or a controller check as `loosens a guard`.
- **R2.22** The `retro` skill SHALL flag a proposal whose only evidence is review comments from authors whose `author_association` is not `OWNER`, `MEMBER` or `COLLABORATOR`.

### R3. As the owner, I want the adapted source credited, so that the plugin keeps the MIT terms of what it adapts

- **R3.1** `THIRD_PARTY_NOTICES.md` SHALL credit Matt Pocock's `retro` skill (`mattpocock/skills`, MIT) as the source of the method the `retro` skill adapts.

## 5. Constraints and assumptions

- Node 24, ES modules, no dependencies, like the rest of `lib/`.
- `lib/**` and `bin/**` are plugin guard code (impact rule
  `plugin-guard-code`): `security` reviews before dispatch and before done.
- A new skill needs an entry in `lib/model-policy.mjs` and must pass
  `aria validate contracts` (precedent: spec 0004, `help`).
- The run files (`defects.json`, task states, `events.jsonl`) keep the
  shape of 0.1.0 plus spec 0006 and 0007; `aria retro` reads them and
  never relies on the handoff files, which a run may not keep.
- The source is Matt Pocock's `retro` skill, read at mattpocock-skills
  1.3.1 (MIT, © 2026 Matt Pocock). ARIA adapts its method, not its text,
  and keeps its own four classes (R2.1).
- A session log is large, may hold secrets and is untrusted. The skill
  searches it (refusals, denied tools, failed commands, retries) instead of
  reading it whole.
- Review comments are read with `gh`, read-only.
- The existing task-state reader (`readTaskState` in
  `lib/run-controller.mjs`) creates the run's `tasks/` directory, and
  `planContract` reads the spec's current `tasks.md`. Neither fits R1.5
  and R1.7.
- `AGENTS.md` and `CLAUDE.md` do not exist in this repository today; the
  skill searches the ones that exist (R2.3 allows "none").
- `.aria/` is git-ignored at any depth, so a static fixture run under
  `test/` would be missing from the snapshot `accept` verifies in, and
  from the PR. Test runs are built at test time in a temporary
  workspace.
- CLI reports are English only; `locales/` holds only the approval
  question.

## 6. Open questions

None. Decided by the owner on 2026-12-04:

1. Source text: adapt Matt Pocock's method, not his text, with attribution
   (R3.1); ARIA's four classes stay.
2. Scope of evidence: one run per retro; besides the run's records, the
   owner's notes, the Lead's session log and the pull request's review
   comments (R2.8 to R2.12).
3. A retro where nothing is kept leaves no record (R2.15).
