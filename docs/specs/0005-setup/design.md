# Design: setup

**Spec ID:** 0005
**Status:** Implemented (PR #35); R3.2 to R3.7 checked in a real session on 2026-12-03; security F1 to F5 (Low/Info) tracked in issues #38 to #42

## 1. Approach

- **`lib/init.mjs`** (new) exports two pure functions plus one writer:
  - `inferConfig(root)` reads only the root directory listing,
    `package.json`, the lockfiles, `Makefile`, `Cargo.toml` and `go.mod`.
    It returns `{ config, warnings }` (R1.3 to R1.8). The lists of directories
    and the detection order live in this one file as constants, so a test
    can name them.
  - `planInit(root, config)` returns `{ problems, files }` without touching
    the disk. `problems` holds R2.5 and R2.7, the latter from
    `normalizeConfig` in `lib/config.mjs` (the same validation as
    `aria validate config`, R1.9). `files` is the list of R1.2: the
    config (`create`), `.gitignore` (`create`, `append` or `keep`) and each
    agent file of R2.3/R2.4.
  - `planInit` also adds to `problems` every agent name outside
    `^[a-z][a-z0-9-]*$`, the pattern `RESOURCE_PREFIX_PATTERN` already uses
    (R2.10). It also adds every target path that is a symbolic link, has a
    symbolic link among its parent directories under the root, or resolves
    outside the root, checked with `lstat` and `realpath` (R2.11).
    `normalizeConfig` is not changed for this: the name rule belongs to
    `init`, because the name becomes a path only here.
  - `writeInit(root, plan)` writes the plan's files and only runs when
    `problems` is empty (R2.9). New files are created with the `wx` flag
    (O_EXCL), so a file or link that appeared after the checks fails the
    write (R2.12). `.gitignore` is appended only after the same checks,
    opened with `O_APPEND | O_NOFOLLOW`.
  - `planInit` also refuses control characters in `allowedPaths` and
    `defaultVerification` (R2.13). The agent body renders each path as
    one inline-code list item.
  - Values put into the agent file come only from the validated name
    (R2.10), the checked paths (R2.13) and fixed text. No input can add a
    frontmatter key or a line of prose.
  - The agent file comes from a template string in `lib/init.mjs`:
    frontmatter `name`, `description` ("Implements … from an approved spec
    task. Use only for tasks the run controller dispatched to <name>."),
    `model: sonnet`, `effort: medium`,
    `tools: Read, Write, Edit, Bash, Grep, Glob`, and a body that names the
    territory (`allowedPaths`) and the handoff duty. It follows
    `.claude/agents/engine.md`.
  - `.gitignore`: a line counts as ignoring `.aria/` if, trimmed, it is
    `.aria`, `.aria/`, `/.aria` or `/.aria/`.
- **`bin/aria.mjs`**: the `init` command with `--dry-run`, `--from <file>`
  and the global `--json`. The root is the git top level. The command calls
  `git rev-parse --show-toplevel` itself and fails on R2.8, because
  `gitTopLevel` falls back to the working directory. Exit codes follow the
  CLI: 0 done, 1 refused, 2 usage. Human output lists each file with its
  action, then the next step, `/aria-orchestrator:spec`.
- **`lib/config.mjs`**: the `ENOENT` hint of `loadConfig` becomes
  "; run /aria-orchestrator:setup, or aria init" (R4.3).
- **`skills/setup/SKILL.md`**: the R3 flow. The question names the agents
  and paths in the option descriptions, so the owner can decide from the
  dialog alone. The adjusted config goes to a file under the OS temp
  directory (`mktemp`), never inside the repository, so it is never
  committed by mistake. Its frontmatter has no `allowed-tools` (R3.8), so
  the skill itself never pre-approves a writing `aria init`. The click is a
  prompt-level control, not a code gate (see section 4). The skill can be invoked by the model, so that
  `orchestrate` can hand over to it (R4.1). Writing still waits for the
  owner's click.
- **`skills/orchestrate/SKILL.md`**: a short section before "No spec
  named?" says that when `aria.config.json` is missing, the skill asks
  whether to run `/aria-orchestrator:setup` now (R4.1).
- **`skills/help/SKILL.md`**: `setup` joins Start, and step 1 becomes
  `/aria-orchestrator:setup` (R4.2). `test/help-skill.test.mjs` changes with
  it.
- **Model policy**: `setup: { effort: "low" }`. The skill runs commands and
  asks one question; the judgement is in `aria init`.

## 2. Interfaces and data

```text
aria init [--dry-run] [--from <file>] [--json]

--json output:
{ "ok": true,
  "config": { …aria.config.json… },
  "files": [ { "path": "aria.config.json", "action": "create" },
             { "path": ".gitignore", "action": "append" },
             { "path": ".claude/agents/code.md", "action": "create" } ],
  "warnings": [ "no test command found: defaultVerification is empty" ] }
refused: { "ok": false, "problems": [ "…" ] }   exit 1
```

Territories:

- `lib/init.mjs`, `lib/config.mjs`, `lib/model-policy.mjs`, `bin/aria.mjs`: `engine`.
- `skills/setup/**`, `skills/help/SKILL.md`, `skills/orchestrate/SKILL.md`, `README.md`, `CHANGELOG.md`, `docs/specs/0004-help/requirements.md`: `content`.
- `test/init-cli.test.mjs`, `test/setup-skill.test.mjs`, `test/help-skill.test.mjs`, `test/fixtures/init/**`: `test`.

## 3. Migrations and rollout

None: no stored data changes. Repositories that already have a config are not
touched (R2.5). `templates/aria.config.json` stays as the reference for
editing by hand. Spec 0004's requirements get a divergence note pointing at
R4.2. The site's first steps change in a site pull request after this spec
lands.

## 4. Risks and alternatives considered

- **Only a skill, with the model inferring paths**: rejected by the owner
  on 2026-12-02. The result would not be deterministic and would be hard to
  test.
- **Only `aria init`, writing without a question**: rejected. A first
  write into someone's repository should be seen and confirmed.
- **The skill writes the config with the Write tool**: rejected. Validation
  and the never-overwrite rule would live in a prompt instead of code.
  `--from` keeps both in `lib/init.mjs`.
- **Naming the agent `backend`, as the template does**: rejected. Most
  repositories are not split that way, and v0.3 brings real
  `frontend`/`backend` templates. `code` names what the agent writes.
- **Risk: the inferred paths are too wide** (`packages/**` covers
  everything). This is accepted: the owner sees the paths before the click,
  and `allowed_paths` per task narrow them in every run.
- **Risk: `aria init` writes governance files**. This is mitigated by
  never-overwrite and by the click. It runs locally and is not a hook.
- **Risk: the config given with `--from` (written by the model on Adjust)
  or a cloned repository steers a write outside the repository**. The
  pre-plan security review found this (M1: an agent name such as
  `../../../.claude/agents/code`, or one containing a newline; M2:
  `.claude/agents` or `aria.config.json` as a symbolic link). It is closed by
  R2.10 to R2.12.
- **Accepted (security S0005-P3)**: the "write nothing before the click"
  goal is enforced by the skill's prompt. A user who already allowed
  `aria` commands in their settings sees no permission prompt, and nothing
  ties the adjusted file to the dry-run the owner saw. The impact is
  bounded: the write is local, validated and never overwrites (R2.5,
  R2.7). A digest check (`--expect <digest>`) is left for a later spec.
- **Accepted (security S0005-P2)**: O_EXCL and O_NOFOLLOW protect only the
  last path component. A local process that swaps `.claude/agents` for a
  symbolic link between the checks and the write can still redirect it.
  That needs concurrent write access to the repository, so it is out of
  scope.
- **Accepted**: `normalizeConfig` does not check that `allowedPaths` stay
  inside the repository (security I1). The owner sees the paths before the
  click; a later spec may add the check.

## 5. Verification

`npm test` (`test/init-cli.test.mjs` on fixture repositories made in a temp
directory, `test/setup-skill.test.mjs`, `test/help-skill.test.mjs`) and
`node bin/aria.mjs validate contracts`. Manual: `/aria-orchestrator:setup` run
once in a session on a scratch repository, with its output in the pull
request.
