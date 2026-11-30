# Tasks: release tag gate

**Spec ID:** 0002
**Status:** Draft

- [ ] **T1** Add the release question's texts in every locale (`content`) → R1.5

  ```yaml task-meta
  id: T1
  depends_on: []
  allowed_paths:
    - locales/en.json
    - locales/pt-BR.json
  verification:
    - npm test
  ```

- [ ] **T2** Write the failing tests for R1 to R5 (`test`) → R1.1, R1.2, R1.3, R1.4, R1.5, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R4.1, R5.4

  One test per criterion in `test/release-gate.test.mjs`, running the hooks
  as processes. R1.4 covers pre-filled answers, a subagent payload and a
  changed option. R2.4 pushes the same tag twice. R5.4 goes in
  `test/hooks-disclosure.test.mjs`: it parses the README's "Hooks" table
  and `hooks/hooks.json` and compares event, matcher and script both ways;
  it fails today on the missing `SubagentStop` row. Record the red run of
  `npm test` in the handoff. The task's own check only proves the files
  parse.

  ```yaml task-meta
  id: T2
  depends_on: [T1]
  allowed_paths:
    - test/release-gate.test.mjs
    - test/hooks-disclosure.test.mjs
  verification:
    - node --check test/release-gate.test.mjs
    - node --check test/hooks-disclosure.test.mjs
  ```

- [ ] **T3** Implement the release approval, the tag gate and the `gh` checks (`engine`) → R1.1, R1.2, R1.3, R1.4, R2.1, R2.2, R2.3, R2.4, R2.5, R3.1, R3.2, R3.3, R3.4, R4.1

  ```yaml task-meta
  id: T3
  depends_on: [T2]
  allowed_paths:
    - lib/approval-template.mjs
    - lib/approval-registry.mjs
    - lib/push-gate.mjs
    - hooks/question-hook.mjs
    - hooks/push-gate.mjs
    - hooks/tool-guard.mjs
    - bin/aria.mjs
  verification:
    - npm test
  ```

- [ ] **T4** Rewrite the README's "Hooks" section, one row per `hooks.json` entry with what it denies and writes, including the gate; add the CHANGELOG entry (`content`) → R2.1, R3.1, R5.1, R5.2, R5.3, R5.4

  ```yaml task-meta
  id: T4
  depends_on: [T3]
  allowed_paths:
    - README.md
    - CHANGELOG.md
  verification:
    - npm test
  ```

## Done criteria

- [ ] Every R#.# verified by `npm test`, with every earlier test still green.
- [ ] The security review before dispatch and before close, as `plugin-guard-code` requires.
- [ ] `Status:` updated in the three files.
