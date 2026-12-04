// What the plugin ships, read from the repository at build time: skills
// (grouped as the help skill groups them), agents, hooks and workflows.
// Runs in Node; nothing reaches the browser. Every entry comes from the
// plugin's own files, so the Skills page cannot drift from them.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const read = (path) => readFileSync(path, "utf8");

// The subset of YAML frontmatter the repository uses: `key: value`,
// folded `key: >` blocks and `key:` followed by `- item` lists.
export function parseFrontmatter(text) {
	const match = /^---\n([\s\S]*?)\n---/.exec(text);
	if (!match) return {};
	const data = {};
	const lines = match[1].split("\n");
	for (let i = 0; i < lines.length; i++) {
		const line = /^([\w-]+):\s*(.*)$/.exec(lines[i]);
		if (!line) continue;
		const [, key, value] = line;
		if (value === ">" || value === "|" || value === "") {
			const block = [];
			while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) block.push(lines[++i].trim());
			data[key] = block.length && block[0].startsWith("- ")
				? block.map((item) => item.replace(/^- /, ""))
				: block.join(" ").trim();
		} else {
			data[key] = value.trim();
		}
	}
	return data;
}

// The slash-command groups of skills/help/SKILL.md, in its order:
// [{ name: "Start", items: [{ skill, summary }] }].
export function parseHelpGroups(text) {
	const start = text.indexOf("## 1.");
	const end = text.indexOf("## 2.");
	const part = text.slice(start, end);
	const groups = [];
	for (const line of part.split("\n")) {
		const heading = /^## (?!\d)(.+)$/.exec(line);
		if (heading) groups.push({ name: heading[1].trim(), items: [] });
		const item = /^- `\/aria-orchestrator:([\w-]+)` - (.+)$/.exec(line);
		if (item && groups.length) groups.at(-1).items.push({ skill: item[1], summary: item[2].trim() });
	}
	return groups;
}

function fail(message) {
	throw new Error(`site build: ${message}`);
}

export function loadSkills(root) {
	const dir = join(root, "skills");
	const names = readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, "SKILL.md")))
		.map((entry) => entry.name);
	const skills = new Map();
	for (const name of names) {
		const meta = parseFrontmatter(read(join(dir, name, "SKILL.md")));
		if (!meta.description) fail(`skills/${name}/SKILL.md has no description`);
		skills.set(name, { name, description: meta.description, effort: meta.effort || null });
	}
	const groups = parseHelpGroups(read(join(dir, "help", "SKILL.md")));
	const listed = new Set();
	const grouped = groups.map(({ name, items }) => ({
		name,
		skills: items.map(({ skill, summary }) => {
			if (!skills.has(skill)) fail(`the help skill lists "${skill}", which is not in skills/`);
			listed.add(skill);
			return { ...skills.get(skill), summary };
		}),
	}));
	const unlisted = names.filter((name) => !listed.has(name));
	if (unlisted.length) fail(`skills missing from the help groups: ${unlisted.join(", ")}`);
	return grouped;
}

const WRITE_TOOLS = /\b(Write|Edit|MultiEdit|NotebookEdit)\b/;

export function loadAgents(root) {
	const dir = join(root, "agents");
	return readdirSync(dir)
		.filter((file) => file.endsWith(".md"))
		.sort()
		.map((file) => {
			const meta = parseFrontmatter(read(join(dir, file)));
			if (!meta.description) fail(`agents/${file} has no description`);
			if (!meta.model) fail(`agents/${file} has no model`);
			const tools = Array.isArray(meta.tools) ? meta.tools.join(", ") : meta.tools || "";
			return {
				name: meta.name || file.replace(/\.md$/, ""),
				file,
				description: meta.description,
				model: meta.model,
				effort: meta.effort || null,
				readOnly: !WRITE_TOOLS.test(tools),
			};
		});
}

// One entry per hook script, with every event (and matcher) it runs on.
export function loadHooks(root, descriptions) {
	const { hooks } = JSON.parse(read(join(root, "hooks", "hooks.json")));
	const scripts = new Map();
	for (const [event, entries] of Object.entries(hooks)) {
		for (const { matcher, hooks: commands } of entries) {
			for (const { command } of commands) {
				const script = /hooks\/([\w-]+\.mjs)/.exec(command)?.[1];
				if (!script) continue;
				if (!scripts.has(script)) scripts.set(script, { script, on: [] });
				scripts.get(script).on.push(matcher ? `${event} · ${matcher}` : event);
			}
		}
	}
	const extra = Object.keys(descriptions).filter((script) => !scripts.has(script));
	if (extra.length) fail(`content/hooks.json describes hooks that hooks.json does not run: ${extra.join(", ")}`);
	return [...scripts.values()].map((hook) => {
		const does = descriptions[hook.script];
		if (!does) fail(`content/hooks.json has no description for ${hook.script}`);
		return { ...hook, does };
	});
}

// The workflow scripts only run inside the workflow runtime, so their
// meta is read from the source rather than imported.
export function loadWorkflows(root) {
	const dir = join(root, "workflows");
	return readdirSync(dir)
		.filter((file) => file.endsWith(".js"))
		.sort()
		.map((file) => {
			const source = read(join(dir, file));
			const name = /\bname:\s*"([^"]+)"/.exec(source)?.[1];
			const description = /\bdescription:\s*"((?:[^"\\]|\\.)+)"/.exec(source)?.[1];
			if (!name || !description) fail(`workflows/${file} has no meta.name or meta.description`);
			return { name, file, description };
		});
}

export function loadPlugin(root, hookDescriptions) {
	return {
		groups: loadSkills(root),
		agents: loadAgents(root),
		hooks: loadHooks(root, hookDescriptions),
		workflows: loadWorkflows(root),
	};
}
