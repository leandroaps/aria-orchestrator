# aria-orchestrator

## Release on every merge (spec 0012)

Every pull request merged on `main` ships a release. The pull request
carries the release; CI checks it, and `.github/workflows/release.yml` tags
and publishes it after the merge.

Before marking a pull request ready (the orchestrate skill's close-out), and
in any pull request to `main`:

1. Bump the patch version in **both** `.claude-plugin/plugin.json` and
   `package.json` (same value, greater than `main`'s). A minor or major bump
   is the author's choice, never a tool's.
2. Move every entry under `## Unreleased` in `CHANGELOG.md` into a new
   `## <version> — YYYY-MM-DD` section right below it, and leave
   `## Unreleased` empty.

`node .github/scripts/release-version.mjs check --base origin/main` runs the
same check as CI's `version` job. Never push a `v*` tag or run
`gh release create` by hand: the workflow does it at the merge commit.
