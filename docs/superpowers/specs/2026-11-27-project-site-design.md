# Project site at aria-orchestrator.dev — design

Date: 2026-11-27
Status: Approved by the owner, 2026-11-27; Revision 1 the same day;
Revision 2 (multi-page site) approved by the owner, 2026-12-04, after a
local preview

## Intent

The ARIA project gets its own home at `https://aria-orchestrator.dev`, a
domain the owner registered on Cloudflare. A visitor should find, on one
page:

1. what ARIA is: the brand signature from the current landing page;
2. how to install it;
3. where the project stands: the plan's phases, which are done, which is in
   progress, and what comes next;
4. the releases.

It replaces the logo-only landing page on GitHub Pages
(`leandroaps.github.io/aria-orchestrator`).

## Goals

- One page with the four blocks above, in English, Brazilian Portuguese
  and Spanish, with a light and a dark theme, in the brand of
  `docs/brand/identity.md`: Midnight, Snow and Violet, Inter with system
  fallbacks, modest headings, no decoration.
- Built with React. The owner asked for React or Next and chose approach A
  below.
- The status and the releases stay current without anyone editing the page
  by hand.
- Hosted on Cloudflare, on the apex domain, with `www` redirecting to it.

## Non-goals

- More than one page: no docs site, blog or search.
- Client-side data fetching, analytics, cookies or forms.
- Moving the plugin's documentation off GitHub. The README stays the
  reference, and the page links to it.

## Anti-goals (a failure even if it works)

- The plugin gains a runtime or development dependency. `package.json` at
  the root keeps no `dependencies`, and `npm test` at the root still needs
  nothing installed.
- The browser makes a request to a third party (GitHub API, font CDN,
  analytics). The brand rule says no external request and no tracking.
- The page says ARIA is installable or released before it is. The install
  block must say plainly that the plugin is pre-alpha until v0.1.0.
- The status shows something that is not true. It comes from the same
  source the project updates when a phase lands, never from copy written
  for the page.

## Approaches considered

- **A. React and Vite, prerendered at build time and served as static
  assets by Cloudflare Workers. Chosen.**
  - Data is read during the build: phases from the repository, releases
    from the GitHub API with the workflow's own token.
  - The visitor gets finished HTML and CSS.
  - A workflow deploys on every push to `main` and whenever a release is
    published, so new releases appear without a server.
  - Costs: a Cloudflare API token stored as a repository secret, and build
    dependencies in a separate package.
- **B. Next.js on Cloudflare (OpenNext or vinext), server-rendered with a
  cached GitHub fetch.**
  - Releases would appear sooner.
  - It needs a runtime, an adapter and more upkeep for one page.
  - The release-triggered deploy in A covers the same need.
- **C. A Node script that writes the HTML, no framework.**
  - The lightest option, with zero dependencies.
  - Not what the owner asked for, and it gives up components if the page
    grows.

## Design

### Where it lives

- The current `site/` folder becomes its own npm package: `site/package.json`
  with its own `package-lock.json`, `"private": true` and Node 24
  (`engines`, reading the root `.nvmrc`). The root `package.json` is
  unchanged.
- The current static files (favicons, manifest, `aria-mark.svg`,
  `og-image.png`) move to `site/public/`. The brand test follows them and
  still checks that each copy equals its source in `assets/brand/`.
- The root `test/**/*.test.mjs` glob does not reach `site/`, so the
  plugin's tests never load site code.

### How the page is built

- Vite with React (`react`, `react-dom`) and `@vitejs/plugin-react`, all as
  dev dependencies of `site/`. TypeScript is the builder's call.
- At build time, the page is rendered to static HTML with
  `react-dom/server`, using Vite's SSR build or an equivalent prerender
  step.
- No React bundle and no hydration reach the browser. The only client code
  is one small inline script for the theme switch (see Revision 1).
- Styles: one CSS file with the brand tokens as custom properties. The
  values come from `assets/brand/brand-tokens.json`, read at build time,
  so the colours have one source.

### Page content, top to bottom

1. **Signature.** Logo, `A R I A`, `AGENTIC SDLC ORCHESTRATOR`,
   `Complexity orchestrated.`, `Simplicity delivered.`, with the same
   colours and sizes as the current landing page. It is shorter than the
   full viewport, so the next blocks are visible.
2. **Install.**
   - The two Claude Code commands from the README
     (`/plugin marketplace add leandroaps/aria-orchestrator` and
     `/plugin install aria-orchestrator@aria`) in a JetBrains Mono block.
   - One line that sets expectations: before v0.1.0, it reads "Pre-alpha:
     not usable yet. v0.1.0 is tagged after real validation." Once a
     release exists, the line names the latest version instead.
   - A link to the README's Configuration section.
3. **Status.**
   - One row per phase of plan 0001 (P0 to P8), with its title and a state
     shown as a word and a symbol from the brand status table: done ✓, in
     progress →, next ○.
   - A link to the plan.
4. **Releases.**
   - Up to the five latest GitHub releases: tag, date, title, and a link
     to the release page.
   - The empty state says no release yet and points to the status block.
   - A link to all releases.
5. **Footer.** See Revision 1.

### Data sources

- **Status: `docs/plan/status.json` (my call).**
  - A small file next to the plan, listing each phase with `id`, `title`
    and `state` (`done`, `in-progress`, `next`).
  - Each phase pull request updates it in the same change that lands the
    phase. It is read at build time.
  - A root test checks it: valid states, exactly one phase in progress or
    none, and that every phase id it lists also appears in
    `docs/plan/0001-extraction.md`.
  - Why not parse the plan's prose: it changes shape too often to be a
    reliable source.
- **Releases.**
  - The build calls `GET /repos/leandroaps/aria-orchestrator/releases` with
    the workflow's `GITHUB_TOKEN`; the repository is public.
  - Drafts are excluded; prereleases are shown and labelled.
  - If the API call fails during a deploy, the build fails rather than
    publishing an empty list.
  - A local build without a token may use an empty list and print a
    warning.

### Hosting and deploy

- **Cloudflare Workers with static assets.** `site/wrangler.jsonc` names
  the Worker (`aria-orchestrator-site`) and serves `site/dist/`. There is
  no Worker script, only assets.
- **Domain.** `aria-orchestrator.dev` is attached to the Worker as a custom
  domain; Cloudflare creates the DNS record and the certificate.
  `www.aria-orchestrator.dev` redirects to the apex, via a second custom
  domain plus a redirect rule. The exact mechanism is the builder's call.
- **Workflow.** `.github/workflows/site.yml` replaces `pages.yml`:
  - triggers: pushes to `main` that touch `site/**`, `docs/plan/status.json`,
    `assets/brand/**` or the workflow itself; `release: published`;
    `workflow_dispatch`;
  - steps: checkout, `setup-node` with `node-version-file: .nvmrc`,
    `npm ci`, build, then `npx wrangler deploy` from `site/`'s own
    dependency;
  - it uses no new third-party action, so the Node 24 action table in
    `test/node-version.test.mjs` does not change.
- **CI.** `ci.yml` gains a job that installs, builds and tests `site/` on
  pull requests, so a broken page is caught before it is merged.
- **Secrets, set by the owner.** `CLOUDFLARE_API_TOKEN` (permission: edit
  Workers scripts on that account; Workers routes or custom domains on the
  zone) and `CLOUDFLARE_ACCOUNT_ID`. The session never sees the values.
- **Retiring GitHub Pages.**
  - Done after the first successful Cloudflare deploy: remove `pages.yml`
    and disable Pages for the repository.
  - Update the Open Graph URLs, the brand test constant, the README and
    `docs/brand/identity.md` to `https://aria-orchestrator.dev/`.
  - Set the repository homepage to the new domain.

### Tests

- **Root (no dependencies):**
  - the brand test follows the files to `site/public/`;
  - `docs/plan/status.json` is checked as described above;
  - the Node 24 test still passes; `site.yml` uses `node-version-file`.
- **`site/` (its own `npm test`, on the built `dist/`):**
  - the HTML contains the four blocks and the signature text;
  - there is no `<script src>`, and no URL to a host other than
    `aria-orchestrator.dev`, `github.com` and `api.github.com` (the last
    only at build);
  - the status rows match `status.json`;
  - the releases block renders the empty state from an empty list and
    renders rows from a fixture list.

## Calls made in the design (the owner can change any of them)

- **Languages.**
  - The page exists in English (`/`, the default), Brazilian Portuguese
    (`/pt-br/`) and Spanish (`/es/`).
  - The owner wrote "es-SP"; this design reads it as Spain Spanish,
    `es-ES`.
  - The brand signature stays in English in every language, as brand copy.
- **Author mark in the footer.** The owner's logo ships at 96 px, both 1x
  and 2x, from `assets/brand/author-mark.png`.
- **Status covers plan 0001 only.** The brand phases of plan 0002 are not
  shown, and sub-parts (P3.1, P3.2) stay inside their phase.
- **Initial status.** P0–P2 done, P3 in progress, P4–P8 next.
- **Status file.** The status lives in `docs/plan/status.json`, not in the
  plan's prose.
- **Separate from P3.** The work goes in its own pull requests:
  1. the site package and the Cloudflare deploy;
  2. retiring GitHub Pages, once the first deploy works.

## Revision 1 (2026-11-27, requested by the owner)

**Controls.** The language and theme controls share one group, in the top
right corner of the page.
- **Language** is a set of three links: `EN`, `PT`, `ES`.
  - Each points to the same page in that language, so it works without
    JavaScript.
  - Each page sets `<html lang>` (`en-US`, `pt-BR`, `es-ES`) and lists the
    other two with `<link rel="alternate" hreflang>`.
  - The current language is marked with `aria-current`.
- **Theme** is a button that switches between light and dark.
  - By default, the page follows `prefers-color-scheme`.
  - The visitor's choice is kept in `localStorage` and applied before the
    first paint by a small inline script in `<head>`, so the page does not
    flash.
  - Without JavaScript, the button is hidden and the system theme applies.
- **Light theme:** Snow background (`#F8FAFC`), Midnight text, Violet
  accents (5.4:1 on Snow).
- **Dark theme:** today's palette.
- The logo is the same in both themes.

**Content in three languages.**
- Every string on the page comes from `site/src/locales/{en-US,pt-BR,es-ES}.json`.
  This includes the headings, the install text, the status words, the phase
  titles (keyed by phase id), the empty states and the footer.
- A site test fails if any locale lacks a key that `en-US` has.
- Release names and tags come from GitHub and are not translated.
- Dates are formatted with `Intl.DateTimeFormat` for the page's locale.

**Author footer.**
- The footer always sits at the bottom of the viewport: on a short page it
  rests at the bottom, and on a long one it follows the content.
- It starts with the owner's logo (`L` monogram), followed by:
  - en-US: `Designed and built with ❤️ by Leandro Aparecido de Siqueira. All rights reserved.`
  - pt-BR: `Projetado e desenvolvido com ❤️ por Leandro Aparecido de Siqueira. Todos os direitos reservados.`
  - es-ES: `Diseñado y desarrollado con ❤️ por Leandro Aparecido de Siqueira. Todos los derechos reservados.`
- The repository and license links stay in the footer, before the author
  line.
- The heart emoji is the owner's explicit choice. It is the one exception
  to the brand's "no emojis" rule, limited to this line.

**Effect on the anti-goals.** The one inline script makes no network
request and reads no third-party resource. The test changes from "no
script tag" to:
- exactly one inline `<script>`, in `<head>`;
- no `src` attribute;
- no `fetch`, `XMLHttpRequest` or URL inside it.

## Owner's tasks

1. Create the Cloudflare API token and add the two secrets to the GitHub
   repository.
2. Approve the pull request that retires GitHub Pages.

## Left to the builder

TypeScript or not; prerender mechanics; component split; exact CSS; how the
`www` redirect is configured; build-time cache of the GitHub response.

## Revision 2 — a small docs site (2026-12-04)

### Intent

The single page says what ARIA is and how to install it, but not what is
inside it or the method behind it. A developer who lands on
aria-orchestrator.dev should leave knowing:

- why ARIA exists and how it was made;
- what the Agentic SDLC method is and which part of ARIA enforces each
  step;
- how to set it up in their repository;
- every skill, agent, hook and workflow it ships, and what each one does.

The model the owner pointed at is the AI Hero layout
(aihero.dev/skills and its guide pages): a left sidebar of pages, a calm
reading column, a grid of numbered cards leading into the pages, skills
grouped by purpose.

This revision **replaces the non-goal "More than one page: no docs site"**.
The other non-goals and every anti-goal still hold.

### Goals

- Four pages under one layout with a left sidebar:
  - **Overview** `/` — what ARIA is, why and how it was made, how a run
    flows, cards into the other pages, the releases;
  - **Agentic SDLC** `/agentic-sdlc/` — the method;
  - **Setup** `/setup/` — requirements, install, `/setup` and
    `aria.config.json`, first steps;
  - **Skills** `/skills/` — the skills, agents, hooks and workflows.
- The Skills page is generated from the plugin's own files at build time,
  so it can never list something the plugin does not ship or miss
  something it does.
- Long-form text is written in Markdown, not JSX.

### Non-goals

- Translating the new pages. **English only (owner's decision).** The
  Overview keeps its Brazilian Portuguese and Spanish versions; the other
  pages exist only in English.
- A page per skill. One Skills page with an anchor per entry (my call: the
  descriptions are one paragraph each; a page per skill would be thin).
- Search, a blog, a newsletter, client-side navigation.
- Moving the README's reference material (CLI, configuration keys) to the
  site. The site explains; the README stays the reference and is linked.

### Anti-goals (a failure even if it works)

- The Skills page shows a skill, agent, hook or workflow that the
  repository does not ship, or omits one that it does.
- Any page ships a JavaScript bundle or a request to a third party. The
  only script stays the inline theme script of Revision 1.
- The plugin's root `package.json` gains a dependency.
- The methodology page claims an enforcement the code does not perform.
  Each claim names the hook, command or check that enforces it.

### Approaches considered

- **A. Keep the current React + Vite prerender; add a shared layout and
  write the long pages in Markdown, rendered at build time with `marked`.
  Chosen by the owner.** One new dev dependency in `site/` only; the
  brand, the tests and the deploy carry over.
- **B. Same pipeline, pages written as JSX.** No new dependency, but long
  prose in JSX is awkward to write and review.
- **C. A docs framework (Astro Starlight, VitePress).** Sidebar and search
  for free, but a rewrite of the site, its brand, its three-language
  Overview and its tests, and framework JavaScript in the browser.

### Design

#### Layout

- One `Layout` component wraps every page: the sidebar, the existing
  controls (language and theme), the main column and the footer of
  Revision 1.
- **Sidebar** (wide screens): the ARIA mark and wordmark, then the four
  pages in order. The current page has `aria-current="page"`. Under the
  current page, its `##` headings are listed as anchors (the AI Hero
  "Overview, 1, 2, 3…" pattern).
- **Narrow screens:** the sidebar becomes a block at the top of the page
  with the four links in a row; the heading anchors are hidden. No
  JavaScript: CSS only.
- **Page head** (every page but Overview): a small mono label ("Guide",
  "Reference"), the page title, a one-line lede, and an "Edit on GitHub"
  link to the page's source.
- Brand unchanged: Midnight, Snow, Violet, Inter and JetBrains Mono with
  system fallbacks, both themes, modest headings, no decoration.

#### Pages

**Overview `/`** (and `/pt-br/`, `/es/`, translated as today)

1. Signature (unchanged).
2. **Why ARIA** — from the README's "Why another skills pack": skill packs
   teach an agent how to work; ARIA also enforces the process with code
   (the five bullets).
3. **How it was made** — extracted from the orchestrator that runs
   bernardo-pet, validated on six real specs, and since then built with
   itself: each spec in `docs/specs/` ran through ARIA's own plan,
   approval and acceptance. Links to the plan and the validation reports.
4. How it works — the five steps, unchanged.
5. **Cards** — a grid of three numbered cards (01 Agentic SDLC, 02 Setup,
   03 Skills), each with a one-line summary, linking to the page.
6. Install — only the two commands and "Full setup →" to `/setup/`.
7. Releases (unchanged).

Sections 2, 3 and 5 are new locale strings in all three languages (they
are short; the long text lives on the English pages).

**Agentic SDLC `/agentic-sdlc/`** — `site/content/agentic-sdlc.md`:

- The problem: an agent that says "done" is a claim, not evidence; a
  process written only as advice is skipped under pressure.
- The lifecycle, intent → spec → plan → owner approval → dispatch →
  evidence-based acceptance → review → pull request, with merge and deploy
  outside ARIA's authority. Drawn as a static diagram (inline SVG or
  HTML/CSS, no script).
- The principles, each with what enforces it:
  - specs with numbered EARS acceptance criteria and owned tasks
    (`spec`, `aria validate`);
  - approval by a human click bound to the plan digest, never typed text
    (`question-hook`, `prompt-hook`, the run controller's approval step);
  - territory: each agent writes only its paths (`tool-guard`);
  - acceptance on the observed change, not the agent's report
    (`aria run accept`);
  - the cheapest model that does the step well (`model-policy`,
    `aria validate contracts`);
  - gates before push (`push-gate`, `aria gate`);
  - every closed run feeds a retro that proposes new checks (`retro`).
- Each principle links to its entries on the Skills page.

**Setup `/setup/`** — `site/content/setup.md` plus generated parts:

- Requirements (Claude Code, Node.js 24, git, `gh`).
- Install: the two commands, pinned to the latest release as today
  (generated, the same `installCommands` function).
- `/aria-orchestrator:setup`: what it proposes, that it writes
  `aria.config.json` only after the owner confirms, and a short annotated
  example of the file. Link to the README's Configuration section for
  every key.
- First steps: setup → spec → orchestrate, and `/help`.
- What enforcement needs: Claude Code hooks; other agents reading
  `AGENTS.md` get the skills as guidance only.

**Skills `/skills/`** — a short intro from `site/content/skills.md`, then
four generated sections:

- **Skills**, grouped exactly as `skills/help/SKILL.md` groups them
  (Start, Review, Engineering, Help), in its order. Each entry: the slash
  command, the help line as a summary, the `description` from the skill's
  frontmatter, its effort, and a link to its `SKILL.md` on GitHub.
- **Agents**, from `agents/*.md`: name, model and effort, description,
  read-only or not (from `tools`), link to the file.
- **Hooks**, from `hooks/hooks.json`: each script with the events and
  matchers it runs on. The one-line "Does" text for each script is written
  in `site/content/hooks.json` (hooks.json carries no description); see
  Tests for how it is kept complete.
- **Workflows**, from `workflows/*.js`: `meta.name` and
  `meta.description`, read by a pattern match on the source (the scripts
  are not importable outside the workflow runtime).

#### Data and build

- `site/src/plugin.mjs` (build time, Node) reads the files above. The
  frontmatter parser handles what the repository uses (`key: value` and
  folded `key: >` blocks); a YAML dependency is the builder's call.
- The build **fails** when a skill directory has no `description`, a skill
  is missing from the help groups or the help names one that does not
  exist, an agent lacks `description` or `model`, a hook script has no
  "Does" text, or a workflow has no `meta.description`.
- `site/src/content.mjs` renders `site/content/*.md` with `marked` (pinned
  exact version, dev dependency of `site/`). Headings get stable ids for
  the sidebar anchors. Raw HTML in the Markdown is allowed (the content is
  the project's own) but the dist test still forbids any `<script>` beyond
  the theme script.
- `scripts/build.mjs` writes `index.html` for `/`, `/pt-br/`, `/es/`,
  `/agentic-sdlc/`, `/setup/` and `/skills/`.
- Each page has its own `<title>` ("Skills — ARIA"), description,
  canonical URL and Open Graph tags. Only the Overview carries the
  `hreflang` alternates; the English-only pages declare `lang="en-US"`.
- The language switcher stays on every page; on an English-only page, PT
  and ES lead to the translated Overview.
- The sidebar labels are locale strings; on the translated Overview they
  read in that language and the three English-only links say so
  ("Skills (English)", "Skills (inglés)").

#### Deploy

- `site.yml` and the CI job also trigger on `skills/**`, `agents/**`,
  `hooks/**` and `workflows/**`, since the Skills page reads them. Without
  this, a new skill would not reach the site until an unrelated change.
- The Worker is unchanged; the static assets serve `/setup/` from
  `setup/index.html`.

#### Tests (`site/`)

- Every page exists in `dist/`, has the sidebar with all four links and
  exactly one `aria-current="page"`.
- The Skills page lists every directory in `skills/`, every file in
  `agents/`, every script in `hooks/hooks.json` and every file in
  `workflows/`, and nothing else (counted from the repository, not from a
  fixture).
- The build fails (tested with fixtures) for each missing-description case
  above.
- `site/content/hooks.json` has an entry for every hook script and no
  extra ones.
- The Markdown pages render their headings with ids, and the sidebar
  anchors match them.
- The existing guarantees still hold on every page: one inline script, no
  `src`, no third-party URL; locale key parity for the Overview strings.

### Calls made in this revision (the owner can change any of them)

- One Skills page with anchors rather than a page per skill.
- Releases stay a section of the Overview rather than a page of their own.
- The Overview keeps a short install block that links to Setup.
- The skill groups come from `skills/help/SKILL.md`, so the help command
  and the site always group skills the same way.
- Hook descriptions live in `site/content/hooks.json`, kept complete by a
  test.
- The new text (Why, How it was made, Agentic SDLC, Setup, Skills intro)
  is drafted by Claude from the README, `docs/plan/` and
  `docs/validation/`; the owner edits it in the pull request before merge.

### Left to the builder

Component split; exact CSS and breakpoint; the diagram's technique; the
frontmatter parser or a YAML dependency; how heading ids are generated.

## Revision 3 — the "ARIA Page Refreshed" layout (2026-12-04)

The owner designed a new home page in Lovable (project "ARIA Page
Refreshed") and asked for the site to match it exactly. Read through the
Lovable MCP (`src/routes/index.tsx`, `src/styles.css`) and translated from
Tailwind to the site's plain CSS.

**Owner's decisions (2026-12-04):**
- The layout applies to the whole site: the Overview is the Lovable page;
  Agentic SDLC, Setup and Skills get the same header, fonts, colours and
  footer, with their section nav inside the page. This replaces Revision 2's
  left sidebar.
- Dark only. The light theme and the theme toggle are removed.
- The Overview stays in English, Brazilian Portuguese and Spanish, with the
  new copy translated and EN/PT/ES in the header.

**Calls made to keep the anti-goals (the owner can change any of them):**
- The Lovable page loads Geist, Geist Mono and Instrument Serif from Google
  Fonts. They are self-hosted under `site/public/fonts/` (Fontsource 5.3.0,
  OFL-1.1, Latin subset), so the browser still makes no third-party request.
- The Copy button works through the one inline script, which now holds only
  the copy handler; without JavaScript the button stays hidden.
- Releases and the footer's latest release come from the GitHub API, as
  before, instead of the dates written into the Lovable page.
- "Since spec 0004, every ARIA change…" became "every ARIA spec": the site,
  release and config pull requests did not go through a run.
- The provenance tile "0 writes outside owned paths" became the number of
  hooks the plugin ships, read from `hooks/hooks.json`: the hooks are
  operational controls, not a sandbox, so the zero was not a claim the code
  proves.
- The brand copy (the name's meaning, "Agentic SDLC Orchestrator" and the
  slogan) stays in English in every locale, and the owner's author line
  stays in the footer.

**Owner's decision (2026-12-04, after the layout shipped):** the display
face changes from Instrument Serif to Playfair Display (400 and 400 italic,
Fontsource 5.3.0, OFL-1.1, Latin subset), chosen from seven serif options.
It is self-hosted like the others; Instrument Serif's files are removed.
