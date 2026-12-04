// The long-form pages, written in Markdown under site/content/ and turned
// into HTML at build time. Each `##` heading gets a stable id, and the
// list of them feeds the sidebar's anchors.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";

export function slugify(text) {
	return text
		.toLowerCase()
		.replace(/<[^>]+>/g, "")
		.replace(/&[a-z#0-9]+;/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

// Markdown → { html, headings: [{ id, text }] } for the `##` headings.
export function renderMarkdown(markdown) {
	const headings = [];
	const html = marked
		.parse(markdown, { async: false })
		.replace(/<h([23])>(.*?)<\/h\1>/g, (_, level, inner) => {
			const text = inner.replace(/<[^>]+>/g, "");
			const id = slugify(text);
			if (level === "2") headings.push({ id, text });
			return `<h${level} id="${id}">${inner}</h${level}>`;
		});
	return { html, headings };
}

export function loadContent(dir, name) {
	return renderMarkdown(readFileSync(join(dir, `${name}.md`), "utf8"));
}
