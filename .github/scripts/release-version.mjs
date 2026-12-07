#!/usr/bin/env node
// Spec 0012: the version check (R1) and the release notes (R2.4) of this
// repository's own pipeline. No dependencies. Run from the repository root:
//
//   node .github/scripts/release-version.mjs check --base <ref>
//   node .github/scripts/release-version.mjs publish-info <notes-file>
//
// `check` runs every R1 rule on the working tree against the plugin.json at
// <ref>, prints one line per failed rule and exits 1 (R1.7). `publish-info`
// runs R1.1, R1.3 and R1.4 only, then writes `version=<v>` to $GITHUB_OUTPUT
// and the version's CHANGELOG section to <notes-file>; on a failure it writes
// nothing and exits 1 (R2.4). It never calls git or the GitHub API.

import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** [major, minor, patch] for MAJOR.MINOR.PATCH (digits only), else null. */
export function parseVersion(text) {
	if (typeof text !== "string") return null;
	const m = VERSION_RE.exec(text);
	return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Negative, zero or positive, by numeric semantic version order. */
export function compareVersions(a, b) {
	const pa = parseVersion(a);
	const pb = parseVersion(b);
	if (!pa || !pb) throw new Error(`not a version: ${pa ? b : a}`);
	for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
	return 0;
}

function escapeRe(text) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The body of the `## <version> — YYYY-MM-DD` section, trimmed, without its
 * heading and without the next `## ` heading. "" when there is none.
 */
export function changelogSection(text, version) {
	const lines = String(text).split(/\r?\n/);
	const heading = new RegExp(`^## ${escapeRe(version)} — \\d{4}-\\d{2}-\\d{2}\\s*$`);
	const start = lines.findIndex((line) => heading.test(line));
	if (start < 0) return "";
	const body = [];
	for (const line of lines.slice(start + 1)) {
		if (line.startsWith("## ")) break;
		body.push(line);
	}
	return body.join("\n").trim();
}

/** The non-empty, non-heading lines under `## Unreleased`. */
export function unreleasedEntries(text) {
	const lines = String(text).split(/\r?\n/);
	const start = lines.findIndex((line) => /^## Unreleased\s*$/.test(line));
	if (start < 0) return [];
	const entries = [];
	for (const line of lines.slice(start + 1)) {
		if (line.startsWith("## ")) break;
		if (line.trim() === "" || line.startsWith("#")) continue;
		entries.push(line);
	}
	return entries;
}

/** R1.1, R1.3 and R1.4: what a release needs to be published (R2.4). */
function publishFailures({ version, packageVersion, changelog }) {
	const failed = [];
	if (!parseVersion(version)) failed.push(`R1.1: version ${JSON.stringify(version)} is not MAJOR.MINOR.PATCH`);
	if (packageVersion !== version) {
		failed.push(`R1.3: package.json has ${JSON.stringify(packageVersion)}, plugin.json has ${JSON.stringify(version)}`);
	}
	if (!changelogSection(changelog, String(version))) {
		failed.push(`R1.4: CHANGELOG.md has no non-empty "## ${version} — YYYY-MM-DD" section`);
	}
	return failed;
}

/** Every failed R1 rule, as "R1.x: why" lines; [] when the release is consistent. */
export function checkRelease({ version, packageVersion, baseVersion, changelog, tagExists }) {
	const failed = publishFailures({ version, packageVersion, changelog });
	if (parseVersion(version)) {
		if (!parseVersion(baseVersion)) {
			failed.push(`R1.2: main's version ${JSON.stringify(baseVersion)} is not MAJOR.MINOR.PATCH`);
		} else if (compareVersions(version, baseVersion) <= 0) {
			failed.push(`R1.2: ${version} is not greater than main's ${baseVersion}`);
		}
	}
	const entries = unreleasedEntries(changelog);
	if (entries.length > 0) failed.push(`R1.5: "## Unreleased" still holds ${entries.length} line(s)`);
	if (tagExists) failed.push(`R1.6: tag v${version} already exists`);
	return failed.sort();
}

// ---------- CLI ----------

function readJson(path) {
	return JSON.parse(readFileSync(path, "utf8"));
}

function readTree() {
	return {
		version: readJson(".claude-plugin/plugin.json").version,
		packageVersion: readJson("package.json").version,
		changelog: readFileSync("CHANGELOG.md", "utf8"),
	};
}

function git(args) {
	return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function tagExists(version) {
	try {
		git(["rev-parse", "-q", "--verify", `refs/tags/v${version}`]);
		return true;
	} catch {
		return false;
	}
}

function fail(lines) {
	for (const line of lines) console.error(line);
	process.exit(1);
}

function check(argv) {
	const [flag, base] = argv;
	if (flag !== "--base" || !base || base.startsWith("-") || argv.length !== 2) {
		fail(["usage: release-version.mjs check --base <ref>"]);
	}
	let baseVersion;
	try {
		baseVersion = JSON.parse(git(["show", "--end-of-options", `${base}:.claude-plugin/plugin.json`])).version;
	} catch (error) {
		fail([`cannot read .claude-plugin/plugin.json at ${base}: ${error.message.split("\n")[0]}`]);
	}
	const tree = readTree();
	const exists = parseVersion(tree.version) ? tagExists(tree.version) : false;
	const failed = checkRelease({ ...tree, baseVersion, tagExists: exists });
	if (failed.length > 0) fail(failed);
	console.log(`version ${tree.version}: ok`);
}

function publishInfo(argv) {
	const [notesFile] = argv;
	if (!notesFile || argv.length !== 1) fail(["usage: release-version.mjs publish-info <notes-file>"]);
	const tree = readTree();
	const failed = publishFailures(tree);
	if (failed.length > 0) fail(failed);
	writeFileSync(notesFile, `${changelogSection(tree.changelog, tree.version)}\n`);
	const line = `version=${tree.version}\n`;
	if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, line);
	else process.stdout.write(line);
}

function main(argv) {
	const [command, ...rest] = argv;
	try {
		if (command === "check") return check(rest);
		if (command === "publish-info") return publishInfo(rest);
		fail(["usage: release-version.mjs check --base <ref> | publish-info <notes-file>"]);
	} catch (error) {
		fail([error.message]);
	}
}

const invoked = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (invoked) main(process.argv.slice(2));
