---
name: setup
description: >
  Proposes and writes `aria.config.json` for a repository, with the project's
  agents, paths and verification command, after the owner approves what will
  be written. Use when the repository has no `aria.config.json` yet, or when
  the owner types `/aria-orchestrator:setup`.
effort: low
---

# Setup: propose, ask, then write

`aria init` reads the repository and proposes a config. This skill shows that
proposal and writes it only when the owner says so.
Nothing is written before the owner picks Write.

## 1. Propose

Run `aria init --dry-run --json`. It writes nothing.

If the output says `aria.config.json` already exists, say so and stop.
Never offer to overwrite or replace it; the owner edits it by hand (`templates/aria.config.json` is the reference).

Otherwise show the owner, only from that output and never invented:

- the agents and the paths each may write;
- the verification command each agent runs;
- the warnings;
- the files `aria init` would create, append to or keep.

## 2. Ask

Ask with `AskUserQuestion`, one single-choice question with three options:

- **Write**: write these files. Give this option a `description` that says
  what it grants, so the owner can approve from the dialog alone. For each write agent,
  name it and list the paths it may write, taken only from
  `config.agents` in the `aria init --dry-run --json` output; never invent
  an agent or a path. Name the read-only agents in the same description as
  read-only.
- **Adjust**: change the proposal first.
- **Cancel**: write nothing.

## 3. Act on the answer

**Write.** Run `aria init`, or `aria init --from <file>` if the owner adjusted
the config. Then run `aria validate config` and show its result.

**Adjust.** Ask what to change. Write the changed config to a temporary file
outside the repository (`mktemp`), never inside the working tree. Show
`aria init --from <file> --dry-run --json` in the same way as step 1, then ask
again as in step 2.

**Cancel.** Write nothing and stop.

## Next step

After a successful write, point the owner to `/aria-orchestrator:spec` to write
the first spec.
