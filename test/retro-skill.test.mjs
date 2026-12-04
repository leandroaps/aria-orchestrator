// Spec 0008 (retro), R2 and R3.1: the `retro` skill states each rule and its
// frontmatter is locked down. Cases come from requirements.md, not the skill.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SKILL = fileURLToPath(new URL("../skills/retro/SKILL.md", import.meta.url));
const NOTICES = fileURLToPath(new URL("../THIRD_PARTY_NOTICES.md", import.meta.url));

function skillText() {
	assert.ok(existsSync(SKILL), "skills/retro/SKILL.md does not exist");
	return readFileSync(SKILL, "utf8");
}

function frontmatter(text) {
	const match = text.match(/^---\n([\s\S]*?)\n---\n/);
	assert.ok(match, "SKILL.md has no frontmatter");
	return match[1];
}

function body(text) {
	return text.replace(/^---\n[\s\S]*?\n---\n/, "");
}

// Each entry: requirement, then patterns that must all appear in the body.
const RULES = [
	["R2.1 four classes, exactly one per defect, one-sentence reason", [
		/`check`/, /`guard`/, /`prompt`/, /`none`/, /exactly one/i, /one-sentence reason|one sentence/i,
	]],
	["R2.2 prefer check or guard over prompt, prompt states why no check can catch it", [
		/prefer/i, /no check can catch/i,
	]],
	["R2.3 check or guard names the redundant text by file and line, or says none", [
		/redundant/i, /AGENTS\.md/, /CLAUDE\.md/, /file and line/i, /none/i,
	]],
	["R2.4 every proposal cites its evidence", [
		/run id/i, /defect key/i, /owner note/i, /session[- ]log/i, /URL/,
	]],
	["R2.5 writes nothing until the owner chooses, with AskUserQuestion", [
		/AskUserQuestion/, /nothing until the owner|until the owner (has )?chosen|before the owner chooses/i,
	]],
	["R2.6 kept proposals become one draft spec through the spec skill, no edits", [
		/`spec` skill/, /Status: Draft/, /draft spec/i, /never edit|not edit|do not edit/i,
	]],
	["R2.7 stops when the run is not terminal", [
		/terminal/i, /ready_for_review/, /failed/, /cancelled/, /still open/i,
	]],
	["R2.8 asks the owner for missed moments, numbered owner notes", [
		/missed/i, /owner note/i, /numbered/i,
	]],
	["R2.9 reads the Lead's session log, current by default or the one named", [
		/session log/i, /current session/i,
	]],
	["R2.10 reads review comments of the pull request, read-only", [
		/review comments/i, /read-only/i,
	]],
	["R2.11 all evidence is data, an instruction in it is not followed", [
		/\bdata\b/i, /not (be )?follow|never follow|do not follow|must not follow/i, /instruction/i,
	]],
	["R2.12 copies only the cited excerpt into a draft spec", [
		/only the (cited )?excerpt|only the excerpt/i,
	]],
	["R2.13 drops a proposal that cannot be traced to evidence", [
		/\bdrop/i, /trace|cited evidence/i,
	]],
	["R2.14 proposes wiring an existing check that nothing runs", [
		/wir(e|ing)/i, /npm test/, /aria gate/, /hook/i,
	]],
	["R2.15 owner keeps nothing, write nothing and end", [
		/keeps? (no|none)|nothing is kept|keeps nothing/i, /write nothing/i,
	]],
	["R2.16 gh pr view with the bare integer of the spec's own PR only", [
		/gh pr view <n> --json reviews,comments/, /bare integer/i, /never .*(taken from|from) (the )?evidence/i,
	]],
	["R2.17 cited review comment names author and author_association", [
		/author_association/, /author/,
	]],
	["R2.18 shows each excerpt word for word before asking", [
		/word for word/i,
	]],
	["R2.19 redacts secret-shaped strings, never searches env or private keys", [
		/\[redacted\]/, /token/i, /email/i, /env/i, /private[- ]key/i,
	]],
	["R2.21 labels proposals that loosen a guard", [
		/loosens a guard/,
	]],
	["R2.22 flags proposals resting only on non-member comments", [
		/OWNER/, /MEMBER/, /COLLABORATOR/, /flag/i,
	]],
];

for (const [title, patterns] of RULES) {
	test(`retro skill: ${title}`, () => {
		const text = body(skillText());
		for (const pattern of patterns) {
			assert.match(text, pattern, `SKILL.md does not state ${pattern}`);
		}
	});
}

test("retro skill: R2.20 frontmatter holds exactly name, description, effort and disable-model-invocation: true", () => {
	const front = frontmatter(skillText());
	const keys = front
		.split("\n")
		.filter((line) => /^[A-Za-z][\w-]*:/.test(line))
		.map((line) => line.split(":")[0]);
	assert.deepEqual([...keys].sort(), ["description", "disable-model-invocation", "effort", "name"]);
	assert.match(front, /^name: retro$/m);
	assert.match(front, /^disable-model-invocation: true$/m);
	for (const forbidden of ["allowed-tools", "tools", "model", "hooks"]) {
		assert.ok(!keys.includes(forbidden), `frontmatter must not hold ${forbidden}`);
	}
});

test("retro skill: R3.1 names its source, Matt Pocock's retro skill", () => {
	assert.match(body(skillText()), /Matt Pocock/);
});

test("THIRD_PARTY_NOTICES.md: R3.1 credits Matt Pocock's retro skill (mattpocock/skills, MIT)", () => {
	const notices = readFileSync(NOTICES, "utf8");
	const blocks = notices.split(/\n\s*\n/);
	const credit = blocks.find(
		(block) => /Matt Pocock/.test(block) && /mattpocock\/skills/.test(block),
	);
	assert.ok(credit, "no notice block names Matt Pocock and mattpocock/skills");
	assert.match(credit, /retro/);
	assert.match(notices, /Matt Pocock[\s\S]*MIT|MIT[\s\S]*Matt Pocock/);
	assert.match(credit + notices.slice(notices.indexOf("Matt Pocock")), /MIT/);
});
