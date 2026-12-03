// `aria init`: a proposed config from the repository, written safely.
// Spec 0005, R1.1 to R2.13 and R4.3. Fixture repositories are built in a
// temporary directory; no network, no model call.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	readlinkSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { main } from "../bin/aria.mjs";
import { normalizeConfig } from "../lib/config.mjs";

const TEMPLATE = JSON.parse(readFileSync(join(import.meta.dirname, "..", "templates", "aria.config.json"), "utf8"));
const PLAIN = { env: {}, isTTY: false, platform: "darwin" };
const PLUGIN_ROOT = join(import.meta.dirname, "..");

// A container holds the repository (`repo`) and a sibling `outside`, so a
// write that escapes the repository shows up in the snapshot.
function fixture(t, { files = {}, dirs = [], git = true } = {}) {
	const container = realpathSync(mkdtempSync(join(tmpdir(), "aria-init-")));
	t.after(() => rmSync(container, { recursive: true, force: true }));
	const root = join(container, "repo");
	const outside = join(container, "outside");
	mkdirSync(root);
	mkdirSync(outside);
	if (git) execFileSync("git", ["init", "-q"], { cwd: root, stdio: "ignore" });
	for (const dir of dirs) {
		mkdirSync(join(root, dir), { recursive: true });
		writeFileSync(join(root, dir, ".keep"), "");
	}
	for (const [path, body] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), body);
	}
	return { container, root, outside };
}

// Every entry under `dir` with its kind and bytes (or link target), ignoring
// git's own directory.
function snapshot(dir, base = dir, out = {}) {
	for (const name of readdirSync(dir).sort()) {
		const path = join(dir, name);
		const key = path.slice(base.length);
		if (key === "/repo/.git") continue;
		const stat = lstatSync(path);
		if (stat.isSymbolicLink()) out[key] = `link:${readlinkSync(path)}`;
		else if (stat.isDirectory()) {
			out[key] = "dir";
			snapshot(path, base, out);
		} else out[key] = `file:${readFileSync(path).toString("base64")}`;
	}
	return out;
}

function aria(argv, cwd) {
	const stdout = [];
	const stderr = [];
	const out = { stdout: (line) => stdout.push(line), stderr: (line) => stderr.push(line) };
	const code = main(argv, out, { cwd, pluginRoot: PLUGIN_ROOT, terminal: PLAIN });
	return {
		code,
		stdout: stdout.join("\n"),
		stderr: stderr.join("\n"),
		text: `${stdout.join("\n")}\n${stderr.join("\n")}`,
		json: () => JSON.parse(stdout.join("\n")),
	};
}

function proposal(root) {
	const result = aria(["init", "--dry-run", "--json"], root);
	assert.equal(result.code, 0, result.text);
	return result.json();
}

function fromFile(container, config) {
	const dir = mkdtempSync(join(container, "from-"));
	const path = join(dir, "adjusted.json");
	writeFileSync(path, typeof config === "string" ? config : JSON.stringify(config));
	return path;
}

function paths(config, agent) {
	return [...config.agents[agent].allowedPaths].sort();
}

// A refusal: exit 1, the whole container (repo and outside) unchanged.
function assertRefused(container, root, argv, mention) {
	const before = snapshot(container);
	const result = aria(argv, root);
	assert.equal(result.code, 1, result.text);
	assert.deepEqual(snapshot(container), before, "a refusal must leave the tree unchanged");
	if (mention) assert.ok(result.text.includes(mention), `output should name ${mention}: ${result.text}`);
	return result;
}

// --- R1: the proposal -----------------------------------------------------------

test("R1.1: --dry-run prints the proposal and every file, and writes nothing", (t) => {
	const { container, root } = fixture(t, { dirs: ["src", "test"], files: { "package.json": '{"scripts":{"test":"node --test"}}' } });
	const before = snapshot(container);
	const result = aria(["init", "--dry-run"], root);
	assert.equal(result.code, 0, result.text);
	assert.deepEqual(snapshot(container), before);
	for (const file of ["aria.config.json", ".gitignore", ".claude/agents/code.md"]) {
		assert.ok(result.stdout.includes(file), `${file} missing from: ${result.stdout}`);
	}
	assert.ok(result.stdout.includes("src/**"), "the proposed config is printed");
});

test("R1.2: --dry-run --json prints { ok, config, files, warnings }", (t) => {
	const { root } = fixture(t, { dirs: ["src"], files: { "package.json": '{"scripts":{"test":"node --test"}}' } });
	const out = proposal(root);
	assert.deepEqual(Object.keys(out).sort(), ["config", "files", "ok", "warnings"]);
	assert.equal(out.ok, true);
	assert.ok(Array.isArray(out.warnings));
	assert.ok(out.files.length > 0);
	for (const file of out.files) {
		assert.deepEqual(Object.keys(file).sort(), ["action", "path"]);
		assert.ok(["create", "append", "keep"].includes(file.action), file.action);
	}
	const byPath = Object.fromEntries(out.files.map((file) => [file.path, file.action]));
	assert.equal(byPath["aria.config.json"], "create");
	assert.equal(byPath[".gitignore"], "create");
	assert.equal(byPath[".claude/agents/code.md"], "create");
});

test("R1.3: the test agent gets each existing test directory", (t) => {
	const dirs = ["test", "tests", "__tests__", "spec", "e2e"];
	const all = fixture(t, { dirs });
	const config = proposal(all.root).config;
	assert.equal(config.agents.test.mode, "write");
	assert.equal(config.agents.test.category, "test");
	assert.deepEqual(paths(config, "test"), dirs.map((dir) => `${dir}/**`).sort());
	for (const dir of dirs) {
		const one = fixture(t, { dirs: [dir] });
		assert.deepEqual(paths(proposal(one.root).config, "test"), [`${dir}/**`]);
	}
});

test("R1.3: with no test directory the test agent gets test/**", (t) => {
	const { root } = fixture(t, { dirs: ["src"] });
	assert.deepEqual(proposal(root).config.agents.test.allowedPaths, ["test/**"]);
});

test("R1.4: the code agent gets each existing implementation directory", (t) => {
	const dirs = ["src", "lib", "app", "apps", "packages", "server", "client", "components", "pages", "cmd", "pkg", "internal"];
	const all = fixture(t, { dirs: [...dirs, "docs", "test"] });
	const config = proposal(all.root).config;
	assert.equal(config.agents.code.mode, "write");
	assert.equal(config.agents.code.category, "implementation");
	assert.deepEqual(paths(config, "code"), dirs.map((dir) => `${dir}/**`).sort());
	for (const dir of dirs) {
		const one = fixture(t, { dirs: [dir] });
		assert.deepEqual(paths(proposal(one.root).config, "code"), [`${dir}/**`], dir);
	}
});

test("R1.4: with no implementation directory the code agent gets src/**", (t) => {
	const { root } = fixture(t, { dirs: ["docs", "test"] });
	assert.deepEqual(proposal(root).config.agents.code.allowedPaths, ["src/**"]);
});

test("R1.5: a read-only security agent with no paths and no verification", (t) => {
	const { root } = fixture(t, { dirs: ["src"] });
	assert.deepEqual(proposal(root).config.agents.security, {
		mode: "read-only",
		category: "audit",
		allowedPaths: [],
		defaultVerification: [],
	});
});

function verificationOf(config) {
	return Object.fromEntries(
		Object.entries(config.agents)
			.filter(([, agent]) => agent.mode === "write")
			.map(([name, agent]) => [name, agent.defaultVerification]),
	);
}

const NPM_TEST = '{"scripts":{"test":"node --test"}}';
const NPM_PLACEHOLDER = '{"scripts":{"test":"echo \\"Error: no test specified\\" && exit 1"}}';

test("R1.6: package.json test script gives npm test, pnpm test with pnpm-lock, yarn test with yarn.lock", (t) => {
	const cases = [
		[{ "package.json": NPM_TEST }, "npm test"],
		[{ "package.json": NPM_TEST, "pnpm-lock.yaml": "" }, "pnpm test"],
		[{ "package.json": NPM_TEST, "yarn.lock": "" }, "yarn test"],
	];
	for (const [files, command] of cases) {
		const { root } = fixture(t, { dirs: ["src"], files });
		const verification = verificationOf(proposal(root).config);
		assert.deepEqual(verification, { code: [command], test: [command] }, command);
	}
});

test("R1.6: a Makefile test target gives make test", (t) => {
	const { root } = fixture(t, { dirs: ["src"], files: { Makefile: "build:\n\tcc x.c\n\ntest:\n\t./run\n" } });
	assert.deepEqual(verificationOf(proposal(root).config), { code: ["make test"], test: ["make test"] });
});

test("R1.6: Cargo.toml gives cargo test, go.mod gives go test ./...", (t) => {
	const cargo = fixture(t, { dirs: ["src"], files: { "Cargo.toml": "[package]\n" } });
	assert.deepEqual(verificationOf(proposal(cargo.root).config), { code: ["cargo test"], test: ["cargo test"] });
	const go = fixture(t, { dirs: ["cmd"], files: { "go.mod": "module x\n" } });
	assert.deepEqual(verificationOf(proposal(go.root).config), { code: ["go test ./..."], test: ["go test ./..."] });
});

test("R1.6: the detection order is package.json, Makefile, Cargo.toml, go.mod", (t) => {
	const files = { "package.json": NPM_TEST, Makefile: "test:\n\t./run\n", "Cargo.toml": "", "go.mod": "" };
	const order = [
		["package.json", "npm test"],
		["Makefile", "make test"],
		["Cargo.toml", "cargo test"],
		["go.mod", "go test ./..."],
	];
	for (const [file, command] of order) {
		const { root } = fixture(t, { dirs: ["src"], files });
		assert.deepEqual(verificationOf(proposal(root).config).code, [command], `with ${file} present`);
		delete files[file];
	}
});

test("R1.6: npm's placeholder script and a Makefile without a test target are skipped", (t) => {
	const placeholder = fixture(t, { dirs: ["src"], files: { "package.json": NPM_PLACEHOLDER, "Cargo.toml": "" } });
	assert.deepEqual(verificationOf(proposal(placeholder.root).config).code, ["cargo test"]);
	const noTarget = fixture(t, { dirs: ["src"], files: { Makefile: "build:\n\tcc x.c\n", "go.mod": "" } });
	assert.deepEqual(verificationOf(proposal(noTarget.root).config).code, ["go test ./..."]);
});

test("R1.7: no test command gives empty verification and a warning", (t) => {
	for (const files of [{}, { "package.json": NPM_PLACEHOLDER }]) {
		const { root } = fixture(t, { dirs: ["src"], files });
		const out = proposal(root);
		assert.deepEqual(verificationOf(out.config), { code: [], test: [] });
		assert.ok(
			out.warnings.some((warning) => /no test command/i.test(warning)),
			JSON.stringify(out.warnings),
		);
	}
});

test("R1.7: a found test command gives no such warning", (t) => {
	const { root } = fixture(t, { dirs: ["src"], files: { "package.json": NPM_TEST } });
	assert.equal(proposal(root).warnings.some((warning) => /no test command/i.test(warning)), false);
});

test("R1.8: $schema from the template, version 1, locale en, specs.dir specs", (t) => {
	const { root } = fixture(t, { dirs: ["src"] });
	const config = proposal(root).config;
	assert.equal(config.$schema, TEMPLATE.$schema);
	assert.equal(config.version, 1);
	assert.equal(config.locale, "en");
	assert.equal(config.specs.dir, "specs");
});

test("R1.9: the proposed config passes the validation of aria validate config", (t) => {
	for (const files of [{}, { "package.json": NPM_TEST }]) {
		const { root } = fixture(t, { dirs: ["src", "test"], files });
		assert.doesNotThrow(() => normalizeConfig(proposal(root).config));
		const written = aria(["init"], root);
		assert.equal(written.code, 0, written.text);
		const validated = aria(["validate", "config"], root);
		assert.equal(validated.code, 0, validated.text);
	}
});

// --- R2: writing safely -------------------------------------------------------------

test("R2.1: aria init writes the proposal to aria.config.json at the git top level and exits 0", (t) => {
	const { root } = fixture(t, { dirs: ["src", "test", "sub"], files: { "package.json": NPM_TEST } });
	const expected = proposal(root).config;
	const result = aria(["init"], join(root, "sub"));
	assert.equal(result.code, 0, result.text);
	assert.deepEqual(JSON.parse(readFileSync(join(root, "aria.config.json"), "utf8")), expected);
	assert.equal(existsSync(join(root, "sub", "aria.config.json")), false);
});

test("R2.2: .gitignore is created with .aria/ when missing", (t) => {
	const { root } = fixture(t, { dirs: ["src"] });
	assert.equal(aria(["init"], root).code, 0);
	assert.ok(readFileSync(join(root, ".gitignore"), "utf8").split("\n").includes(".aria/"));
});

test("R2.2: .aria/ is appended to a .gitignore that does not ignore it, keeping what was there", (t) => {
	for (const original of ["node_modules/\n", "node_modules/", "node_modules/\n.aria-old/\n.aria/cache\n"]) {
		const { root } = fixture(t, { dirs: ["src"], files: { ".gitignore": original } });
		const actions = Object.fromEntries(proposal(root).files.map((file) => [file.path, file.action]));
		assert.equal(actions[".gitignore"], "append");
		assert.equal(aria(["init"], root).code, 0);
		const after = readFileSync(join(root, ".gitignore"), "utf8");
		assert.ok(after.startsWith(original), "existing content is kept");
		assert.ok(after.split("\n").includes(".aria/"), JSON.stringify(after));
	}
});

test("R2.2: a .gitignore that already ignores .aria/ is kept byte for byte", (t) => {
	for (const line of [".aria", ".aria/", "/.aria", "/.aria/", "  .aria/  "]) {
		const original = `node_modules/\n${line}\n`;
		const { root } = fixture(t, { dirs: ["src"], files: { ".gitignore": original } });
		const actions = Object.fromEntries(proposal(root).files.map((file) => [file.path, file.action]));
		assert.equal(actions[".gitignore"], "keep", JSON.stringify(line));
		assert.equal(aria(["init"], root).code, 0);
		assert.equal(readFileSync(join(root, ".gitignore"), "utf8"), original);
	}
});

test("R2.3: an agent file for each write agent other than test, with the territory", (t) => {
	const { root } = fixture(t, { dirs: ["src", "lib", "test"] });
	assert.equal(aria(["init"], root).code, 0);
	const body = readFileSync(join(root, ".claude/agents/code.md"), "utf8");
	const frontmatter = body.match(/^---\n([\s\S]*?)\n---\n/);
	assert.ok(frontmatter, "frontmatter present");
	for (const key of ["name", "description", "model", "effort", "tools"]) {
		assert.match(frontmatter[1], new RegExp(`^${key}:`, "m"), key);
	}
	assert.match(frontmatter[1], /^name: code$/m);
	assert.match(frontmatter[1], /^model: sonnet$/m);
	assert.match(frontmatter[1], /^effort: medium$/m);
	assert.ok(body.includes("`src/**`") && body.includes("`lib/**`"), "names the territory");
	assert.equal(existsSync(join(root, ".claude/agents/test.md")), false);
	assert.equal(existsSync(join(root, ".claude/agents/security.md")), false);
});

test("R2.3: every write agent of the config other than test gets a file", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"] });
	const config = proposal(root).config;
	config.agents.backend = { mode: "write", category: "implementation", allowedPaths: ["api/**"], defaultVerification: [] };
	config.agents.web = { mode: "write", category: "implementation", allowedPaths: ["web/**"], defaultVerification: [] };
	const from = fromFile(container, config);
	assert.equal(aria(["init", "--from", from], root).code, 0);
	for (const name of ["code", "backend", "web"]) assert.ok(existsSync(join(root, `.claude/agents/${name}.md`)), name);
	assert.equal(existsSync(join(root, ".claude/agents/test.md")), false);
	assert.equal(existsSync(join(root, ".claude/agents/security.md")), false);
});

test("R2.4: an existing agent file is left unchanged and reported as keep", (t) => {
	const mine = "---\nname: code\n---\nmy own agent\n";
	const { root } = fixture(t, { dirs: ["src"], files: { ".claude/agents/code.md": mine } });
	const actions = Object.fromEntries(proposal(root).files.map((file) => [file.path, file.action]));
	assert.equal(actions[".claude/agents/code.md"], "keep");
	assert.equal(aria(["init"], root).code, 0);
	assert.equal(readFileSync(join(root, ".claude/agents/code.md"), "utf8"), mine);
});

test("R2.5: an existing aria.config.json is refused, with and without --dry-run", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"], files: { "aria.config.json": "{}\n", ".gitignore": "node_modules/\n" } });
	for (const argv of [["init"], ["init", "--dry-run"], ["init", "--dry-run", "--json"], ["init", "--json"]]) {
		assertRefused(container, root, argv, "aria.config.json");
	}
	const json = aria(["init", "--json"], root).json();
	assert.equal(json.ok, false);
	assert.ok(Array.isArray(json.problems) && json.problems.length > 0);
});

test("R2.6: --from uses that file's config in place of the inferred one", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"] });
	const config = proposal(root).config;
	config.agents.code.allowedPaths = ["only/here/**"];
	const from = fromFile(container, config);
	const dry = aria(["init", "--from", from, "--dry-run", "--json"], root);
	assert.equal(dry.code, 0, dry.text);
	assert.deepEqual(dry.json().config.agents.code.allowedPaths, ["only/here/**"]);
	assert.equal(existsSync(join(root, "aria.config.json")), false);
	assert.equal(aria(["init", "--from", from], root).code, 0);
	assert.deepEqual(JSON.parse(readFileSync(join(root, "aria.config.json"), "utf8")).agents.code.allowedPaths, ["only/here/**"]);
	assert.ok(existsSync(join(root, ".claude/agents/code.md")));
	assert.ok(readFileSync(join(root, ".gitignore"), "utf8").includes(".aria/"));
});

test("R2.6: R2.5 still applies with --from", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"], files: { "aria.config.json": "{}\n" } });
	const from = fromFile(container, TEMPLATE);
	assertRefused(container, root, ["init", "--from", from], "aria.config.json");
});

test("R2.7: an invalid --from config lists every problem and writes nothing", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
	const config = proposal(root).config;
	config.version = 2;
	config.agents.code.mode = "sideways";
	const from = fromFile(container, config);
	const result = assertRefused(container, root, ["init", "--from", from, "--json"]);
	const json = result.json();
	assert.equal(json.ok, false);
	assert.ok(json.problems.length >= 2, JSON.stringify(json.problems));
	assertRefused(container, root, ["init", "--from", from, "--dry-run"]);
});

test("R2.7: a --from file that is not JSON, or is missing, is refused with nothing written", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
	assertRefused(container, root, ["init", "--from", fromFile(container, "{ not json")]);
	assertRefused(container, root, ["init", "--from", join(container, "missing.json")]);
});

test("R2.8: outside a git repository aria init exits 1 and writes nothing", (t) => {
	const { container, root } = fixture(t, { dirs: ["src"], git: false });
	assertRefused(container, root, ["init"]);
	assertRefused(container, root, ["init", "--dry-run"]);
});

function adjusted(fx, mutate) {
	const config = proposal(fx.root).config;
	mutate(config);
	return fromFile(fx.container, config);
}

test("R2.10: agent names with ../, /, an uppercase letter or a newline are refused", (t) => {
	for (const name of ["../../outside/evil", "../evil", "a/b", "Code", "x\nname: y", "-lead", "1a"]) {
		const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
		const from = adjusted(fx, (config) => {
			config.agents[name] = { mode: "write", category: "implementation", allowedPaths: ["x/**"], defaultVerification: [] };
		});
		const mention = name.includes("\n") ? undefined : name;
		assertRefused(fx.container, fx.root, ["init", "--from", from], mention);
		assertRefused(fx.container, fx.root, ["init", "--from", from, "--dry-run"], mention);
	}
});

test("R2.11: .claude/agents as a symbolic link to a directory outside is refused", (t) => {
	const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
	mkdirSync(join(fx.root, ".claude"));
	symlinkSync(fx.outside, join(fx.root, ".claude", "agents"));
	assertRefused(fx.container, fx.root, ["init"], ".claude/agents");
	assert.deepEqual(readdirSync(fx.outside), []);
});

test("R2.11: .claude as a symbolic link to a directory outside is refused", (t) => {
	const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
	symlinkSync(fx.outside, join(fx.root, ".claude"));
	assertRefused(fx.container, fx.root, ["init"], ".claude");
	assert.deepEqual(readdirSync(fx.outside), []);
});

test("R2.11: aria.config.json as a dangling symbolic link is refused", (t) => {
	const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
	symlinkSync(join(fx.outside, "planted.json"), join(fx.root, "aria.config.json"));
	assertRefused(fx.container, fx.root, ["init"], "aria.config.json");
	assert.equal(existsSync(join(fx.outside, "planted.json")), false);
});

test("R2.11: .gitignore as a dangling symbolic link is refused", (t) => {
	const fx = fixture(t, { dirs: ["src"] });
	symlinkSync(join(fx.outside, "planted-ignore"), join(fx.root, ".gitignore"));
	assertRefused(fx.container, fx.root, ["init"], ".gitignore");
	assert.equal(existsSync(join(fx.outside, "planted-ignore")), false);
});

test("R2.11: a symbolic link agent file is refused", (t) => {
	const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
	mkdirSync(join(fx.root, ".claude", "agents"), { recursive: true });
	symlinkSync(join(fx.outside, "planted.md"), join(fx.root, ".claude", "agents", "code.md"));
	assertRefused(fx.container, fx.root, ["init"], "code.md");
	assert.equal(existsSync(join(fx.outside, "planted.md")), false);
});

test("R2.12: writeInit fails and does not overwrite when a target appears after planInit", async (t) => {
	const { planInit, writeInit } = await import("../lib/init.mjs");
	for (const target of [".claude/agents/code.md", "aria.config.json"]) {
		const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
		const config = proposal(fx.root).config;
		const plan = planInit(fx.root, config);
		assert.deepEqual(plan.problems, []);
		mkdirSync(dirname(join(fx.root, target)), { recursive: true });
		writeFileSync(join(fx.root, target), "appeared after the checks\n");
		assert.throws(() => writeInit(fx.root, plan));
		assert.equal(readFileSync(join(fx.root, target), "utf8"), "appeared after the checks\n");
	}
});

test("R2.13: a newline or control character in allowedPaths or defaultVerification is refused", (t) => {
	const bad = ["src/**\n- injected", "src/\u0001x", "src/\tx", "src/\u007fx"];
	for (const value of bad) {
		for (const field of ["allowedPaths", "defaultVerification"]) {
			const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/\n" } });
			const from = adjusted(fx, (config) => {
				config.agents.code[field] = [value];
			});
			assertRefused(fx.container, fx.root, ["init", "--from", from], "code");
			assertRefused(fx.container, fx.root, ["init", "--from", from, "--dry-run"], "code");
		}
	}
});

test("R2.9: every refusal happens before the first file, .gitignore included", (t) => {
	// An invalid config with a .gitignore that would be appended to.
	const fx = fixture(t, { dirs: ["src"], files: { ".gitignore": "node_modules/" } });
	const from = adjusted(fx, (config) => {
		config.agents.code.defaultVerification = ["ok", "bad\nline"];
	});
	assertRefused(fx.container, fx.root, ["init", "--from", from]);
	assert.equal(readFileSync(join(fx.root, ".gitignore"), "utf8"), "node_modules/");
});

// --- R4.3: the missing-config hint --------------------------------------------------------

test("R4.3: the missing-config error names /aria-orchestrator:setup and aria init", (t) => {
	const { root } = fixture(t, { dirs: ["src"] });
	const result = aria(["validate", "config"], root);
	assert.equal(result.code, 1, result.text);
	assert.ok(result.text.includes("/aria-orchestrator:setup"), result.text);
	assert.ok(result.text.includes("aria init"), result.text);
});
