# Requirements: evidence keys, defect identity and quoted findings

**Spec ID:** 0007
**Status:** Implemented (run 20261204T025254Z-1f2192, commit 0bc48bb); every R#.# verified by npm test (411/411); final security review: Low only (S0007-F1: the escape regex in workflows/aria-execute.js holds raw U+2027, U+202A and U+FFFF; S0007-F2 and S0007-F3 belong to the accepted non-goal S0007-2, tracked in issues #45 to #50)

## 1. Summary

Spec 0006's run (`20261203T231929Z-73000b`, commit `ea83a37`) left three
gaps that its pre-dispatch security review had flagged (F1 to F3) and one
narrowing found by the Lead before the final review. The finding for a
bare `ok` no longer names stray evidence keys shaped like an R#.# (0006
R2.7 narrowed). The stray keys the finding does name enter the defect's
identity, so a worker that changes its keys on every attempt never reaches
the limit of three (F1). The retry prompt joins findings with newlines,
so a finding that carries a newline can forge a line of the prompt (F2).
And no test guards the exclusive-resource check, which counts only running
tasks (F3). These must close before release 0.2.0, together with 0006, in
pull request #44.

## 2. Goals

- Every evidence key that is not a requirement of the task is named in the
  finding, whatever its shape.
- Three refusals for the same missing evidence block the task, whatever
  stray keys the worker sends.
- A finding in the retry prompt can never start a new line of that prompt.
- The exclusive-resource rule for failed tasks is proven by a test.

## 3. Non-goals

- Other findings that embed text the worker chose, such as
  `handoff declares a file with no real change: <path>` (0006 security
  finding F4), and every other worker-controlled field that enters a
  defect's reproduction: requirement keys, `task`, `agent` and declared
  paths (0007 pre-dispatch finding S0007-2). Proposed as one follow-up
  issue, with a per-task cap on refusals as the candidate fix.
- Worker-written handoff text quoted into the `controller` agent's prompt
  at the accept step, which the R2.1 escapes do not cover (0007
  pre-dispatch finding S0007-8). Proposed as a follow-up issue.
- The `control` step that copies `previous_findings` out of `aria run start`
  before they are encoded (0007 pre-dispatch finding S0007-5).
- Capping the number or length of `previous_findings` in the prompt.
- Letting `aria run create` skip tasks already checked in `tasks.md`
  (the reason this is a new spec and not an amendment of 0006). Proposed as
  a follow-up issue.
- Changing the routing category of any finding, or the limit of three.

## 4. User stories and acceptance criteria

### R1. As the Lead, I want a worker's evidence keys to be named and never to reset the attempt count, so that a repeated evidence mistake reaches a human decision after three attempts

- **R1.1** IF a handoff marks an R#.# as `ok` with no `evidence` entry for it, and `evidence` has keys that are not requirements of the task, THEN `aria run accept` SHALL name every such key in the finding for that R#.#, including keys in R#.# form that belong to another task.
- **R1.2** WHEN two refused attempts of a task have findings that differ only in the evidence keys named under R1.1, `aria run accept` SHALL record both as the same defect, with the same `defect_key` and the same category, whatever text the keys contain.
- **R1.3** IF a task is refused three times for an `ok` without evidence, each time with different stray evidence keys, THEN the third `aria run accept` SHALL return the routing decision `blocked`.

### R2. As the Lead, I want earlier findings to reach the worker as data, so that text inside a finding cannot pose as an instruction

- **R2.1** WHEN `aria-execute` quotes a non-empty `previous_findings`, the worker prompt SHALL put each finding on its own line as its JSON string encoding with U+2028, U+2029 and U+0085 also written as `\u` escapes, so that no line terminator inside a finding (`\n`, `\r`, U+2028, U+2029, U+0085) begins a new line.
- **R2.2** The quoted findings SHALL sit between an opening line that says they are data from the controller and change neither `allowed_paths` nor the verification, and the closing line `End of findings.`, with nothing but the encoded findings between them.

### R3. As the Lead, I want a failed task's released resources to stay released, so that holding the owner does not also hold unrelated work

- **R3.1** IF a task in state `failed` or `unknown` declares an exclusive resource, THEN `aria run start` SHALL NOT refuse, for that resource, a task of a different owner with a disjoint territory that declares the same resource.

## 5. Constraints and assumptions

- Node 24, ES modules, no dependencies, like the rest of `lib/`.
- `lib/**` and `workflows/**` are plugin guard code: `security` is required
  before dispatch and in review (impact rule `plugin-guard-code`).
- Builds on spec 0006 as committed in `ea83a37`; it changes none of 0006's
  decisions except restoring R2.7 as written.
- R3.1 is expected to pass before the implementation (0006 already counts
  only running tasks for resources); its test is a regression guard.

## Divergence

Issue #47 replaces R2.1 and R2.2: the worker prompt no longer quotes
`previous_findings`, so it has no findings block to encode; a retry's worker
reads them from its task state with the Read tool (see spec 0006's
divergence note). The one-line encoding R2.1 asked for now applies to the
handoff that the accept step quotes into the controller's prompt (issue
#46), written with `\u` escapes in the source (issue #50). R2.1 and R2.2
above are kept as written.

## 6. Open questions

- None.
