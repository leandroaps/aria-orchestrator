// Spec 0013 (token usage per run). Cases come from requirements.md, not from
// the implementation. Every test names the R#.# it proves.
//
// No real logs: the fixtures under test/fixtures/token-usage/ are synthetic.
// The CLI runs with `--sessions-dir` on a copy of them in an mkdtemp
// directory, with HOME and CLAUDE_CONFIG_DIR pointing at empty mkdtemp
// directories. The default directory is tested only through
// `sessionsDir(root, env)` with an injected env (SEC-0013-P3, P6).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
	collectUsage,
	logFiles,
	renderTable,
	sessionsDir,
} from "../lib/token-usage.mjs";
import { workspace } from "./helpers/workspace.mjs";

const BIN = fileURLToPath(new URL("../bin/aria.mjs", import.meta.url));
const FIXTURES = fileURLToPath(new URL("./fixtures/token-usage/sessions", import.meta.url));
const FIXTURE_ROOT = fileURLToPath(new URL("./fixtures/token-usage", import.meta.url));

const BRANCH = "fixture-branch";
const MARKER = "SECRET-CONTENT-MARKER";
const SESSION_A = "aaaaaaaa-0000-4000-8000-000000000001";
const SESSION_B = "bbbbbbbb-0000-4000-8000-000000000002";
const HEX = "0123456789abcdef".repeat(4);
const RUN = "20261207T150000Z-aaaaaa";
const RUN_NO_MATCH = "20261207T150100Z-bbbbbb";
const RUN_ABSENT = "20261207T150200Z-cccccc";

const WEIRD_NAME = "workflow bad|name\u0007x\nbreak / test";

// Hand-summed from the fixture logs (each message once, other branches,
// non-assistant lines, linked files and non-agent files left out).
const EXPECTED = [
	{ name: "skill aria-orchestrator:orchestrate", input: 14, cache_write: 100, cache_read: 1040, output: 11, total: 1165, messages: 2 },
	{ name: "workflow aria-execute / security", input: 7, cache_write: 70, cache_read: 700, output: 8, total: 785, messages: 1 },
	{ name: "agent engine", input: 6, cache_write: 50, cache_read: 500, output: 11, total: 567, messages: 2 },
	{ name: "conversation", input: 3, cache_write: 20, cache_read: 350, output: 5, total: 378, messages: 2 },
	{ name: "skill aria-orchestrator:test", input: 3, cache_write: 30, cache_read: 300, output: 7, total: 340, messages: 1 },
	{ name: "agent unknown", input: 6, cache_write: 6, cache_read: 6, output: 6, total: 24, messages: 3 },
	{ name: WEIRD_NAME, input: 1, cache_write: 1, cache_read: 1, output: 1, total: 4, messages: 1 },
	{ name: "workflow unknown / engine", input: 1, cache_write: 1, cache_read: 1, output: 1, total: 4, messages: 1 },
];
const EXPECTED_TOTALS = {
	input: 41, cache_write: 278, cache_read: 2898, output: 50, total: 3267, messages: 13,
};
const COLUMNS = ["input", "cache_write", "cache_read", "output", "total", "messages"];

// --- helpers ----------------------------------------------------------------

function tmp(t, prefix = "aria-usage-") {
	const dir = mkdtempSync(join(tmpdir(), prefix));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	return dir;
}

function copyFixtures(t) {
	const dir = join(tmp(t), "sessions");
	cpSync(FIXTURES, dir, { recursive: true, verbatimSymlinks: true });
	return dir;
}

function writeJson(path, value) {
	mkdirSync(join(path, ".."), { recursive: true });
	writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function manifest(runId, branch) {
	return {
		schema_version: 1,
		run_id: runId,
		spec: "0001-fixture",
		worktree: "/nonexistent/worktree",
		branch,
		base_commit: "0".repeat(40),
		common_dir: "/nonexistent/.git",
		plan_digest: HEX,
		state: "ready_for_review",
		approval: null,
		lock_refs: [],
		created_at: "2026-12-07T15:00:00.000Z",
	};
}

// An mkdtemp repository whose run manifests name the fixture branch.
function repo(t) {
	const root = workspace(t);
	writeJson(join(root, ".aria", "runs", RUN, "manifest.json"), manifest(RUN, BRANCH));
	writeJson(
		join(root, ".aria", "runs", RUN_NO_MATCH, "manifest.json"),
		manifest(RUN_NO_MATCH, "branch-without-logs"),
	);
	return root;
}

function aria(args, cwd, t) {
	const home = tmp(t, "aria-home-");
	const config = tmp(t, "aria-config-");
	const result = spawnSync(process.execPath, [BIN, ...args], {
		cwd,
		encoding: "utf8",
		env: { PATH: process.env.PATH, NO_COLOR: "1", HOME: home, CLAUDE_CONFIG_DIR: config },
	});
	return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

function usageJsonPath(root, runId = RUN) {
	return join(root, ".aria", "runs", runId, "usage.json");
}

function collect(dir, branch = BRANCH) {
	return collectUsage(logFiles(dir), { branch });
}

function byName(rows) {
	return Object.fromEntries(rows.map((row) => [row.name, row]));
}

function assertNoMarker(label, ...texts) {
	for (const text of texts) {
		assert.ok(!String(text).includes(MARKER), `${label}: the content marker leaked`);
	}
}

function sumRows(rows) {
	const sum = Object.fromEntries(COLUMNS.map((column) => [column, 0]));
	for (const row of rows) for (const column of COLUMNS) sum[column] += row[column];
	return sum;
}

function assistantLine(id, usage, extra = {}) {
	return JSON.stringify({
		type: "assistant",
		gitBranch: BRANCH,
		message: { id, content: [{ type: "text", text: MARKER }], usage },
		...extra,
	});
}

const GOOD_USAGE = {
	input_tokens: 1,
	cache_creation_input_tokens: 2,
	cache_read_input_tokens: 3,
	output_tokens: 4,
};

// A sessions directory holding one main file made of the given lines.
function sessionsWith(t, lines, file = "cccccccc-0000-4000-8000-000000000003.jsonl") {
	const dir = join(tmp(t), "sessions");
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, file), `${lines.join("\n")}\n`);
	return dir;
}

// --- fixtures hygiene (SEC-0013-P3) ------------------------------------------

test("fixtures hold no home path and no real session id (SEC-0013-P3)", () => {
	const walk = (dir) =>
		readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
			const path = join(dir, entry.name);
			return entry.isDirectory() ? walk(path) : entry.isSymbolicLink() ? [] : [path];
		});
	for (const file of walk(FIXTURE_ROOT)) {
		const text = readFileSync(file, "utf8");
		assert.doesNotMatch(text, /\/Users\/|\/home\/|C:\\Users/, file);
		assert.doesNotMatch(file, /\/(?!aaaaaaaa|bbbbbbbb)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/, file);
	}
});

// --- default directory -------------------------------------------------------

test("R1 sessionsDir: CLAUDE_CONFIG_DIR, else HOME/.claude, then projects/<slug>", () => {
	const root = "/work/my repo_v1.2";
	assert.equal(
		sessionsDir(root, { CLAUDE_CONFIG_DIR: "/cfg" }),
		join("/cfg", "projects", "-work-my-repo-v1-2"),
	);
	assert.equal(
		sessionsDir(root, { HOME: "/home-x" }),
		join("/home-x", ".claude", "projects", "-work-my-repo-v1-2"),
	);
	// The config directory wins over HOME.
	assert.equal(
		sessionsDir(root, { CLAUDE_CONFIG_DIR: "/cfg", HOME: "/home-x" }),
		join("/cfg", "projects", "-work-my-repo-v1-2"),
	);
});

// --- R1.1: which files are read ----------------------------------------------

test("R1.1 logFiles lists main files and agent files at any depth, by kind", () => {
	const entries = logFiles(FIXTURES);
	assert.ok(Array.isArray(entries));
	const kinds = new Set(entries.map((entry) => entry.kind));
	assert.deepEqual([...kinds].sort(), ["agent", "main", "workflow"]);
	const count = (kind) => entries.filter((entry) => entry.kind === kind).length;
	assert.equal(count("main"), 2, "two main sessions (symbolic link left out)");
	// a1..a4 are agents; w1..w3 are workflow agents; other.jsonl and the link are not.
	assert.equal(count("agent"), 4);
	assert.equal(count("workflow"), 3);
	const listed = JSON.stringify(entries);
	assert.ok(!listed.includes("other.jsonl"), "only agent-*.jsonl files are agent logs");
});

test("R1.1 a non-agent file under subagents is not read", () => {
	// other.jsonl holds a counted-looking message of 2400 tokens; no row has it.
	const result = collect(FIXTURES);
	assert.equal(result.totals.total, EXPECTED_TOTALS.total);
});

// --- R1.2, R1.3, R1.4, R2, R3.2 on the module --------------------------------

test("R1.2 R1.3 R1.4 R2.1 R2.2 R2.3 R2.5 collectUsage sums each row of the fixtures", () => {
	const result = collect(FIXTURES);
	const rows = byName(result.rows);
	for (const expected of EXPECTED) {
		assert.deepEqual(rows[expected.name], expected, expected.name);
	}
	assert.equal(result.rows.length, EXPECTED.length, "no extra row");
	// R2.5: every counted message is in exactly one row.
	assert.equal(sumRows(result.rows).messages, EXPECTED_TOTALS.messages);
});

test("R3.2 the Total equals the sum of the rows in every column", () => {
	const result = collect(FIXTURES);
	assert.deepEqual(result.totals, EXPECTED_TOTALS);
	assert.deepEqual(sumRows(result.rows), EXPECTED_TOTALS);
	for (const row of result.rows) {
		assert.equal(row.total, row.input + row.cache_write + row.cache_read + row.output);
	}
});

test("R1.2 lines of another branch and non-assistant lines are not counted", () => {
	// The fixture holds lines for another branch, 800 and 700 tokens per field.
	const result = collect(FIXTURES, "other-branch");
	assert.equal(result.totals.messages, 2, "msg_o1 and msg_o2 only; the user line is never counted");
	assert.equal(result.totals.input, 1500);
});

test("R1.3 one message on three lines, and a copy in a second session file, count once", () => {
	const result = collect(FIXTURES);
	const conversation = byName(result.rows).conversation;
	// msg_m2 is on three lines (1/20/300/4): counted once.
	assert.equal(conversation.cache_read, 350);
	// msg_m1 is in both main sessions: counted once.
	assert.equal(byName(result.rows)["skill aria-orchestrator:orchestrate"].messages, 2);
});

test("R2.1 an empty attributionSkill is the conversation, a named one is its skill", () => {
	const rows = byName(collect(FIXTURES).rows);
	assert.ok(rows.conversation);
	assert.ok(rows["skill aria-orchestrator:test"]);
	assert.equal(rows["skill "], undefined);
});

test("R2.4 a missing, broken or linked .meta.json, or workflow file, gives `unknown` and a warning", () => {
	const result = collect(FIXTURES);
	const warnings = result.warnings.join("\n");
	assert.ok(byName(result.rows)["agent unknown"], "agent type unknown");
	assert.ok(byName(result.rows)["workflow unknown / engine"], "workflow name unknown");
	for (const file of ["agent-a2.meta.json", "agent-a3.meta.json", "agent-a4.meta.json", "wf3.json"]) {
		assert.ok(warnings.includes(file), `a warning names ${file}`);
	}
	assertNoMarker("warnings", warnings);
});

test("R1.6 R3.5 non-JSON lines are skipped and counted per file, without the parser text", () => {
	const result = collect(FIXTURES);
	const json = JSON.stringify(result.skipped);
	assert.ok(json.includes(SESSION_A), "the skipped count names the file");
	assert.ok(/\b1\b/.test(json));
	assertNoMarker("skipped", json);
	assert.ok(!/Unexpected token|Unexpected end|in JSON at position|is not valid JSON/.test(JSON.stringify(result.warnings)));
});

test("R1.9 collectUsage never follows a symbolic link (log, meta or workflow file)", (t) => {
	const dir = copyFixtures(t);
	const result = collect(dir);
	// The linked log (2000 tokens) is not counted: totals are unchanged.
	assert.equal(result.totals.total, EXPECTED_TOTALS.total);
	const names = JSON.stringify(result.rows);
	assert.ok(!names.includes("LINKED-AGENT"));
	assert.ok(!names.includes("LINKED-WF"));
	const listed = JSON.stringify(logFiles(dir));
	assert.ok(!listed.includes("link-main"));
	assert.ok(!listed.includes("agent-link"));
});

// --- R1.5: malformed counted messages ---------------------------------------

const MALFORMED = {
	"no message.id": assistantLine(undefined, GOOD_USAGE),
	"no message.usage": JSON.stringify({
		type: "assistant", gitBranch: BRANCH, message: { id: "msg_x", content: MARKER },
	}),
	"negative field": assistantLine("msg_x", { ...GOOD_USAGE, output_tokens: -1 }),
	"fractional field": assistantLine("msg_x", { ...GOOD_USAGE, input_tokens: 1.5 }),
	"string field": assistantLine("msg_x", { ...GOOD_USAGE, cache_read_input_tokens: MARKER }),
	"missing field": assistantLine("msg_x", {
		input_tokens: 1, cache_read_input_tokens: 3, output_tokens: 4,
	}),
};

for (const [label, bad] of Object.entries(MALFORMED)) {
	test(`R1.5 R3.5 a counted message with ${label} exits 1 with file and line, no table, no usage.json`, (t) => {
		const file = "cccccccc-0000-4000-8000-000000000003.jsonl";
		const dir = sessionsWith(t, [assistantLine("msg_ok", GOOD_USAGE), bad], file);
		const root = repo(t);
		const result = aria(["usage", RUN, "--sessions-dir", dir], root, t);
		assert.equal(result.code, 1);
		assert.ok(result.stderr.includes(file), "stderr names the file");
		assert.match(result.stderr, /\b2\b/, "stderr names line 2");
		assert.ok(!/Total/.test(result.stdout), "no table");
		assert.ok(!existsSync(usageJsonPath(root)), "no usage.json");
		assertNoMarker(label, result.stdout, result.stderr);
	});
}

test("R1.5 module: collectUsage throws a UsageFormatError naming file and line", (t) => {
	const file = "cccccccc-0000-4000-8000-000000000003.jsonl";
	const dir = sessionsWith(t, [assistantLine("msg_ok", GOOD_USAGE), MALFORMED["negative field"]], file);
	assert.throws(
		() => collect(dir),
		(error) => {
			assert.equal(error.name, "UsageFormatError");
			assert.ok(error.message.includes(file));
			assert.match(error.message, /\b2\b/);
			assertNoMarker("error", error.message);
			return true;
		},
	);
});

test("R1.5 a malformed usage on a line that R1.2 does not select is not an error", (t) => {
	const dir = sessionsWith(t, [
		assistantLine("msg_ok", GOOD_USAGE),
		assistantLine("msg_other", { input_tokens: "bad" }, { gitBranch: "other-branch" }),
		JSON.stringify({ type: "user", gitBranch: BRANCH, message: { content: MARKER } }),
	]);
	const result = collect(dir);
	assert.equal(result.totals.messages, 1);
	assert.equal(result.totals.total, 10);
});

// --- CLI: success ------------------------------------------------------------

test("R3.1 R3.2 R3.5 R3.7 the table: columns, order, Total last, escaped names, no content", (t) => {
	const dir = copyFixtures(t);
	const root = repo(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], root, t);
	assert.equal(result.code, 0, result.stderr);
	assertNoMarker("table", result.stdout, result.stderr);

	const tableLines = result.stdout.split("\n").filter((line) => line.startsWith("|"));
	// header + separator + 8 rows + Total; a name with a line break stays on one line.
	assert.equal(tableLines.length, 2 + EXPECTED.length + 1);
	const header = tableLines[0].toLowerCase();
	for (const column of ["input", "cache write", "cache read", "output", "total", "messages"]) {
		assert.ok(header.includes(column), `column ${column}`);
	}
	assert.match(tableLines[2], /orchestrate/, "sorted by total descending: largest first");
	assert.match(tableLines[3], /security/);
	assert.match(tableLines[4], /agent engine/);
	assert.match(tableLines.at(-1), /Total/, "Total row last");
	assert.match(tableLines.at(-1), /3,?267/);

	// R3.7: `|` and the line break are escaped, the control character is gone.
	const unescapedPipes = (line) => (line.match(/(?<!\\)\|/g) ?? []).length;
	for (const line of tableLines) assert.equal(unescapedPipes(line), 8, line);
	const weird = tableLines.find((line) => line.includes("bad"));
	assert.ok(weird.includes("bad\\|name"), "the pipe is escaped");
	assert.ok(!result.stdout.includes("\u0007"), "no raw control character");
	assert.ok(!result.stdout.split("\n").some((line) => line.startsWith("break")), "line break escaped");
});

test("R2.4 R3.1 warnings are listed in the output and name the file", (t) => {
	const dir = copyFixtures(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0);
	const output = result.stdout + result.stderr;
	assert.ok(output.includes("agent-a2.meta.json"));
	assert.ok(output.includes("agent-a3.meta.json"));
});

test("R1.6 the skipped-line count is reported per file", (t) => {
	const dir = copyFixtures(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0);
	const output = result.stdout + result.stderr;
	assert.ok(output.includes(`${SESSION_A}.jsonl`), "names the file with skipped lines");
});

test("R3.3 --json prints the rows and totals as JSON instead of the table", (t) => {
	const dir = copyFixtures(t);
	const root = repo(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir, "--json"], root, t);
	assert.equal(result.code, 0, result.stderr);
	assertNoMarker("json", result.stdout, result.stderr);
	assert.ok(!result.stdout.split("\n").some((line) => line.startsWith("|")), "no table");
	const printed = JSON.parse(result.stdout);
	assert.deepEqual(printed.totals, EXPECTED_TOTALS);
	assert.deepEqual(byName(printed.rows), byName(EXPECTED));
	const saved = JSON.parse(readFileSync(usageJsonPath(root), "utf8"));
	assert.deepEqual(printed.rows, saved.rows);
	assert.deepEqual(printed.totals, saved.totals);
});

test("R3.4 usage.json holds rows, totals, branch, run id, sessions and skipped counts, and replaces an earlier one", (t) => {
	const dir = copyFixtures(t);
	const root = repo(t);
	writeJson(usageJsonPath(root), { stale: true });
	const result = aria(["usage", RUN, "--sessions-dir", dir], root, t);
	assert.equal(result.code, 0, result.stderr);
	const text = readFileSync(usageJsonPath(root), "utf8");
	assertNoMarker("usage.json", text);
	const saved = JSON.parse(text);
	assert.equal(saved.stale, undefined, "the earlier file is replaced");
	assert.equal(saved.run_id, RUN);
	assert.equal(saved.branch, BRANCH);
	assert.deepEqual(byName(saved.rows), byName(EXPECTED));
	assert.deepEqual(saved.totals, EXPECTED_TOTALS);
	assert.ok(saved.sessions.includes(SESSION_A));
	assert.ok(saved.sessions.includes(SESSION_B));
	const skipped = Object.entries(saved.skipped_lines).find(([name]) => name.includes(SESSION_A));
	assert.ok(skipped, "skipped_lines names the file");
	assert.equal(skipped[1], 1);
	// A second run gives the same numbers (the command is repeatable).
	aria(["usage", RUN, "--sessions-dir", dir], root, t);
	assert.deepEqual(JSON.parse(readFileSync(usageJsonPath(root), "utf8")).totals, EXPECTED_TOTALS);
});

test("R1.9 the CLI does not follow symbolic links in the sessions directory", (t) => {
	const dir = copyFixtures(t);
	assert.ok(statSync(join(dir, "link-main.jsonl")).isFile(), "the copied link resolves, so following it would count it");
	const result = aria(["usage", RUN, "--sessions-dir", dir, "--json"], repo(t), t);
	assert.equal(result.code, 0, result.stderr);
	const printed = JSON.parse(result.stdout);
	assert.equal(printed.totals.total, EXPECTED_TOTALS.total);
	assert.ok(!result.stdout.includes("LINKED-"));
});

// --- CLI: failures -----------------------------------------------------------

test("R1.7 R3.5 a missing sessions directory exits 1 naming the directory and branch", (t) => {
	const root = repo(t);
	const missing = join(tmp(t), "no-such-sessions");
	const result = aria(["usage", RUN, "--sessions-dir", missing], root, t);
	assert.equal(result.code, 1);
	assert.ok(result.stderr.includes(missing), "names the directory");
	assert.ok(result.stderr.includes(BRANCH), "names the branch");
	assert.ok(!existsSync(usageJsonPath(root)));
});

test("R1.7 no line on the run's branch exits 1 naming the directory and branch", (t) => {
	const dir = copyFixtures(t);
	const root = repo(t);
	const result = aria(["usage", RUN_NO_MATCH, "--sessions-dir", dir], root, t);
	assert.equal(result.code, 1);
	assert.ok(result.stderr.includes(dir));
	assert.ok(result.stderr.includes("branch-without-logs"));
	assert.ok(!/Total/.test(result.stdout));
	assert.ok(!existsSync(usageJsonPath(root, RUN_NO_MATCH)));
	assertNoMarker("no match", result.stdout, result.stderr);
});

test("R1.8 an unknown run id exits 1 and writes nothing", (t) => {
	const dir = copyFixtures(t);
	const root = repo(t);
	const runs = join(root, ".aria", "runs");
	const before = readdirSync(runs).sort();
	for (const id of [RUN_ABSENT, "not-a-run-id"]) {
		const result = aria(["usage", id, "--sessions-dir", dir], root, t);
		assert.equal(result.code, 1, id);
		assert.ok(!/Total/.test(result.stdout));
	}
	assert.deepEqual(readdirSync(runs).sort(), before, "no run directory created");
	assert.ok(!existsSync(usageJsonPath(root, RUN_ABSENT)));
});

test("R3.5 a broken .meta.json and a non-JSON line leak nothing on success", (t) => {
	// Covered above for table and JSON; here the stderr of a --json run too.
	const dir = copyFixtures(t);
	const root = repo(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir, "--json"], root, t);
	assertNoMarker("stderr", result.stderr);
	assert.ok(!/Unexpected|in JSON at position/i.test(result.stdout + result.stderr), "no parser message");
	assertNoMarker("usage.json", readFileSync(usageJsonPath(root), "utf8"));
});

// --- renderTable (module) ----------------------------------------------------

test("R3.1 R3.7 renderTable escapes control characters, pipes and line breaks in names", () => {
	const text = renderTable(collect(FIXTURES));
	const lines = text.split("\n").filter((line) => line.startsWith("|"));
	assert.equal(lines.length, 2 + EXPECTED.length + 1);
	assert.ok(!text.includes("\u0007"));
	assert.match(lines.at(-1), /Total/);
});

// --- R3.6: help --------------------------------------------------------------

test("R3.6 aria --help lists usage <run-id> with --sessions-dir and --json", (t) => {
	const result = aria(["--help"], tmp(t), t);
	assert.equal(result.code, 0);
	assert.match(result.stdout, /usage <run-id>/);
	assert.match(result.stdout, /--sessions-dir/);
	assert.match(result.stdout, /--json/);
});
