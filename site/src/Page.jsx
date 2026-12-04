// The site's pages. Rendered to static HTML at build time; no React code
// reaches the browser.

const REPO = "https://github.com/leandroaps/aria-orchestrator";
const MARKETPLACE = "leandroaps/aria-orchestrator";

// The pages, in sidebar order. Only the Overview is translated; the others
// are English only.
export const PAGES = [
	{ id: "overview", nav: "overview" },
	{
		id: "agentic-sdlc",
		path: "/agentic-sdlc/",
		nav: "agenticSdlc",
		kicker: "Guide",
		title: "Agentic SDLC",
		lede: "How ARIA takes a change from intent to pull request, and what enforces each step.",
		source: "site/content/agentic-sdlc.md",
	},
	{
		id: "setup",
		path: "/setup/",
		nav: "setup",
		kicker: "Guide",
		title: "Setup",
		lede: "Install the plugin, configure your repository and run your first spec.",
		source: "site/content/setup.md",
	},
	{
		id: "skills",
		path: "/skills/",
		nav: "skills",
		kicker: "Reference",
		title: "Skills, agents and hooks",
		lede: "Everything the plugin ships, read from its own files when this site was built.",
		source: "site/content/skills.md",
	},
];

// Pinned to the latest release when the build could read one, so an install
// never follows unreleased work on main.
export function installCommands(latest) {
	return [
		`/plugin marketplace add ${MARKETPLACE}${latest ? `#${latest.tag}` : ""}`,
		"/plugin install aria-orchestrator@aria",
	];
}

const escapeHtml = (text) =>
	text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function formatDate(date, locale) {
	return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
		new Date(`${date}T00:00:00Z`),
	);
}

function Controls({ locale, locales, t, english }) {
	return (
		<nav className="controls" aria-label={t.controls.language}>
			<ul className="languages">
				{locales.map(({ code, path, short, name }) => (
					<li key={code}>
						<a
							href={path}
							hrefLang={code}
							lang={code}
							aria-current={!english && code === locale ? "page" : undefined}
							title={name}
						>
							{short}
						</a>
					</li>
				))}
			</ul>
			<button
				type="button"
				id="theme-toggle"
				data-label-light={t.controls.themeToLight}
				data-label-dark={t.controls.themeToDark}
			>
				{t.controls.themeToLight}
			</button>
		</nav>
	);
}

function Sidebar({ page, overviewPath, headings, t, english }) {
	return (
		<aside className="sidebar">
			<a className="brand" href={overviewPath}>
				<img src="/aria-mark.svg" width="28" height="25" alt="" />
				<span>ARIA</span>
			</a>
			<nav aria-label={t.nav.label}>
				<p className="nav-label">{t.nav.label}</p>
				<ul className="pages">
					{PAGES.map((entry) => {
						const current = entry.id === page.id;
						const href = entry.path || overviewPath;
						return (
							<li key={entry.id}>
								<a href={href} aria-current={current ? "page" : undefined}>
									{t.nav[entry.nav]}
									{entry.path && !english ? <span className="lang-note">{t.nav.english}</span> : null}
								</a>
								{current && headings.length ? (
									<ol className="anchors" aria-label={t.nav.onThisPage}>
										{headings.map(({ id, text }) => (
											<li key={id}>
												<a href={`#${id}`}>{text}</a>
											</li>
										))}
									</ol>
								) : null}
							</li>
						);
					})}
				</ul>
			</nav>
		</aside>
	);
}

function Signature() {
	return (
		<header className="hero">
			<img className="logo" src="/aria-mark.svg" width="480" height="432" alt="ARIA — Agentic SDLC Orchestrator" />
			<div className="signature">
				<h1>ARIA</h1>
				<p className="expansion">Agentic Reasoning and Intelligent Automation</p>
				<p className="descriptor">Agentic SDLC Orchestrator</p>
				<p className="slogan">Complexity orchestrated.</p>
				<p className="slogan">Simplicity delivered.</p>
			</div>
		</header>
	);
}

function Why({ t }) {
	return (
		<section id="why" aria-labelledby="why-title">
			<h2 id="why-title">{t.why.title}</h2>
			<p>{t.why.text}</p>
			<ul className="points">
				{t.why.points.map((point) => (
					<li key={point}>{point}</li>
				))}
			</ul>
		</section>
	);
}

function Made({ t }) {
	return (
		<section id="made" aria-labelledby="made-title">
			<h2 id="made-title">{t.made.title}</h2>
			<p>{t.made.text}</p>
			<ul className="inline-links">
				<li>
					<a href={`${REPO}/blob/main/docs/validation/0001.md`}>{t.made.validation}</a>
				</li>
			</ul>
		</section>
	);
}

function HowItWorks({ t }) {
	return (
		<section id="how" aria-labelledby="how-title">
			<h2 id="how-title">{t.how.title}</h2>
			<ol className="steps">
				{t.how.steps.map(({ name, text }) => (
					<li key={name}>
						<span className="name">{name}</span>
						<span className="text">{text}</span>
					</li>
				))}
			</ol>
		</section>
	);
}

function Cards({ t }) {
	const targets = PAGES.filter((entry) => entry.path);
	return (
		<section id="deeper" aria-labelledby="deeper-title">
			<h2 id="deeper-title" className="kicker">
				{t.cards.title}
			</h2>
			<ul className="cards">
				{t.cards.items.map(({ title, text }, index) => (
					<li key={title}>
						<a href={targets[index].path}>
							<span className="number">{String(index + 1).padStart(2, "0")}</span>
							<span className="card-title">{title}</span>
							<span className="card-text">{text}</span>
						</a>
					</li>
				))}
			</ul>
		</section>
	);
}

function Install({ releases, t }) {
	const latest = releases[0];
	return (
		<section id="install" aria-labelledby="install-title">
			<h2 id="install-title">{t.install.title}</h2>
			<p>{t.install.intro}</p>
			<pre>
				<code>{installCommands(latest).join("\n")}</code>
			</pre>
			{latest ? <p className="note">{t.install.latest.replace("{tag}", latest.tag)}</p> : null}
			<p>
				<a href="/setup/">{t.install.fullSetup} →</a>
			</p>
		</section>
	);
}

function Releases({ releases, locale, t }) {
	return (
		<section id="releases" aria-labelledby="releases-title">
			<h2 id="releases-title">{t.releases.title}</h2>
			{releases.length === 0 ? (
				<p className="note">{t.releases.empty}</p>
			) : (
				<ul className="releases">
					{releases.map((release) => (
						<li key={release.tag}>
							<a className="tag" href={release.url}>
								{release.tag}
							</a>
							<span className="name">
								{release.name}
								{release.prerelease ? <span className="label"> · {t.releases.prerelease}</span> : null}
							</span>
							<time className="date" dateTime={release.date}>
								{formatDate(release.date, locale)}
							</time>
						</li>
					))}
				</ul>
			)}
			<p>
				<a href={`${REPO}/releases`}>{t.releases.all}</a>
			</p>
		</section>
	);
}

export function overviewHeadings(t) {
	return [
		{ id: "why", text: t.why.title },
		{ id: "made", text: t.made.title },
		{ id: "how", text: t.how.title },
		{ id: "install", text: t.install.title },
		{ id: "releases", text: t.releases.title },
	];
}

function Overview({ locale, t, releases }) {
	return (
		<>
			<Signature />
			<Why t={t} />
			<Made t={t} />
			<HowItWorks t={t} />
			<Cards t={t} />
			<Install releases={releases} t={t} />
			<Releases releases={releases} locale={locale} t={t} />
		</>
	);
}

function PageHead({ page }) {
	return (
		<header className="page-head">
			<p className="kicker">{page.kicker}</p>
			<h1>{page.title}</h1>
			<p className="lede">{page.lede}</p>
			<p className="edit">
				<a href={`${REPO}/blob/main/${page.source}`}>Edit on GitHub</a>
			</p>
		</header>
	);
}

function Prose({ html }) {
	return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

function installHtml(releases) {
	const latest = releases[0];
	const note = latest ? `<p class="note">Pinned to the latest release, ${escapeHtml(latest.tag)}.</p>` : "";
	return `<pre><code>${escapeHtml(installCommands(latest).join("\n"))}</code></pre>${note}`;
}

// Text with `code` spans, as the plugin's descriptions write it.
function Inline({ text, capitalize }) {
	const value = capitalize ? text.charAt(0).toUpperCase() + text.slice(1) : text;
	return value.split(/`([^`]+)`/).map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part));
}

function Meta({ items }) {
	return (
		<ul className="meta">
			{items.filter(Boolean).map((item) => (
				<li key={item}>{item}</li>
			))}
		</ul>
	);
}

export const SKILLS_HEADINGS = [
	{ id: "skills-list", text: "Skills" },
	{ id: "agents", text: "Agents" },
	{ id: "hooks", text: "Hooks" },
	{ id: "workflows", text: "Workflows" },
];

function SkillsReference({ plugin }) {
	const { groups, agents, hooks, workflows } = plugin;
	return (
		<>
			<section id="skills-list" aria-labelledby="skills-list-title">
				<h2 id="skills-list-title">Skills</h2>
				<p className="note">
					Grouped as <code>/aria-orchestrator:help</code> groups them. Each one is a slash command.
				</p>
				{groups.map((group) => (
					<div key={group.name} className="group">
						<h3>{group.name}</h3>
						<ul className="entries">
							{group.skills.map((skill) => (
								<li key={skill.name} id={skill.name} className="entry">
									<p className="entry-name">
										<code>/aria-orchestrator:{skill.name}</code>
									</p>
									<p className="entry-summary"><Inline text={skill.summary} capitalize /></p>
									<p className="entry-text"><Inline text={skill.description} /></p>
									<Meta
										items={[
											skill.effort && `Effort: ${skill.effort}`,
										]}
									/>
									<a className="entry-source" href={`${REPO}/blob/main/skills/${skill.name}/SKILL.md`}>
										SKILL.md
									</a>
								</li>
							))}
						</ul>
					</div>
				))}
			</section>
			<section id="agents" aria-labelledby="agents-title">
				<h2 id="agents-title">Agents</h2>
				<p className="note">
					ARIA's core roles. Your project's own agents (<code>backend</code>, <code>frontend</code>…) live in its{" "}
					<code>.claude/agents/</code>.
				</p>
				<ul className="entries">
					{agents.map((agent) => (
						<li key={agent.name} id={`agent-${agent.name}`} className="entry">
							<p className="entry-name">
								<code>{agent.name}</code>
							</p>
							<p className="entry-text"><Inline text={agent.description} /></p>
							<Meta
								items={[
									`Model: ${agent.model}`,
									agent.effort && `Effort: ${agent.effort}`,
									agent.readOnly ? "Read-only" : "Writes its own paths",
								]}
							/>
							<a className="entry-source" href={`${REPO}/blob/main/agents/${agent.file}`}>
								{agent.file}
							</a>
						</li>
					))}
				</ul>
			</section>
			<section id="hooks" aria-labelledby="hooks-title">
				<h2 id="hooks-title">Hooks</h2>
				<p className="note">
					The guards Claude Code runs around every tool call. They are operational controls, not a sandbox:
					acceptance still compares the real change.
				</p>
				<ul className="entries">
					{hooks.map((hook) => (
						<li key={hook.script} id={hook.script.replace(/\.mjs$/, "")} className="entry">
							<p className="entry-name">
								<code>{hook.script}</code>
							</p>
							<p className="entry-text">{hook.does}</p>
							<Meta items={hook.on.map((on) => `On ${on}`)} />
							<a className="entry-source" href={`${REPO}/blob/main/hooks/${hook.script}`}>
								{hook.script}
							</a>
						</li>
					))}
				</ul>
			</section>
			<section id="workflows" aria-labelledby="workflows-title">
				<h2 id="workflows-title">Workflows</h2>
				<p className="note">Scripts that sequence agents around the run controller.</p>
				<ul className="entries">
					{workflows.map((workflow) => (
						<li key={workflow.name} id={workflow.name} className="entry">
							<p className="entry-name">
								<code>/aria-orchestrator:{workflow.name}</code>
							</p>
							<p className="entry-text"><Inline text={workflow.description} /></p>
							<a className="entry-source" href={`${REPO}/blob/main/workflows/${workflow.file}`}>
								{workflow.file}
							</a>
						</li>
					))}
				</ul>
			</section>
		</>
	);
}

function Footer({ t }) {
	return (
		<footer>
			<ul className="footer-links">
				<li>
					<a href={REPO}>{t.footer.repository}</a>
				</li>
				<li>
					<a href={`${REPO}/blob/main/LICENSE`}>{t.footer.license}</a>
				</li>
			</ul>
			<p className="author">
				<img src="/author-mark.png" srcSet="/author-mark@2x.png 2x" width="32" height="32" alt="" loading="lazy" />
				<span>{t.footer.author}</span>
			</p>
		</footer>
	);
}

// headings: the `##` anchors of the current page, for the sidebar.
export function Page({ page = PAGES[0], locale, locales, t, releases, content, plugin, headings, overviewPath = "/" }) {
	const english = page.id !== "overview";
	let body;
	if (page.id === "overview") body = <Overview locale={locale} t={t} releases={releases} />;
	else if (page.id === "skills")
		body = (
			<>
				<PageHead page={page} />
				<Prose html={content.html} />
				<SkillsReference plugin={plugin} />
			</>
		);
	else
		body = (
			<>
				<PageHead page={page} />
				<Prose html={content.html.replace("<!-- install -->", installHtml(releases))} />
			</>
		);
	return (
		<div className="shell">
			<Sidebar page={page} overviewPath={overviewPath} headings={headings} t={t} english={english || locale === "en-US"} />
			<div className="column">
				<Controls locale={locale} locales={locales} t={t} english={english} />
				<main className={english ? "doc" : "home"}>{body}</main>
				<Footer t={t} />
			</div>
		</div>
	);
}
