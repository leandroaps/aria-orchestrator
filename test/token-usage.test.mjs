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
	symlinkSync,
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
	// Spec 0015 R2.1: the name cell is a code span.
	assert.ok(weird.startsWith("| `workflow bad"), "the name is inside a code span");
	assert.ok(!result.stdout.includes("\u0007"), "no raw control character");
	assert.ok(!result.stdout.split("\n").some((line) => line.startsWith("break")), "line break escaped");
});

test("R2.4 R3.1 warnings are listed in the output and name the file", (t) => {
	const dir = copyFixtures(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0);
	// Spec 0015 R3.4: the lists are on stderr, not on stdout.
	assert.ok(result.stderr.includes("agent-a2.meta.json"));
	assert.ok(result.stderr.includes("agent-a3.meta.json"));
	assert.ok(!result.stdout.includes("agent-a2.meta.json"));
});

test("R1.6 the skipped-line count is reported per file", (t) => {
	const dir = copyFixtures(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0);
	// Spec 0015 R3.4: the list is on stderr, not on stdout.
	assert.ok(result.stderr.includes(`${SESSION_A}.jsonl`), "names the file with skipped lines");
	assert.ok(!result.stdout.includes(SESSION_A));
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

// ============================================================================
// Spec 0015 (safe output for aria usage). Cases come from its requirements.md.
// Links are made at run time in mkdtemp copies; none is committed.
// ============================================================================

const OUTSIDE = "OUTSIDE-NAME-MARKER";
const SESSION_C = "cccccccc-0000-4000-8000-0000000000c3";

function counted(id, extra = {}) {
	return assistantLine(id, { ...GOOD_USAGE }, extra);
}

// A directory outside the sessions copy, holding agent logs whose names carry OUTSIDE.
function outsideAgents(t, ids) {
	const out = join(tmp(t, "aria-outside-"), "agents");
	mkdirSync(out, { recursive: true });
	for (const id of ids) {
		writeFileSync(join(out, `agent-${id}.jsonl`), `${counted(`msg_out_${id}`)}\n`);
		writeFileSync(join(out, `agent-${id}.meta.json`), JSON.stringify({ agentType: OUTSIDE }));
	}
	return out;
}

function everything(dir, root, t) {
	const direct = collect(dir);
	const cli = aria(["usage", RUN, "--sessions-dir", dir], root, t);
	return [JSON.stringify(direct), renderTable(direct), cli.stdout, cli.stderr, readFileSync(usageJsonPath(root), "utf8")];
}

// --- R1: linked directories --------------------------------------------------

test("R1.1 (0015) a linked <session> directory is not read", (t) => {
	const dir = copyFixtures(t);
	const out = join(tmp(t, "aria-outside-"), "session");
	mkdirSync(join(out, "subagents"), { recursive: true });
	writeFileSync(join(out, "subagents", "agent-x.jsonl"), `${counted("msg_out_1")}\n`);
	writeFileSync(join(out, "subagents", "agent-x.meta.json"), JSON.stringify({ agentType: OUTSIDE }));
	symlinkSync(out, join(dir, SESSION_C));
	const root = repo(t);
	for (const text of everything(dir, root, t)) assert.ok(!text.includes(OUTSIDE));
	assert.equal(collect(dir).totals.total, EXPECTED_TOTALS.total);
});

test("R1.1 (0015) a linked subagents directory is not read", (t) => {
	const dir = copyFixtures(t);
	mkdirSync(join(dir, SESSION_C));
	symlinkSync(outsideAgents(t, ["x"]), join(dir, SESSION_C, "subagents"));
	const root = repo(t);
	for (const text of everything(dir, root, t)) assert.ok(!text.includes(OUTSIDE));
	assert.equal(collect(dir).totals.total, EXPECTED_TOTALS.total);
});

test("R1.1 (0015) a linked directory below subagents is not read", (t) => {
	const dir = copyFixtures(t);
	symlinkSync(outsideAgents(t, ["x", "y"]), join(dir, SESSION_A, "subagents", "linked-dir"));
	const root = repo(t);
	for (const text of everything(dir, root, t)) assert.ok(!text.includes(OUTSIDE));
	assert.equal(collect(dir).totals.total, EXPECTED_TOTALS.total);
});

function withLinkedWorkflows(t) {
	const dir = copyFixtures(t);
	const out = join(tmp(t, "aria-outside-"), "workflows");
	mkdirSync(out, { recursive: true });
	for (const id of ["wf1", "wf2", "wf3"]) writeJson(join(out, `${id}.json`), { workflowName: OUTSIDE });
	rmSync(join(dir, SESSION_A, "workflows"), { recursive: true, force: true });
	symlinkSync(out, join(dir, SESSION_A, "workflows"));
	return dir;
}

test("R1.2 R1.3 (0015) a linked <session>/workflows directory gives `unknown` and the warning, never the outside name", (t) => {
	const dir = withLinkedWorkflows(t);
	const root = repo(t);
	const result = collect(dir);
	for (const text of everything(dir, root, t)) assert.ok(!text.includes(OUTSIDE), "outside name leaked");
	const names = result.rows.map((row) => row.name);
	assert.ok(names.some((name) => name.startsWith("workflow unknown / ")), "workflow name is unknown");
	assert.ok(!names.some((name) => name.startsWith("workflow aria-execute")));
	const warnings = result.warnings.join("\n");
	for (const file of ["wf1.json", "wf2.json"]) assert.ok(warnings.includes(file), `a warning names ${file}`);
	assert.equal(result.totals.total, EXPECTED_TOTALS.total, "tokens still counted");
});

test("R1.3 (0015) the CLI lists the workflow warning on stderr for a linked workflows directory", (t) => {
	const dir = withLinkedWorkflows(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0, result.stderr);
	assert.ok(result.stderr.includes("wf1.json"));
	assert.ok(!result.stdout.includes(OUTSIDE) && !result.stderr.includes(OUTSIDE));
});

test("R1.4 (0015) a sessions directory reached through a link gives the same rows and totals", (t) => {
	const dir = copyFixtures(t);
	const link = join(tmp(t, "aria-link-"), "linked-sessions");
	symlinkSync(dir, link);
	const direct = aria(["usage", RUN, "--sessions-dir", dir, "--json"], repo(t), t);
	const linked = aria(["usage", RUN, "--sessions-dir", link, "--json"], repo(t), t);
	assert.equal(linked.code, 0, linked.stderr);
	const a = JSON.parse(direct.stdout);
	const b = JSON.parse(linked.stdout);
	assert.deepEqual(b.rows, a.rows);
	assert.deepEqual(b.totals, a.totals);
	assert.deepEqual(b.totals, EXPECTED_TOTALS);
});

// --- R2: code spans ----------------------------------------------------------

function rowFor(name) {
	const totals = Object.fromEntries(COLUMNS.map((column) => [column, 1]));
	const result = { rows: [{ name, ...totals }], totals, sessions: [], skipped: {}, warnings: [] };
	return renderTable(result).split("\n").filter((line) => line.startsWith("|"));
}

const cells = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim());

test("R2.1 (0015) names that GitHub would render are each inside a code span", () => {
	for (const name of ["@login", "[text](https://example.invalid)", "<img src=x>", "#123", "![i](https://example.invalid/x.png)"]) {
		assert.equal(cells(rowFor(name)[2])[0], `\`${name}\``, name);
	}
});

test("R2.2 (0015) a name with backticks gets a delimiter one longer than its longest run", () => {
	assert.equal(cells(rowFor("a`b")[2])[0], "``a`b``");
	assert.equal(cells(rowFor("a``b`c")[2])[0], "```a``b`c```");
	assert.equal(cells(rowFor("x ```` y ` z")[2])[0], "`````x ```` y ` z`````");
});

test("R2.3 (0015) a name that begins or ends with a backtick gets a space inside each delimiter", () => {
	assert.equal(cells(rowFor("`x")[2])[0], "`` `x ``");
	assert.equal(cells(rowFor("x`")[2])[0], "`` x` ``");
	assert.equal(cells(rowFor("`")[2])[0], "`` ` ``");
	assert.equal(cells(rowFor("``x``")[2])[0], "``` ``x`` ```");
});

test("R2.4 (0015) escaping stays inside the code span and every row keeps seven cells", () => {
	const names = ["a|b", "a\\b", "a\\|b", "x\u0007y\nz", "tail\\", "`|`", "u v", "a\u001b[31m‮b"];
	for (const name of names) {
		for (const line of rowFor(name)) assert.equal(cells(line).length, 7, `${JSON.stringify(name)}: ${line}`);
		const row = rowFor(name)[2];
		const forbidden = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u202a-\\u202e\\u2028\\u2029]");
		assert.ok(!forbidden.test(row), "no raw control or line separator");
	}
	assert.ok(rowFor("a|b")[2].includes("`a\\|b`"));
	assert.ok(rowFor("a\\b")[2].includes("`a\\\\b`"));
	assert.ok(rowFor("x\u0007y")[2].includes("`x\\u0007y`"));
});

test("R2.5 (0015) the Total row's label stays the plain word Total", () => {
	const lines = rowFor("@login");
	assert.ok(lines.at(-1).startsWith("| Total |"));
	assert.ok(!lines.at(-1).includes("`"));
});

// --- R3: branch-only output, only the table on stdout ------------------------

// The fixtures plus a session of another branch: a non-JSON line, assistant
// lines of another branch, and agent files with no .meta.json or workflow file.
function withOtherBranch(t) {
	const dir = copyFixtures(t);
	const other = (id) => assistantLine(id, { ...GOOD_USAGE }, { gitBranch: "other-branch" });
	writeFileSync(join(dir, `${SESSION_C}.jsonl`), `not json\n${other("msg_c1")}\n`);
	const agents = join(dir, SESSION_C, "subagents");
	mkdirSync(join(agents, "workflows", "wfX"), { recursive: true });
	writeFileSync(join(agents, "agent-z.jsonl"), `not json either\n${other("msg_c2")}\n`);
	writeFileSync(join(agents, "workflows", "wfX", "agent-wz.jsonl"), `${other("msg_c3")}\n`);
	return dir;
}

test("R3.1 (0015) a session with no counted message is not in sessions", (t) => {
	const dir = withOtherBranch(t);
	const result = collect(dir);
	assert.ok(!result.sessions.includes(SESSION_C));
	assert.deepEqual(result.sessions, [SESSION_A, SESSION_B]);
	const root = repo(t);
	aria(["usage", RUN, "--sessions-dir", dir], root, t);
	assert.ok(!readFileSync(usageJsonPath(root), "utf8").includes(SESSION_C));
	const json = aria(["usage", RUN, "--sessions-dir", dir, "--json"], root, t);
	assert.ok(!json.stdout.includes(SESSION_C));
});

test("R3.2 (0015) skipped lines are reported only for files with a counted message", (t) => {
	const dir = withOtherBranch(t);
	const result = collect(dir);
	assert.ok(!JSON.stringify(result.skipped).includes(SESSION_C));
	assert.ok(JSON.stringify(result.skipped).includes(SESSION_A), "a file with a counted message keeps its count");
	const root = repo(t);
	const cli = aria(["usage", RUN, "--sessions-dir", dir], root, t);
	assert.ok(!(cli.stdout + cli.stderr + readFileSync(usageJsonPath(root), "utf8")).includes(SESSION_C));
});

test("R3.3 (0015) warnings name only files read to attribute a counted message", (t) => {
	const dir = withOtherBranch(t);
	const warnings = collect(dir).warnings.join("\n");
	for (const file of ["agent-z", "agent-wz", "wfX", SESSION_C]) assert.ok(!warnings.includes(file), file);
	assert.ok(warnings.includes("agent-a2.meta.json"), "a counted message's file still warns");
});

test("R3.4 R3.5 (0015) stdout is only the table; the lists go to stderr; exit 0", (t) => {
	const dir = copyFixtures(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0, result.stderr);
	const lines = result.stdout.split("\n").filter((line) => line !== "");
	assert.equal(lines.length, 2 + EXPECTED.length + 1, "header, separator, rows, Total");
	for (const line of lines) assert.ok(line.startsWith("|"), `not a table line: ${line}`);
	assert.ok(!/Skipped lines|Warnings/.test(result.stdout));
	assert.ok(!result.stdout.includes(".meta.json") && !result.stdout.includes(SESSION_A));
	assert.ok(result.stderr.includes("Skipped lines"));
	assert.ok(result.stderr.includes(`${SESSION_A}.jsonl`));
	assert.ok(result.stderr.includes("Warnings"));
	assert.ok(result.stderr.includes("agent-a2.meta.json"));
	assert.ok(!result.stdout.includes(MARKER) && !result.stderr.includes(MARKER));
});

test("R3.4 (0015) renderTable returns only the table", () => {
	const text = renderTable(collect(FIXTURES));
	assert.ok(!/Skipped lines|Warnings|\.meta\.json/.test(text));
	for (const line of text.split("\n").filter((l) => l !== "")) assert.ok(line.startsWith("|"));
});

test("R3.4 (0015) without Skipped lines or Warnings, stderr stays empty", (t) => {
	const dir = sessionsWith(t, [counted("msg_clean")]);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.ok(result.stdout.startsWith("| name |"));
});

test("R3.3 (0015) --json keeps printing rows, totals and the counted sessions", (t) => {
	const dir = copyFixtures(t);
	const result = aria(["usage", RUN, "--sessions-dir", dir, "--json"], repo(t), t);
	assert.equal(result.code, 0, result.stderr);
	const printed = JSON.parse(result.stdout);
	assert.deepEqual(printed.totals, EXPECTED_TOTALS);
	assert.deepEqual(printed.sessions, [SESSION_A, SESSION_B]);
});

// SEC-0015-P4: names with control and bidi characters stay escaped on stderr.
test("SEC-0015-P4 control and bidi characters in a file name are escaped in the lists on stderr", (t) => {
	const bad = "eeeeeeee-\u001b‮";
	const dir = join(tmp(t), "sessions");
	mkdirSync(join(dir, bad, "subagents"), { recursive: true });
	writeFileSync(join(dir, `${bad}.jsonl`), `not json\n${counted("msg_p4a")}\n`);
	writeFileSync(join(dir, bad, "subagents", "agent-q.jsonl"), `${counted("msg_p4b")}\n`);
	const result = aria(["usage", RUN, "--sessions-dir", dir], repo(t), t);
	assert.equal(result.code, 0, result.stderr);
	const all = result.stdout + result.stderr;
	assert.ok(!all.includes("\u001b") && !all.includes("‮"), "no raw control or bidi character");
	assert.ok(result.stderr.includes("Skipped lines") && result.stderr.includes("Warnings"));
	const escaped = result.stderr.split("\n").filter((line) => line.includes("\\u001b") && line.includes("\\u202e"));
	assert.ok(escaped.length >= 2, "the Skipped lines and the Warnings lists both show the escapes");
});
