// `aria usage`: the tokens a run's branch spent, read from Claude Code's
// session logs and counted per skill, agent and workflow (spec 0013).
//
// The logs hold the owner's conversations. A parsed line is read for a few
// named fields and dropped; nothing else leaves this module: no message
// content, no parser message, no part of a line (R3.5). The module imports
// only `node:` modules, makes no network call and writes no file.

import { closeSync, constants, lstatSync, openSync, readSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, relative, sep } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { escapeControl, unicodeEscape } from "./terminal-text.mjs";

const OPEN_FLAGS = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0);

const FIELDS = [
	["input", "input_tokens"],
	["cache_write", "cache_creation_input_tokens"],
	["cache_read", "cache_read_input_tokens"],
	["output", "output_tokens"],
];
const COLUMNS = ["input", "cache_write", "cache_read", "output", "total", "messages"];

// The Unicode line and paragraph separators, which escapeControl leaves alone.
const LINE_SEPARATORS = new RegExp(`[${String.fromCharCode(0x2028, 0x2029)}]`, "g");

export class UsageFormatError extends Error {
	constructor(message) {
		super(message);
		this.name = "UsageFormatError";
	}
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// `<claude-config>/projects/<slug>`: the slug is the repository root with every
// character outside [A-Za-z0-9] replaced by `-`.
export function sessionsDir(root, env = process.env) {
	const config = env.CLAUDE_CONFIG_DIR || join(env.HOME || homedir(), ".claude");
	return join(config, "projects", String(root).replace(/[^A-Za-z0-9]/g, "-"));
}

function entriesOf(dir) {
	try {
		return readdirSync(dir, { withFileTypes: true }).sort(byName);
	} catch {
		return [];
	}
}

// A symbolic link is neither a file nor a directory here (R1.9).
function kindOf(path) {
	try {
		const stat = lstatSync(path);
		if (stat.isSymbolicLink()) return null;
		return stat.isFile() ? "file" : stat.isDirectory() ? "dir" : null;
	} catch {
		return null;
	}
}

// True when every component of `path` below `dir` exists and none is a
// symbolic link. `dir` itself is not checked (R1.2, R1.4).
function insideWithoutLinks(dir, path) {
	const parts = relative(dir, path).split(sep);
	if (parts[0] === ".." || parts.includes("")) return false;
	let current = dir;
	for (const part of parts) {
		current = join(current, part);
		try {
			if (lstatSync(current).isSymbolicLink()) return false;
		} catch {
			return false;
		}
	}
	return true;
}

// The main-session files, and the agent files under `<session>/subagents/`.
export function logFiles(dir) {
	const files = [];
	for (const entry of entriesOf(dir)) {
		const path = join(dir, entry.name);
		const kind = kindOf(path);
		if (kind === "file" && entry.name.endsWith(".jsonl")) {
			files.push({ kind: "main", dir, path, name: entry.name, session: entry.name.slice(0, -".jsonl".length) });
		} else if (kind === "dir") {
			const subagents = join(path, "subagents");
			if (kindOf(subagents) === "dir") walkAgents(dir, entry.name, subagents, [], files);
		}
	}
	return files;
}

function walkAgents(dir, session, current, trail, files) {
	for (const entry of entriesOf(current)) {
		const path = join(current, entry.name);
		const kind = kindOf(path);
		if (kind === "dir") {
			walkAgents(dir, session, path, [...trail, entry.name], files);
		} else if (kind === "file" && /^agent-.+\.jsonl$/.test(entry.name)) {
			const metaPath = join(current, `${entry.name.slice(0, -".jsonl".length)}.meta.json`);
			const workflow = trail[0] === "workflows" && trail.length >= 2;
			files.push({
				kind: workflow ? "workflow" : "agent",
				dir,
				path,
				name: relative(dir, path),
				session,
				metaPath,
				workflowPath: workflow ? join(dir, session, "workflows", `${trail[1]}.json`) : null,
			});
		}
	}
}

// Lines of a file, one at a time, without following a link at open time.
function* lines(path) {
	const fd = openSync(path, OPEN_FLAGS);
	try {
		const decoder = new StringDecoder("utf8");
		const buffer = Buffer.allocUnsafe(64 * 1024);
		let rest = "";
		for (;;) {
			const count = readSync(fd, buffer, 0, buffer.length, null);
			if (count === 0) break;
			rest += decoder.write(buffer.subarray(0, count));
			let at = rest.indexOf("\n");
			while (at !== -1) {
				yield rest.slice(0, at);
				rest = rest.slice(at + 1);
				at = rest.indexOf("\n");
			}
		}
		rest += decoder.end();
		if (rest !== "") yield rest;
	} finally {
		closeSync(fd);
	}
}

// One name out of a `.meta.json` or workflow file: a non-empty string, else
// `unknown` and a warning that names the file only.
function readName(dir, path, key, label, warnings) {
	let name;
	if (insideWithoutLinks(dir, path) && kindOf(path) === "file") {
		try {
			const fd = openSync(path, OPEN_FLAGS);
			try {
				const chunks = [];
				const buffer = Buffer.allocUnsafe(64 * 1024);
				for (let count = readSync(fd, buffer, 0, buffer.length, null); count > 0; count = readSync(fd, buffer, 0, buffer.length, null))
					chunks.push(Buffer.from(buffer.subarray(0, count)));
				const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
				if (value && typeof value === "object" && typeof value[key] === "string" && value[key] !== "") name = value[key];
			} finally {
				closeSync(fd);
			}
		} catch {
			// The reason is discarded: it could quote the file (R3.5).
		}
	}
	if (name === undefined) {
		warnings.push(`${label} missing, unreadable or without a name: unknown used`);
		return "unknown";
	}
	return name;
}

function validCount(value) {
	return Number.isSafeInteger(value) && value >= 0;
}

// The files a warning names, relative to the sessions directory.
function metaLabel(file) {
	return `${file.name.slice(0, -".jsonl".length)}.meta.json`;
}

function workflowLabel(file) {
	return join(file.session, "workflows", basename(file.workflowPath));
}

// Reads every file once. `branch` selects the lines (R1.2); a message id is
// counted once across all files (R1.3).
export function collectUsage(files, { branch }) {
	const rows = new Map();
	const seen = new Set();
	const sessions = new Set();
	const skipped = {};
	const warnings = [];
	const cache = new Map();
	const nameOf = (dir, path, key, label) => {
		if (!cache.has(path)) cache.set(path, readName(dir, path, key, label, warnings));
		return cache.get(path);
	};

	for (const file of files) {
		let counted = 0;
		let bad = 0;
		let attribution; // resolved once per file, when it first counts a message
		let number = 0;
		for (const text of lines(file.path)) {
			number += 1;
			if (text.trim() === "") continue;
			let line;
			try {
				line = JSON.parse(text);
			} catch {
				bad += 1;
				continue;
			}
			if (!line || typeof line !== "object") continue;
			if (line.type !== "assistant" || line.gitBranch !== branch) continue;

			const message = line.message;
			const usage = message && typeof message === "object" ? message.usage : undefined;
			const id = message && typeof message === "object" ? message.id : undefined;
			if (typeof id !== "string" || id === "" || !usage || typeof usage !== "object" || FIELDS.some(([, field]) => !validCount(usage[field]))) {
				throw new UsageFormatError(`${file.name}: line ${number}: a counted message has no valid id or usage`);
			}
			const counts = FIELDS.map(([, field]) => usage[field]);
			const skill = typeof line.attributionSkill === "string" ? line.attributionSkill : "";
			counted += 1;
			if (seen.has(id)) continue;
			seen.add(id);

			let name;
			if (file.kind === "main") {
				name = skill !== "" ? `skill ${skill}` : "conversation";
			} else {
				attribution ??=
					file.kind === "agent"
						? `agent ${nameOf(file.dir, file.metaPath, "agentType", metaLabel(file))}`
						: `workflow ${nameOf(file.dir, file.workflowPath, "workflowName", workflowLabel(file))} / ${nameOf(file.dir, file.metaPath, "agentType", metaLabel(file))}`;
				name = attribution;
			}
			let row = rows.get(name);
			if (!row) {
				row = { name, input: 0, cache_write: 0, cache_read: 0, output: 0, total: 0, messages: 0 };
				rows.set(name, row);
			}
			FIELDS.forEach(([column], index) => {
				row[column] += counts[index];
				row.total += counts[index];
			});
			row.messages += 1;
		}
		if (counted > 0) {
			sessions.add(file.session);
			if (bad > 0) skipped[file.name] = bad;
		}
	}

	const sorted = [...rows.values()].sort((a, b) => b.total - a.total || byName(a, b));
	const totals = Object.fromEntries(COLUMNS.map((column) => [column, 0]));
	for (const row of sorted) for (const column of COLUMNS) totals[column] += row[column];
	return { rows: sorted, totals, sessions: [...sessions].sort(), skipped, warnings };
}

// R3.7: control characters first, then what would break a table cell.
export function tableName(name) {
	// Backslashes first, so the \uXXXX escapes added below are not doubled.
	return escapeControl(String(name).replace(/\\/g, "\\\\"))
		.replace(LINE_SEPARATORS, unicodeEscape)
		.replace(/\|/g, "\\|");
}

const number = (value) => value.toLocaleString("en-US");

// R2.1-R2.3: a code span turns off every Markdown trigger in the name.
export function codeSpan(text) {
	const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
	const fence = "`".repeat(longest + 1);
	const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
	return `${fence}${pad}${text}${pad}${fence}`;
}

// The table only: stdout of `aria usage` is meant for a pull request (R3.4).
export function renderTable(result) {
	const cell = (label, row) => `| ${[label, ...COLUMNS.map((column) => number(row[column]))].join(" | ")} |`;
	return [
		"| name | input | cache write | cache read | output | total | messages |",
		"|---|---:|---:|---:|---:|---:|---:|",
		...result.rows.map((row) => cell(codeSpan(tableName(row.name)), row)),
		cell("Total", result.totals),
	].join("\n");
}

// The Skipped lines and Warnings lists, for stderr; "" when both are empty.
export function renderNotes(result) {
	const output = [];
	const skipped = Object.entries(result.skipped ?? {});
	if (skipped.length > 0) {
		output.push("Skipped lines (not JSON):");
		for (const [file, count] of skipped) output.push(`- ${escapeControl(file)}: ${count}`);
	}
	if ((result.warnings ?? []).length > 0) {
		if (output.length > 0) output.push("");
		output.push("Warnings:");
		for (const warning of result.warnings) output.push(`- ${escapeControl(warning)}`);
	}
	return output.join("\n");
}
