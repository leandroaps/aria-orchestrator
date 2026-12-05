// Spec 0008 (retro), R1: `aria retro <run-id> [--json]` is a read-only report
// over a closed run's recorded files. Runs are built at test time in a
// temporary workspace (`.aria/` is git-ignored, so no static fixture).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { workspace } from "./helpers/workspace.mjs";

const BIN = fileURLToPath(new URL("../bin/aria.mjs", import.meta.url));

const RUN_RETRIED = "20261204T100000Z-aaaaaa";
const RUN_CLEAN = "20261204T110000Z-bbbbbb";
const RUN_EMPTY = "20261204T120000Z-cccccc";
const RUN_UNKNOWN = "20261204T130000Z-dddddd";
const GONE_SPEC = "0099-removed-after-the-run";

const ESC = "\u001b";
const CSI = "\u009b";
const HEX = "0123456789abcdef".repeat(4);

function aria(args, cwd) {
	const result = spawnSync(process.execPath, [BIN, ...args], {
		cwd,
		encoding: "utf8",
		env: { ...process.env, NO_COLOR: "1" },
	});
	return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

function writeJson(root, runId, relative, value) {
	const path = join(root, ".aria", "runs", runId, relative);
	mkdirSync(join(path, ".."), { recursive: true });
	writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function manifest(runId, spec, state) {
	return {
		schema_version: 1,
		run_id: runId,
		spec,
		worktree: "/nonexistent/worktree",
		branch: "aria/run",
		base_commit: "0".repeat(40),
		common_dir: "/nonexistent/.git",
		plan_digest: HEX,
		state,
		approval: null,
		lock_refs: [],
		created_at: "2026-12-04T10:00:00.000Z",
	};
}

function build(root) {
	// Cancelled run: T1 accepted on attempt 2, T2 blocked after three failures
	// of one defect, T3 left failed. Its spec directory does not exist (R1.7).
	writeJson(root, RUN_RETRIED, "manifest.json", manifest(RUN_RETRIED, GONE_SPEC, "cancelled"));
	writeJson(root, RUN_RETRIED, "tasks/T1.json", {
		task_id: "T1", state: "completed", attempt: 2, findings: [],
	});
	writeJson(root, RUN_RETRIED, "tasks/T2.json", {
		task_id: "T2", state: "blocked", attempt: 3, findings: ["check exploded: boom-T2"],
	});
	writeJson(root, RUN_RETRIED, "tasks/T3.json", {
		task_id: "T3", state: "failed", attempt: 1,
		findings: [`bell${ESC}[31mred${ESC}[0m csi${CSI}end`],
	});
	const at = "2026-12-04T10:01:00.000Z";
	writeJson(root, RUN_RETRIED, "defects.json", {
		"1111111111111111": {
			task: "T2", owner: "engine", requirement: "R1.2", category: "verification_failed",
			attempts: [
				{ at, change_digest: "a" }, { at, change_digest: "b" }, { at, change_digest: "c" },
			],
		},
		"2222222222222222": {
			task: "T3", owner: "content", requirement: "*", category: "other",
			attempts: [{ at, change_digest: null }],
		},
	});

	// Clean run, ready for review, spec still present.
	writeJson(root, RUN_CLEAN, "manifest.json", manifest(RUN_CLEAN, "0001-fixture", "ready_for_review"));
	writeJson(root, RUN_CLEAN, "tasks/T1.json", {
		task_id: "T1", state: "completed", attempt: 1, findings: [],
	});

	// No tasks/ and no defects.json.
	writeJson(root, RUN_EMPTY, "manifest.json", manifest(RUN_EMPTY, "0001-fixture", "cancelled"));
}

function fixture(t) {
	const root = workspace(t);
	build(root);
	return root;
}

function snapshot(dir) {
	const hash = createHash("sha256");
	const walk = (current, relative) => {
		const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) =>
			a.name < b.name ? -1 : 1,
		);
		hash.update(`dir:${relative}:${entries.map((entry) => entry.name).join("\0")}\n`);
		for (const entry of entries) {
			const path = join(current, entry.name);
			const rel = `${relative}/${entry.name}`;
			if (entry.isDirectory()) walk(path, rel);
			else if (entry.isFile()) hash.update(`file:${rel}:`).update(readFileSync(path)).update("\n");
			else hash.update(`other:${rel}\n`);
		}
	};
	walk(dir, "");
	return hash.digest("hex");
}

function report(root, runId) {
	const { code, stdout, stderr } = aria(["retro", runId, "--json"], root);
	assert.equal(code, 0, stderr);
	return JSON.parse(stdout);
}

test("retro --json: R1.1 lists every defect with task, owner, category, requirement, attempts and last findings", (t) => {
	const root = fixture(t);
	const out = report(root, RUN_RETRIED);
	assert.equal(out.run_id, RUN_RETRIED);
	assert.equal(out.spec, GONE_SPEC);
	assert.equal(out.defects.length, 2);
	const t2 = out.defects.find((defect) => defect.key === "1111111111111111");
	assert.deepEqual(t2, {
		key: "1111111111111111", task: "T2", owner: "engine", category: "verification_failed",
		requirement: "R1.2", attempts: 3, findings: ["check exploded: boom-T2"],
	});
	const t3 = out.defects.find((defect) => defect.key === "2222222222222222");
	assert.equal(t3.task, "T3");
	assert.equal(t3.owner, "content");
	assert.equal(t3.category, "other");
	assert.equal(t3.requirement, "*");
	assert.equal(t3.attempts, 1);
	assert.equal(t3.findings.length, 1);
});

test("retro --json: R1.2 lists every task accepted after more than one attempt", (t) => {
	const root = fixture(t);
	assert.deepEqual(report(root, RUN_RETRIED).retried, [{ task: "T1", attempts: 2 }]);
});

test("retro --json: R1.3 lists tasks left failed, unknown or blocked, and the run's final state", (t) => {
	const root = fixture(t);
	const out = report(root, RUN_RETRIED);
	assert.equal(out.state, "cancelled");
	const unfinished = [...out.unfinished].sort((a, b) => (a.task < b.task ? -1 : 1));
	assert.deepEqual(unfinished, [
		{ task: "T2", state: "blocked" },
		{ task: "T3", state: "failed" },
	]);
});

test("retro --json: R1.1 to R1.3 a clean run reports no defects, no retries, nothing unfinished", (t) => {
	const root = fixture(t);
	const out = report(root, RUN_CLEAN);
	assert.equal(out.state, "ready_for_review");
	assert.deepEqual(out.defects, []);
	assert.deepEqual(out.retried, []);
	assert.deepEqual(out.unfinished, []);
});

test("retro --json: R1.1 to R1.3 a run with no tasks/ and no defects.json reports empty lists", (t) => {
	const root = fixture(t);
	const out = report(root, RUN_EMPTY);
	assert.equal(out.state, "cancelled");
	assert.deepEqual([out.defects, out.retried, out.unfinished], [[], [], []]);
});

test("retro: R1.4 an unknown run id exits non-zero naming the id and prints no report", (t) => {
	const root = fixture(t);
	for (const args of [["retro", RUN_UNKNOWN], ["retro", RUN_UNKNOWN, "--json"]]) {
		const { code, stdout, stderr } = aria(args, root);
		assert.notEqual(code, 0);
		assert.equal(stdout, "");
		assert.ok(stderr.includes(RUN_UNKNOWN), stderr);
		assert.doesNotMatch(stderr, /unknown command/i, "the command must exist");
	}
});

test("retro: R1.9 an invalid run id (../x) exits non-zero and prints no report", (t) => {
	const root = fixture(t);
	for (const id of ["../x", "..", "not-a-run", "../../etc"]) {
		for (const args of [["retro", id], ["retro", id, "--json"]]) {
			const { code, stdout, stderr } = aria(args, root);
			assert.notEqual(code, 0, `${id}: ${stdout}`);
			assert.equal(stdout, "", id);
			assert.notEqual(stderr, "", id);
			assert.doesNotMatch(stderr, /unknown command/i, "the command must exist");
		}
	}
});

test("retro: R1.5 changes no file or directory entry in the whole workspace, .git included", (t) => {
	const root = fixture(t);
	const before = snapshot(root);
	for (const args of [
		["retro", RUN_RETRIED], ["retro", RUN_RETRIED, "--json"],
		["retro", RUN_CLEAN], ["retro", RUN_EMPTY, "--json"],
	]) {
		assert.equal(aria(args, root).code, 0, args.join(" "));
	}
	for (const args of [["retro", RUN_UNKNOWN], ["retro", "../x"]]) aria(args, root);
	assert.equal(snapshot(root), before);
});

test("retro: R1.5 does not create tasks/ for a run that has none", (t) => {
	const root = fixture(t);
	assert.equal(aria(["retro", RUN_EMPTY], root).code, 0);
	assert.deepEqual(readdirSync(join(root, ".aria", "runs", RUN_EMPTY)).sort(), ["manifest.json"]);
});

test("retro: R1.6 the readable report is English and carries the same content", (t) => {
	const root = fixture(t);
	const { code, stdout, stderr } = aria(["retro", RUN_RETRIED], root);
	assert.equal(code, 0, stderr);
	assert.throws(() => JSON.parse(stdout));
	for (const needle of [
		RUN_RETRIED, GONE_SPEC, "cancelled", "T1", "T2", "T3", "engine", "content",
		"verification_failed", "R1.2", "boom-T2", "blocked", "failed",
	]) {
		assert.ok(stdout.includes(needle), `report lacks "${needle}":\n${stdout}`);
	}
});

test("retro: R1.6 a clean run still prints a report", (t) => {
	const root = fixture(t);
	const { code, stdout } = aria(["retro", RUN_CLEAN], root);
	assert.equal(code, 0);
	assert.ok(stdout.includes(RUN_CLEAN));
	assert.ok(stdout.includes("ready_for_review"));
});

test("retro: R1.7 a spec removed after the run does not change the report", (t) => {
	const root = fixture(t);
	// RUN_RETRIED names a spec directory that never existed; tasks come from
	// the task states recorded in the run.
	const out = report(root, RUN_RETRIED);
	assert.deepEqual(out.retried, [{ task: "T1", attempts: 2 }]);
	assert.equal(out.unfinished.length, 2);
	// A real spec edited or deleted after the run changes nothing either.
	const before = report(root, RUN_CLEAN);
	rmSync(join(root, "specs", "0001-fixture"), { recursive: true });
	assert.deepEqual(report(root, RUN_CLEAN), before);
});

test("retro: R1.8 the readable report escapes C0, DEL and C1 control characters", (t) => {
	const root = fixture(t);
	const { code, stdout } = aria(["retro", RUN_RETRIED], root);
	assert.equal(code, 0);
	// biome-ignore lint/suspicious/noControlCharactersInRegex: the point of the test
	assert.doesNotMatch(stdout, /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/);
	assert.ok(stdout.includes("bell"), "the finding text is still printed");
	assert.ok(stdout.includes("red"));
});

test("retro: R1.8 a DEL character in a finding is escaped too", (t) => {
	const root = fixture(t);
	writeJson(root, RUN_CLEAN, "tasks/T2.json", {
		task_id: "T2", state: "failed", attempt: 1, findings: ["del\u007fchar nul\u0000end"],
	});
	const { stdout } = aria(["retro", RUN_CLEAN], root);
	// biome-ignore lint/suspicious/noControlCharactersInRegex: the point of the test
	assert.doesNotMatch(stdout, /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/);
	assert.ok(stdout.includes("del"));
});

test("retro --json: R1.10 C1 characters appear as \\u escapes, the output stays valid JSON", (t) => {
	const root = fixture(t);
	const { code, stdout } = aria(["retro", RUN_RETRIED, "--json"], root);
	assert.equal(code, 0);
	// biome-ignore lint/suspicious/noControlCharactersInRegex: the point of the test
	assert.doesNotMatch(stdout, /[\u0080-\u009f]/);
	assert.ok(stdout.includes("\\u009b"), "U+009B is escaped");
	assert.ok(stdout.includes("\\u001b"), "U+001B is escaped");
	const parsed = JSON.parse(stdout);
	assert.ok(parsed.defects.find((defect) => defect.task === "T3").findings[0].includes(CSI));
});

// #52: an error message that quotes a manifest value reaches the terminal
// escaped, in `aria retro` and in `aria status`.
test("#52: a control sequence in a manifest's state is escaped in retro and status errors", (t) => {
	const root = workspace(t);
	const runId = "20261204T140000Z-eeeeee";
	const state = `x${ESC}]0;owned${ESC}\\ ${CSI}2J\u007f \u202eexe.txt\u2066`;
	writeJson(root, runId, "manifest.json", manifest(runId, GONE_SPEC, state));
	for (const args of [["retro", runId], ["status", runId], ["status", runId, "--json"]]) {
		const result = aria(args, root);
		assert.equal(result.code, 1, `${args.join(" ")}: ${result.stdout}${result.stderr}`);
		const text = result.stdout + result.stderr;
		assert.match(text, /unknown state/, args.join(" "));
		assert.doesNotMatch(text, /[\u001b\u007f\u009b\u202e\u2066]/, `${args.join(" ")} printed a raw control character`);
		assert.ok(text.includes("\\u202e"), `${args.join(" ")} shows the bidi override escaped: ${text}`);
		assert.ok(text.includes("\\u001b"), `${args.join(" ")} shows the escape: ${text}`);
	}
});
