import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
// Built by `npm run build`, which `npm test` runs first (pretest).
import { LOCALES, render } from "../dist-ssr/render.js";

const tokens = { midnight: "#0B1020", snow: "#F8FAFC", violet: "#7C3AED", lavender: "#A78BFA", muted: "#94A3B8" };
const RELEASE = {
	tag: "v0.1.0",
	name: "First release",
	date: "2026-12-01",
	url: "https://github.com/leandroaps/aria-orchestrator/releases/tag/v0.1.0",
	prerelease: false,
};
const page = (options = {}) => render({ locale: "en-US", releases: [], tokens, ...options });
const section = (html, id) => html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))[0];

test("signature copy, in English in every locale", () => {
	for (const { code } of LOCALES) {
		const html = page({ locale: code });
		assert.match(html, /<h1>ARIA<\/h1>/);
		for (const text of ["Agentic SDLC Orchestrator", "Complexity orchestrated.", "Simplicity delivered."]) {
			assert.ok(html.includes(text), `${code}: ${text}`);
		}
	}
});

test("the name's meaning sits right under it, before the descriptor, in every locale", () => {
	for (const { code } of LOCALES) {
		const html = page({ locale: code });
		const name = html.indexOf("<h1>ARIA</h1>");
		const meaning = html.indexOf('<p class="expansion">Agentic Reasoning and Intelligent Automation</p>');
		const descriptor = html.indexOf('<p class="descriptor">');
		assert.ok(name > html.indexOf('class="logo"'), code);
		assert.ok(meaning > name && meaning < descriptor, `${code}: name, then meaning, then descriptor`);
	}
});

test("without a release, install shows unpinned commands and no release line", () => {
	const install = section(page(), "install");
	assert.ok(install.includes("/plugin marketplace add leandroaps/aria-orchestrator\n"));
	assert.ok(install.includes("/plugin install aria-orchestrator@aria"));
	assert.ok(!install.includes("Pinned to"));
	assert.ok(!install.includes("Pre-alpha"));
});

test("with a release, the marketplace command is pinned to its tag", () => {
	const install = section(page({ releases: [RELEASE] }), "install");
	assert.ok(install.includes("/plugin marketplace add leandroaps/aria-orchestrator#v0.1.0"));
	assert.ok(install.includes("Pinned to the latest release, v0.1.0."));
});

test("install lists the requirements and the first steps, in order", () => {
	const install = section(page({ releases: [RELEASE] }), "install");
	assert.ok(install.includes("Requires Claude Code, Node.js 24 and git."));
	const steps = ["/aria-orchestrator:setup", "/aria-orchestrator:spec", "/aria-orchestrator:orchestrate &lt;spec&gt;", "/aria-orchestrator:help"].map((text) =>
		install.indexOf(`<code>${text}</code>`),
	);
	assert.ok(steps.every((index) => index > install.indexOf("<pre>")), "after the commands");
	assert.deepEqual([...steps].sort((x, y) => x - y), steps);
});

test("how it works: five named steps, translated", () => {
	const how = section(page(), "how");
	const names = [...how.matchAll(/<span class="name">([^<]+)<\/span>/g)].map((match) => match[1]);
	assert.deepEqual(names, ["Spec", "Plan", "Approval", "Build", "Review"]);
	assert.ok(section(page({ locale: "pt-BR" }), "how").includes("Aprovação"));
	assert.ok(section(page({ locale: "es-ES" }), "how").includes("Aprobación"));
});

test("the page shows no plan status and no link to the plan", () => {
	const html = page();
	assert.ok(!html.includes('id="status"'));
	assert.ok(!html.includes("docs/plan"));
});

test("how it works comes before install, and install before releases", () => {
	const html = page();
	const order = ['id="how"', 'id="install"', 'id="releases"'].map((id) => html.indexOf(id));
	assert.ok(order.every((index) => index > 0));
	assert.deepEqual([...order].sort((x, y) => x - y), order);
});

test("releases: empty state, rows with a localized date, prerelease label", () => {
	assert.ok(section(page(), "releases").includes("No release yet."));
	const releases = section(page({ releases: [RELEASE, { ...RELEASE, tag: "v0.1.0-rc.1", prerelease: true }] }), "releases");
	assert.ok(releases.includes(`href="${RELEASE.url}"`));
	assert.ok(releases.includes("Dec 1, 2026"));
	assert.ok(releases.includes("pre-release"));
	assert.ok(section(page({ locale: "pt-BR", releases: [RELEASE] }), "releases").includes("1 de dez. de 2026"));
});

test("release text is escaped", () => {
	const html = page({ releases: [{ ...RELEASE, name: "<script>alert(1)</script>" }] });
	assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
	assert.ok(!html.includes("<script>alert(1)"));
});

test("html lang, hreflang alternates and canonical per locale", () => {
	const urls = { "en-US": "https://aria-orchestrator.dev/", "pt-BR": "https://aria-orchestrator.dev/pt-br/", "es-ES": "https://aria-orchestrator.dev/es/" };
	for (const { code } of LOCALES) {
		const html = page({ locale: code });
		assert.match(html, new RegExp(`<html lang="${code}"`));
		assert.ok(html.includes(`<link rel="canonical" href="${urls[code]}"/>`), code);
		assert.ok(html.includes(`<meta property="og:url" content="${urls[code]}"/>`), code);
		for (const [other, url] of Object.entries(urls)) {
			assert.ok(html.includes(`<link rel="alternate" hrefLang="${other}" href="${url}"/>`), `${code} → ${other}`);
		}
		assert.ok(html.includes('<link rel="alternate" hrefLang="x-default" href="https://aria-orchestrator.dev/"/>'));
	}
});

test("controls: language links mark the current page, and the theme button", () => {
	const html = page({ locale: "pt-BR" });
	const controls = html.match(/<nav class="controls"[\s\S]*?<\/nav>/)[0];
	assert.match(controls, /<a href="\/pt-br\/" hrefLang="pt-BR" lang="pt-BR" aria-current="page"[^>]*>PT<\/a>/);
	assert.match(controls, /<a href="\/" hrefLang="en-US" lang="en-US"[^>]*>EN<\/a>/);
	assert.match(controls, /<a href="\/es\/" hrefLang="es-ES" lang="es-ES"[^>]*>ES<\/a>/);
	assert.equal((controls.match(/aria-current/g) ?? []).length, 1);
	assert.match(controls, /<button type="button" id="theme-toggle"[^>]*data-label-light="Tema claro" data-label-dark="Tema escuro"/);
});

test("exactly one inline script, in head, with no src, fetch or URL", () => {
	const html = page();
	const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
	assert.equal(scripts.length, 1);
	assert.equal(scripts[0][1].trim(), "");
	assert.doesNotMatch(scripts[0][2], /fetch|XMLHttpRequest|http/);
	assert.ok(html.indexOf("<script") < html.indexOf("</head>"));
	assert.match(scripts[0][2], /localStorage/);
});

test("no external origin except github.com links and the canonical domain", () => {
	const html = page({ releases: [RELEASE] });
	for (const [, attribute, url] of html.matchAll(/\b(src|href|srcSet|content)="(https?:\/\/[^"]+)"/g)) {
		const host = new URL(url).host;
		if (attribute === "href" && host === "github.com") continue;
		assert.equal(host, "aria-orchestrator.dev", `${attribute}="${url}"`);
	}
	assert.doesNotMatch(html, /fonts\.googleapis|api\.github\.com/);
});

test("footer has the author mark and the locale's text", () => {
	const footer = page({ locale: "es-ES" }).match(/<footer[\s\S]*<\/footer>/)[0];
	assert.match(footer, /<img src="\/author-mark\.png" srcSet="\/author-mark@2x\.png 2x" width="32" height="32" alt="" loading="lazy"/);
	assert.ok(footer.includes("Diseñado y desarrollado con ❤️ por Leandro Aparecido de Siqueira. Todos los derechos reservados."));
	assert.ok(footer.includes('href="https://github.com/leandroaps/aria-orchestrator"'));
});

test("only the logo is preloaded, not the footer image", () => {
	const preloads = [...page().matchAll(/<link rel="preload"[^>]*>/g)].map((match) => match[0]);
	assert.deepEqual(preloads, ['<link rel="preload" as="image" href="/aria-mark.svg"/>']);
});

test("the theme button names the action and has no pressed state", () => {
	// The label already says what a click does ("Dark theme" while light is
	// showing); aria-pressed on top of it would contradict the label.
	const html = page();
	const button = html.match(/<button[^>]*id="theme-toggle"[^>]*>/)[0];
	assert.doesNotMatch(button, /aria-pressed/);
	assert.doesNotMatch(html.match(/<script>([\s\S]*?)<\/script>/)[1], /aria-pressed/);
});

// On a phone <main> spans the width and was painted over the absolutely
// positioned controls, so a click on the theme button or a language link
// landed on <main>.
test("the language and theme controls stack above main", () => {
	const css = readFileSync(join(import.meta.dirname, "..", "src", "styles.css"), "utf8");
	const controls = css.match(/\n\.controls \{[^}]*\}/)[0];
	assert.match(controls, /position: absolute;/);
	assert.match(controls, /z-index: [1-9]\d*;/);
});
