// Spec 0012: the version check and the release notes of
// `.github/scripts/release-version.mjs`. The pure functions are imported; the
// CLI runs with `node` against temporary git repositories built only through
// the `git()` helper (SEC-0012-P5): every spawn has an explicit `cwd` inside
// the temporary repository and a temporary `GITHUB_OUTPUT`.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, writeFile } from "./helpers/workspace.mjs";

const SCRIPT_URL = new URL("../.github/scripts/release-version.mjs", import.meta.url);
const SCRIPT = fileURLToPath(SCRIPT_URL);
const REAL_CHANGELOG = readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8");

const lib = await import(SCRIPT_URL.href);

const BASE = "0.2.3";
const NEXT = "0.2.4";

function changelog({ unreleased = "", version = NEXT, body = "Ships the thing.\n", date = "2026-12-08" } = {}) {
	const head = version ? `## ${version} — ${date}\n\n${body}\n` : "";
	return `# Changelog\n\n## Unreleased\n\n${unreleased}${head}## ${BASE} — 2026-12-07\n\nOld release notes.\n`;
}

function good(overrides = {}) {
	return {
		version: NEXT,
		packageVersion: NEXT,
		baseVersion: BASE,
		changelog: changelog(),
		tagExists: false,
		...overrides,
	};
}

// The failed rules as ids ("R1.2"), whether entries are strings or objects.
function rules(failed) {
	assert.ok(Array.isArray(failed), "checkRelease returns a list");
	return failed.map((entry) => {
		if (typeof entry === "string") return entry.match(/^R\d+\.\d+/)?.[0] ?? entry;
		return entry.rule ?? entry.id;
	});
}

// ---------- pure functions ----------

test("R1.1 parseVersion accepts MAJOR.MINOR.PATCH and nothing else", () => {
	assert.ok(lib.parseVersion("0.2.4"));
	assert.ok(lib.parseVersion("10.20.30"));
	for (const bad of ["1.2", "1.2.3.4", "v1.2.3", "1.2.3-rc1", "1.2.3+b", "1.x.3", "", " 1.2.3", "1.2.3\n", "../1.2.3", "1.2.3;id"]) {
		assert.ok(!lib.parseVersion(bad), `refused: ${JSON.stringify(bad)}`);
	}
});

test("R1.2 compareVersions orders by number, not by text", () => {
	assert.ok(lib.compareVersions("0.2.4", "0.2.3") > 0);
	assert.ok(lib.compareVersions("0.2.3", "0.2.4") < 0);
	assert.equal(lib.compareVersions("0.2.3", "0.2.3"), 0);
	assert.ok(lib.compareVersions("0.10.0", "0.9.9") > 0);
	assert.ok(lib.compareVersions("1.0.0", "0.99.99") > 0);
	assert.ok(lib.compareVersions("0.2.10", "0.2.9") > 0);
});

test("R1.4 changelogSection returns the section without the next heading", () => {
	const section = lib.changelogSection(REAL_CHANGELOG, "0.2.2");
	assert.match(section, /\S/);
	assert.ok(!section.includes("## 0.2.1"), "stops at the next heading");
	assert.ok(!section.includes("## 0.2.3"), "does not start earlier");
	assert.ok(!section.includes("## 0.2.2"), "heading is not part of the notes");
});

test("R1.4 changelogSection of a missing or empty section has no text", () => {
	assert.ok(!lib.changelogSection(changelog({ version: "" }), NEXT)?.trim());
	assert.ok(!lib.changelogSection(changelog({ body: "" }), NEXT)?.trim());
	assert.ok(!lib.changelogSection(changelog(), "9.9.9")?.trim());
});

test("R1.5 unreleasedEntries lists entries under Unreleased only", () => {
	assert.equal(lib.unreleasedEntries(changelog()).length, 0);
	assert.equal(lib.unreleasedEntries(changelog({ unreleased: "### Added\n\n" })).length, 0);
	assert.ok(lib.unreleasedEntries(changelog({ unreleased: "- A new entry.\n\n" })).length > 0);
	assert.ok(lib.unreleasedEntries(changelog({ unreleased: "### Fixed\n\n- A fix.\n\n" })).length > 0);
	// Entries of released versions are not Unreleased entries.
	assert.equal(lib.unreleasedEntries("# Changelog\n\n## Unreleased\n\n## 0.2.3 — 2026-12-07\n\n- Old entry.\n").length, 0);
});

test("R1.1 to R1.6 checkRelease passes a consistent release", () => {
	assert.deepEqual(rules(lib.checkRelease(good())), []);
});

test("R1.1 checkRelease fails a version that is not MAJOR.MINOR.PATCH", () => {
	for (const bad of ["0.2", "v0.2.4", "0.2.4-rc1"]) {
		const failed = rules(lib.checkRelease(good({ version: bad, packageVersion: bad })));
		assert.ok(failed.includes("R1.1"), `R1.1 for ${bad}: ${failed}`);
	}
});

test("R1.2 checkRelease fails a version not greater than main's", () => {
	for (const same of [BASE, "0.2.2", "0.1.9"]) {
		const failed = rules(
			lib.checkRelease(good({ version: same, packageVersion: same, changelog: changelog({ version: same }) })),
		);
		assert.deepEqual(failed, ["R1.2"], `version ${same}`);
	}
	assert.deepEqual(rules(lib.checkRelease(good({ version: "0.10.0", packageVersion: "0.10.0", baseVersion: "0.9.0", changelog: changelog({ version: "0.10.0" }) }))), []);
});

test("R1.3 checkRelease fails when package.json differs", () => {
	assert.deepEqual(rules(lib.checkRelease(good({ packageVersion: BASE }))), ["R1.3"]);
});

test("R1.4 checkRelease fails without a dated heading or with an empty section", () => {
	assert.deepEqual(rules(lib.checkRelease(good({ changelog: changelog({ version: "" }) }))), ["R1.4"]);
	assert.deepEqual(rules(lib.checkRelease(good({ changelog: changelog({ body: "" }) }))), ["R1.4"]);
	assert.deepEqual(rules(lib.checkRelease(good({ changelog: changelog({ date: "soon" }) }))), ["R1.4"]);
});

test("R1.5 checkRelease fails when Unreleased holds an entry", () => {
	assert.deepEqual(rules(lib.checkRelease(good({ changelog: changelog({ unreleased: "- Left behind.\n\n" }) }))), ["R1.5"]);
});

test("R1.6 checkRelease fails when the tag exists", () => {
	assert.deepEqual(rules(lib.checkRelease(good({ tagExists: true }))), ["R1.6"]);
});

test("R1.7 checkRelease reports every failed rule at once", () => {
	const failed = rules(
		lib.checkRelease(
			good({ packageVersion: BASE, tagExists: true, changelog: changelog({ unreleased: "- Left.\n\n", version: "" }) }),
		),
	);
	for (const id of ["R1.3", "R1.4", "R1.5", "R1.6"]) assert.ok(failed.includes(id), `${id} in ${failed}`);
});

// ---------- CLI against temporary git repositories ----------

function repo(t, { version = NEXT, packageVersion = version, log = changelog(), tag = false, base = BASE } = {}) {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), "aria-release-test-")));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const manifest = (v) => `${JSON.stringify({ name: "fixture", version: v }, null, 2)}\n`;
	git(dir, ["init", "-q", "-b", "main"]);
	writeFile(dir, ".claude-plugin/plugin.json", manifest(base));
	writeFile(dir, "package.json", manifest(base));
	writeFile(dir, "CHANGELOG.md", `# Changelog\n\n## Unreleased\n\n## ${base} — 2026-12-07\n\nOld release notes.\n`);
	git(dir, ["add", "-A"]);
	git(dir, ["commit", "-q", "-m", "base"]);
	git(dir, ["checkout", "-q", "-b", "feature"]);
	writeFile(dir, ".claude-plugin/plugin.json", manifest(version));
	writeFile(dir, "package.json", manifest(packageVersion));
	writeFile(dir, "CHANGELOG.md", log);
	git(dir, ["add", "-A"]);
	git(dir, ["commit", "-q", "-m", "change"]);
	if (tag) git(dir, ["tag", `v${version}`]);
	return dir;
}

function run(dir, args) {
	const out = join(dir, ".git", "github-output.txt");
	writeFileSync(out, "");
	const result = spawnSync(process.execPath, [SCRIPT, ...args], {
		cwd: dir,
		encoding: "utf8",
		env: { ...process.env, GITHUB_OUTPUT: out, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
	});
	return { ...result, text: `${result.stdout}${result.stderr}`, output: readFileSync(out, "utf8") };
}

test("R1.1 to R1.7 check passes a consistent pull request", (t) => {
	const dir = repo(t);
	const result = run(dir, ["check", "--base", "main"]);
	assert.equal(result.status, 0, result.text);
});

const CHECK_CASES = [
	["R1.1", { version: "0.2", packageVersion: "0.2", log: changelog({ version: "0.2" }) }],
	["R1.2", { version: BASE, log: changelog({ version: BASE }) }],
	["R1.3", { packageVersion: BASE }],
	["R1.4", { log: changelog({ version: "" }) }],
	["R1.4", { log: changelog({ body: "" }) }],
	["R1.5", { log: changelog({ unreleased: "- Left behind.\n\n" }) }],
	["R1.6", { tag: true }],
];

for (const [rule, options] of CHECK_CASES) {
	test(`${rule} check exits non-zero and prints ${rule} (${Object.keys(options).join(",")})`, (t) => {
		const dir = repo(t, options);
		const result = run(dir, ["check", "--base", "main"]);
		assert.notEqual(result.status, 0, result.text);
		assert.match(result.text, new RegExp(`\\b${rule.replace(".", "\\.")}\\b`));
		for (const other of ["R1.1", "R1.2", "R1.3", "R1.5", "R1.6"]) {
			if (other === rule) continue;
			if (rule === "R1.1" && other === "R1.2") continue;
			assert.doesNotMatch(result.text, new RegExp(`\\b${other.replace(".", "\\.")}\\b`), `only ${rule} is reported`);
		}
	});
}

test("R1.7 check prints every failed rule on a multiple failure", (t) => {
	const dir = repo(t, { packageVersion: BASE, tag: true, log: changelog({ unreleased: "- Left.\n\n" }) });
	const result = run(dir, ["check", "--base", "main"]);
	assert.notEqual(result.status, 0);
	for (const id of ["R1.3", "R1.5", "R1.6"]) assert.match(result.text, new RegExp(id.replace(".", "\\.")));
});

test("R1.7 check refuses a base ref that is not a ref", (t) => {
	const dir = repo(t);
	const result = run(dir, ["check", "--base", "--output=/dev/null"]);
	assert.notEqual(result.status, 0);
});

test("R2.4 publish-info writes the version and the notes of a good release", (t) => {
	const dir = repo(t);
	const notes = join(dir, ".git", "notes.md");
	const result = run(dir, ["publish-info", notes]);
	assert.equal(result.status, 0, result.text);
	assert.match(result.output, new RegExp(`^version=${NEXT.replaceAll(".", "\\.")}$`, "m"));
	const text = readFileSync(notes, "utf8");
	assert.match(text, /Ships the thing\./);
	assert.ok(!text.includes("Old release notes."), "only the version's section");
	assert.ok(!text.includes("## "), "no heading in the notes");
});

const PUBLISH_FAILS = [
	["R1.1", { version: "0.2", packageVersion: "0.2", log: changelog({ version: "0.2" }) }],
	["R1.3", { packageVersion: BASE }],
	["R1.4 missing heading", { log: changelog({ version: "" }) }],
	["R1.4 empty section", { log: changelog({ body: "" }) }],
];

for (const [name, options] of PUBLISH_FAILS) {
	test(`R2.4 publish-info exits 1 and writes nothing on ${name}`, (t) => {
		const dir = repo(t, options);
		const notes = join(dir, ".git", "notes.md");
		const result = run(dir, ["publish-info", notes]);
		assert.equal(result.status, 1, result.text);
		assert.ok(!existsSync(notes), "no notes file");
		assert.doesNotMatch(result.output, /version=/, "no version output");
	});
}

test("R2.4 publish-info checks only R1.1, R1.3 and R1.4", (t) => {
	// Not greater than main, an Unreleased entry and an existing tag do not stop it (R2.3 handles the tag).
	const dir = repo(t, { version: BASE, log: changelog({ version: BASE, unreleased: "- Left.\n\n" }), tag: true });
	const notes = join(dir, ".git", "notes.md");
	const result = run(dir, ["publish-info", notes]);
	assert.equal(result.status, 0, result.text);
	assert.ok(existsSync(notes));
});
