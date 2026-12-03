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
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;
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
				}
			});
		}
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

function writeFile(root, file) {
	const flags =
		file.action === "append"
			? constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW
			: constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
	const fd = openSync(join(root, file.path), flags, 0o644);
	try {
		if (!fstatSync(fd).isFile()) throw new Error(`${file.path} is not a regular file`);
		writeSync(fd, file.content);
	} finally {
		closeSync(fd);
	}
}

// Writes the plan's files. A file that exists by now fails the write and is
// left as it is. Throws on the first failure.
export function writeInit(root, plan) {
	if (plan.problems.length > 0) throw new Error("the plan has problems; nothing is written");
	for (const file of plan.files) {
		if (file.action === "keep") continue;
		if (file.path.startsWith(`${AGENTS_DIR}/`)) mkdirSync(join(root, AGENTS_DIR), { recursive: true });
		writeFile(root, file);
	}
}
