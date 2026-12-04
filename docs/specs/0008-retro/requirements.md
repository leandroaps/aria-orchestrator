# Requirements: retro

**Spec ID:** 0008
**Status:** Draft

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
checks and loses prose. Planned for v0.2 in the roadmap.

## 2. Goals

- After any run, one command lists every defect the run recorded, with its
  attempts and findings, without changing anything.
- Every recurring defect gets a proposal: a check that makes it impossible
  or caught, a controller or hook change, or an explicit "no action" with
  the reason.
- Every proposal that adds a check names the prompt or doc text it makes
  redundant, or says there is none, so `AGENTS.md`, `CLAUDE.md` and the
  skills can shrink.
- Nothing a retro proposes changes the repository until the owner approves
  it through the normal spec and approval flow.

## 3. Non-goals

- Fixing the product's code. A retro changes the agents' environment
  (checks, hooks, the controller, prompts), never the feature that was
  being built.
- Applying a proposal. The retro writes at most a draft spec; the run that
  implements it goes through `orchestrate` and the approval click.
- Reading pull request comments, CI logs or chat transcripts (open question
  2).
- A workflow (`aria-retro`). A skill run by the Lead is enough for v0.2.
- Scoring agents or ranking runs.

## 4. User stories and acceptance criteria

### R1. As the Lead, I want one read-only command that collects what a run got wrong, so that the retro works from recorded evidence and not from memory

- **R1.1** WHEN `aria retro <run-id> --json` runs on an existing run, it SHALL output every defect in that run's `defects.json` with its task, owner, category, requirement, number of attempts and the findings the task state recorded for it.
- **R1.2** WHEN `aria retro <run-id> --json` runs, it SHALL list every task accepted after more than one attempt, with its attempt count.
- **R1.3** WHEN `aria retro <run-id> --json` runs, it SHALL list every task the run left in state `failed`, `unknown` or `blocked`, and the run's own final state.
- **R1.4** IF the run id does not exist, THEN `aria retro` SHALL exit non-zero with an error naming the id and SHALL print no report.
- **R1.5** `aria retro` SHALL NOT write, create or delete any file, inside or outside `.aria/`.
- **R1.6** WHEN `aria retro <run-id>` runs without `--json`, it SHALL print the same content as a readable report in the config's locale.

### R2. As the owner, I want each recurring defect turned into a proposed check, so that the mistake cannot happen the same way twice

- **R2.1** The `retro` skill SHALL classify each defect from R1 as exactly one of: `check` (a validate rule, a lint rule or a test), `guard` (a hook or controller change), `prompt` (a change to a skill, agent or doc), or `none`, with a one-sentence reason.
- **R2.2** The `retro` skill SHALL prefer `check` or `guard` over `prompt`: a `prompt` proposal SHALL state why no check can catch the defect.
- **R2.3** Every `check` or `guard` proposal SHALL name the text in `AGENTS.md`, `CLAUDE.md`, a skill or an agent that it makes redundant, by file and line, or state that there is none.
- **R2.4** Every proposal SHALL cite the defect it answers by run id, task and defect key or finding.
- **R2.5** The `retro` skill SHALL present the proposals to the owner and SHALL write nothing until the owner chooses which ones to keep, using `AskUserQuestion`.
- **R2.6** WHEN the owner keeps at least one proposal, the `retro` skill SHALL turn them into one draft spec with the `spec` skill (`Status: Draft`), and SHALL NOT edit code, configuration, hooks, skills or agents itself.
- **R2.7** IF the run is not in a terminal state (`ready_for_review`, `cancelled`, closed), THEN the `retro` skill SHALL stop and say the run is still open.

## 5. Constraints and assumptions

- Node 24, ES modules, no dependencies, like the rest of `lib/`.
- `lib/**` and `bin/**` are plugin guard code (impact rule
  `plugin-guard-code`): `security` reviews before dispatch and before done.
- A new skill needs an entry in `lib/model-policy.mjs` and must pass
  `aria validate contracts` (precedent: spec 0004, `help`).
- The run files (`defects.json`, task states, `events.jsonl`) keep the
  shape of 0.1.0 plus spec 0006 and 0007; `aria retro` reads them and
  never relies on the handoff files, which a run may not keep.
- The roadmap names Matt Pocock's retro (MIT) as the source to adapt
  (open question 1).

## 6. Open questions

1. **Source text.** The roadmap says to adapt Matt Pocock's `retro` with
   attribution, but nobody has read its current text in this repository.
   Before T3: read it, decide what is adapted, and if anything is, add the
   attribution to `THIRD_PARTY_NOTICES.md` in T3.
2. **Scope of evidence.** One run only, or several (`--since <run-id>`) so
   a defect that recurs across runs is visible? Also, should pull request
   review comments count as evidence? Both left out for now.
3. **Where proposals go when the owner keeps none.** Nothing is written
   today (R2.5). Should a "none kept" retro leave a record, for example a
   line in the run's events?
