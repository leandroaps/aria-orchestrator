// `aria init`: a proposed config inferred from the repository, and the safe
// write of that config. Spec 0005.
//
// `inferConfig` reads the repository and decides, the same way every time.
// `planInit` makes every check before anything is written (R2.9) and returns
// the files to write. `writeInit` writes them, and fails instead of
// overwriting a file that appeared after the checks (R2.12).

import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, statSync, writeSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_FILE, ConfigError, normalizeConfig } from "./config.mjs";

export const SCHEMA_URL =
	"https://raw.githubusercontent.com/leandroaps/aria-orchestrator/main/schema/aria.config.schema.json";

const TEST_DIRS = ["test", "tests", "__tests__", "spec", "e2e"];
const CODE_DIRS = ["src", "lib", "app", "apps", "packages", "server", "client", "components", "pages", "cmd", "pkg", "internal"];
const AGENT_NAME_PATTERN = /^[a-z][a-z0-9-]*$/;
// C0 controls, DEL, C1 controls, U+2028 and U+2029 (R1.2). The two separators
// are built from their code points: written raw they end a regex literal.
const LINE_SEPARATORS = String.fromCharCode(0x2028, 0x2029);
const CONTROL_CHARACTER = new RegExp(`[\\x00-\\x1f\\x7f-\\x9f${LINE_SEPARATORS}]`);
// Characters that change how a path looks without showing (#66): the soft
// hyphen (U+00AD), the combining grapheme joiner (U+034F), the Arabic letter
// mark (U+061C), the Mongolian vowel separator (U+180E), zero-width space,
// joiners and the directional marks (U+200B-U+200F), the bidi embeddings and
// overrides (U+202A-U+202E), the word joiner and invisible operators
// (U+2060-U+2064), the bidi isolates (U+2066-U+2069), the variation selectors
// (U+FE00-U+FE0F, U+E0100-U+E01EF), the BOM (U+FEFF) and the tag characters
// (U+E0000-U+E007F), and the blank-looking fillers: Hangul (U+115F, U+1160,
// U+3164, U+FFA0), Khmer vowels (U+17B4, U+17B5), Mongolian selectors
// (U+180B-U+180D) and the braille blank (U+2800).
const INVISIBLE_CHARACTER =
	/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u2800\u3164\uffa0\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufe00-\ufe0f\ufeff\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/u;
const GITIGNORE = ".gitignore";
const AGENTS_DIR = ".claude/agents";
const ARIA_IGNORED = new Set([".aria", ".aria/", "/.aria", "/.aria/"]);

function isDirectory(path) {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}

function isFile(path) {
	try {
		return statSync(path).isFile();
	} catch {
		return false;
	}
}

function readText(path) {
	try {
		return readFileSync(path, "utf8");
	} catch {
		return null;
	}
}

// The first test command the repository offers, or null.
function detectTestCommand(root) {
	const pkg = readText(join(root, "package.json"));
	if (pkg !== null) {
		let script;
		try {
			script = JSON.parse(pkg)?.scripts?.test;
		} catch {
			script = undefined;
		}
		// `npm init` writes a placeholder that only fails.
		if (typeof script === "string" && script.trim() !== "" && !/no test specified/.test(script)) {
			if (isFile(join(root, "pnpm-lock.yaml"))) return "pnpm test";
			if (isFile(join(root, "yarn.lock"))) return "yarn test";
			return "npm test";
		}
	}
	const makefile = readText(join(root, "Makefile"));
	if (makefile !== null && /^test[ \t]*:/m.test(makefile)) return "make test";
	if (isFile(join(root, "Cargo.toml"))) return "cargo test";
	if (isFile(join(root, "go.mod"))) return "go test ./...";
	return null;
}

export function inferConfig(root) {
	const present = (dirs) => dirs.filter((dir) => isDirectory(join(root, dir))).map((dir) => `${dir}/**`);
	const testPaths = present(TEST_DIRS);
	const codePaths = present(CODE_DIRS);
	const command = detectTestCommand(root);
	const verification = command ? [command] : [];
	const warnings = [];
	if (!command) {
		warnings.push(
			"no test command was found (package.json test script, Makefile test target, Cargo.toml or go.mod); defaultVerification is empty",
		);
	}
	const config = {
		$schema: SCHEMA_URL,
		version: 1,
		locale: "en",
		agents: {
			code: {
				mode: "write",
				category: "implementation",
				allowedPaths: codePaths.length > 0 ? codePaths : ["src/**"],
				defaultVerification: [...verification],
			},
			test: {
				mode: "write",
				category: "test",
				allowedPaths: testPaths.length > 0 ? testPaths : ["test/**"],
				defaultVerification: [...verification],
			},
			security: {
				mode: "read-only",
				category: "audit",
				allowedPaths: [],
				defaultVerification: [],
			},
		},
		specs: { dir: "specs" },
	};
	return { config, warnings };
}

// The agent definition written for a write agent: its name, its territory.
export function renderAgentFile(name, agent) {
	const territory =
		agent.allowedPaths.length > 0 ? agent.allowedPaths.map((path) => `\`${path}\``).join(", ") : "none";
	return `---
name: ${name}
description: Implements work for the ${name} agent inside its territory, from an approved spec task. Use only for tasks the run controller dispatched to ${name}.
model: sonnet
effort: medium
tools: Read, Write, Edit, Bash, Grep, Glob
---

You are the **${name}** agent. Your territory is ${territory}; you write only inside the task's \`allowed_paths\`.

Read the spec and the task before writing. Run the task's verification and return the handoff JSON the prompt asks for, listing every file you changed. Never commit.
`;
}

function lstatOrNull(path) {
	try {
		return lstatSync(path);
	} catch (error) {
		if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
		throw error;
	}
}

// Walks `relative` below `root` one component at a time. Reports the first
// component that is a symbolic link or not a directory (R2.11).
function pathProblem(root, relative) {
	const parts = relative.split("/");
	let current = "";
	for (let index = 0; index < parts.length; index += 1) {
		current = current === "" ? parts[index] : `${current}/${parts[index]}`;
		const stat = lstatOrNull(join(root, current));
		if (stat === null) return null;
		if (stat.isSymbolicLink()) return `${current} is a symbolic link; refusing to write through it`;
		if (index < parts.length - 1 && !stat.isDirectory()) return `${current} is not a directory`;
	}
	return null;
}

function checkAgents(config, problems) {
	for (const [name, agent] of Object.entries(config.agents)) {
		if (!AGENT_NAME_PATTERN.test(name)) {
			problems.push(`agents.${JSON.stringify(name)}: the agent name must match ${AGENT_NAME_PATTERN}`);
			continue;
		}
		for (const field of ["allowedPaths", "defaultVerification"]) {
			agent[field].forEach((entry, index) => {
				if (CONTROL_CHARACTER.test(entry)) {
					problems.push(`agents.${name}.${field}[${index}]: contains a newline or another control character`);
				} else if (INVISIBLE_CHARACTER.test(entry)) {
					problems.push(`agents.${name}.${field}[${index}]: contains a bidi control or a zero-width character`);
				}
			});
		}
		agent.allowedPaths.forEach((entry, index) => {
			if (entry.includes("`")) problems.push(`agents.${name}.allowedPaths[${index}]: contains a backtick`);
		});
	}
}

// Makes every check and returns { problems, config, warnings, files }, with
// `files` entries { path, action, content }. Nothing is written.
export function planInit(root, config, warnings = []) {
	const problems = [];
	try {
		normalizeConfig(config);
	} catch (error) {
		if (!(error instanceof ConfigError)) throw error;
		problems.push(...error.problems);
	}
	if (problems.length === 0) checkAgents(config, problems);
	const plan = { problems, config, warnings, files: [] };

	const configStat = lstatOrNull(join(root, CONFIG_FILE));
	if (configStat?.isSymbolicLink()) problems.push(`${CONFIG_FILE} is a symbolic link; refusing to write through it`);
	else if (configStat) problems.push(`${CONFIG_FILE} already exists; aria init never overwrites it`);
	// An invalid config cannot be planned further, so stop at its problems.
	if (problems.some((problem) => !problem.startsWith(CONFIG_FILE))) return plan;
	plan.files.push({ path: CONFIG_FILE, action: "create", content: `${JSON.stringify(config, null, 2)}\n` });

	const ignoreProblem = pathProblem(root, GITIGNORE);
	if (ignoreProblem) problems.push(ignoreProblem);
	else {
		const stat = lstatOrNull(join(root, GITIGNORE));
		if (stat === null) plan.files.push({ path: GITIGNORE, action: "create", content: ".aria/\n" });
		else if (!stat.isFile()) problems.push(`${GITIGNORE} is not a regular file`);
		else {
			const text = readFileSync(join(root, GITIGNORE), "utf8");
			if (text.split(/\r?\n/).some((line) => ARIA_IGNORED.has(line.trim()))) {
				plan.files.push({ path: GITIGNORE, action: "keep" });
			} else {
				const separator = text === "" || text.endsWith("\n") ? "" : "\n";
				plan.files.push({ path: GITIGNORE, action: "append", content: `${separator}.aria/\n` });
			}
		}
	}

	const writers = Object.entries(config.agents).filter(([name, agent]) => agent.mode === "write" && name !== "test");
	if (writers.length > 0) {
		const dirProblem = pathProblem(root, ".claude") ?? pathProblem(root, AGENTS_DIR);
		if (dirProblem) problems.push(dirProblem);
		else {
			for (const [name, agent] of writers) {
				const path = `${AGENTS_DIR}/${name}.md`;
				const stat = lstatOrNull(join(root, path));
				if (stat === null) plan.files.push({ path, action: "create", content: renderAgentFile(name, agent) });
				else if (stat.isSymbolicLink()) problems.push(`${path} is a symbolic link; refusing to write through it`);
				else if (!stat.isFile()) problems.push(`${path} is not a regular file`);
				else plan.files.push({ path, action: "keep" });
			}
		}
	}
	return plan;
}

// A write that failed after its file was opened: the file may hold part of
// its content (#65).
class PartialWriteError extends Error {
	constructor(cause) {
		super(cause?.message ?? "write failed", { cause });
		this.code = cause?.code;
	}
}

// `write` is node's writeSync; tests pass one that fails.
function writeFile(root, file, write) {
	const flags =
		file.action === "append"
			? constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW
			: constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
	const fd = openSync(join(root, file.path), flags, 0o644);
	try {
		if (!fstatSync(fd).isFile()) throw new Error(`${file.path} is not a regular file`);
		try {
			write(fd, file.content);
		} catch (error) {
			throw new PartialWriteError(error);
		}
	} finally {
		closeSync(fd);
	}
}

// A write that failed part way: `failed` is the path, `written` the paths
// already written in this run. `partial` is true when the failed file was
// opened by this run and may now be cut off: a retry would keep it, so the
// owner removes or fixes it first. The message holds only the error code.
export class InitWriteError extends Error {
	constructor(failed, written, code, partial = false) {
		super(`cannot write ${failed}${code ? ` (${code})` : ""}`);
		this.name = "InitWriteError";
		this.failed = failed;
		this.written = written;
		this.partial = partial;
	}
}

// What the owner reads when a write failed. A file this run opened and cut
// off would be kept by a retry, so the owner removes it first; aria init
// never deletes it (#65).
export function initWriteProblem(error) {
	return error.partial
		? `cannot write ${error.failed}; it may now be incomplete: remove it before running aria init again (aria.config.json was not written)`
		: `cannot write ${error.failed}; aria.config.json was not written, so aria init can run again`;
}

// Writes the plan's files, aria.config.json last so that a failed run can be
// run again (R2.1, R2.4). A file that exists by now fails the write and is
// left as it is. Deletes nothing, not even a file this run cut off part way.
// Throws an InitWriteError on the first failure.
export function writeInit(root, plan, { write = writeSync } = {}) {
	if (plan.problems.length > 0) throw new Error("the plan has problems; nothing is written");
	const ordered = [
		...plan.files.filter((file) => file.path !== CONFIG_FILE),
		...plan.files.filter((file) => file.path === CONFIG_FILE),
	];
	const written = [];
	for (const file of ordered) {
		if (file.action === "keep") continue;
		try {
			if (file.path.startsWith(`${AGENTS_DIR}/`)) mkdirSync(join(root, AGENTS_DIR), { recursive: true });
			writeFile(root, file, write);
		} catch (error) {
			const code = typeof error.code === "string" ? error.code : undefined;
			throw new InitWriteError(file.path, written, code, error instanceof PartialWriteError);
		}
		written.push(file.path);
	}
}

const FOUND_SUFFIX = / \(found: [\s\S]*\)$/;
// The parser's message quotes the pattern itself (S0010-FINAL-1): keep only
// the path and the problem, whatever the pattern holds (even " (found: ").
const PARSER_DETAIL = /^(contracts\.forbidden\[\d+\]\.pattern: not a valid regular expression)[\s\S]*$/;
const UNKNOWN_KEY = /^([\s\S]*): unknown key(?: \(did you mean "([^"]*)"\?\))?$/;

// R3.3, R3.4: the problems of a config that came from --from, without any
// value or key name taken from the file. Agent names stay named.
export function redactProblems(problems, config) {
	const agents = config && typeof config.agents === "object" && config.agents !== null ? Object.keys(config.agents) : [];
	const parents = agents.map((name) => `agents.${name}`);
	const groups = new Map();
	const out = [];
	for (const problem of problems) {
		const match = UNKNOWN_KEY.exec(problem);
		if (!match) {
			out.push(problem.replace(PARSER_DETAIL, "$1").replace(FOUND_SUFFIX, ""));
			continue;
		}
		const prefix = match[1];
		let parent = parents.filter((candidate) => prefix.startsWith(`${candidate}.`)).sort((a, b) => b.length - a.length)[0];
		parent ??= /^(impactRules\[\d+\]|contracts\.forbidden\[\d+\])\./.exec(prefix)?.[1];
		parent ??= ["evidence", "run", "contracts", "specs"].find((section) => prefix.startsWith(`${section}.`));
		parent ??= "root";
		let group = groups.get(parent);
		if (!group) {
			group = { count: 0, hints: new Set(), slot: out.length };
			groups.set(parent, group);
			out.push(null);
		}
		group.count += 1;
		if (match[2] !== undefined) group.hints.add(match[2]);
	}
	for (const [parent, group] of groups) {
		const hints = [...group.hints].map((hint) => ` (did you mean "${hint}"?)`).join("");
		out[group.slot] = `${parent}: ${group.count} unknown key${group.count === 1 ? "" : "s"}${hints}`;
	}
	return out;
}
