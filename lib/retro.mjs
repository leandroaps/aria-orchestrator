// `aria retro`: a read-only report of what a closed run recorded, the
// evidence the `retro` skill reasons over. It opens files for reading only
// and creates nothing; it imports no write path (spec 0008, R1.5).

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readDefects, readManifest, runPath } from "./run-state.mjs";

// C0, DEL and C1 control characters.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g;

function unicodeEscape(char) {
	return `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
}

function escapeControl(text) {
	return String(text).replace(CONTROL_CHARACTERS, unicodeEscape);
}

// JSON.stringify escapes C0 but leaves DEL and C1 raw (R1.10).
export function retroJson(report) {
	return JSON.stringify(report).replace(/[\u007f-\u009f]/g, unicodeEscape);
}

// Task states are read as the run recorded them: not `readTaskState`, which
// creates `tasks/`, and not the spec, which may have changed since (R1.5, R1.7).
function readTasks(root, runId) {
	const dir = join(runPath(root, runId), "tasks");
	if (!existsSync(dir)) return [];
	const tasks = [];
	for (const name of readdirSync(dir).filter((file) => file.endsWith(".json")).sort()) {
		const id = name.slice(0, -".json".length);
		try {
			const state = JSON.parse(readFileSync(join(dir, name), "utf8"));
			tasks.push({
				task: typeof state.task_id === "string" ? state.task_id : id,
				state: typeof state.state === "string" ? state.state : "unknown",
				attempt: Number.isInteger(state.attempt) ? state.attempt : 0,
				findings: Array.isArray(state.findings) ? state.findings.map(String) : [],
			});
		} catch {
			tasks.push({ task: id, state: "unknown", attempt: 0, findings: [] });
		}
	}
	return tasks;
}

export function retroReport(root, runId) {
	return collect(root, runId).report;
}

// The text report also prints the last findings of each unfinished task,
// which the JSON object does not carry.
export function retroText(root, runId) {
	const { report, tasks } = collect(root, runId);
	return renderRetro(report, tasks);
}

function collect(root, runId) {
	const manifest = readManifest(root, runId);
	const defects = readDefects(root, runId);
	const tasks = readTasks(root, runId);
	const byTask = new Map(tasks.map((entry) => [entry.task, entry]));
	const report = {
		run_id: manifest.run_id,
		spec: manifest.spec,
		state: manifest.state,
		defects: Object.entries(defects).map(([key, entry]) => ({
			key,
			task: entry.task,
			owner: entry.owner,
			category: entry.category,
			requirement: entry.requirement,
			attempts: Array.isArray(entry.attempts) ? entry.attempts.length : 0,
			findings: byTask.get(entry.task)?.findings ?? [],
		})),
		retried: tasks
			.filter((entry) => entry.state === "completed" && entry.attempt > 1)
			.map((entry) => ({ task: entry.task, attempts: entry.attempt })),
		unfinished: tasks
			.filter((entry) => entry.state !== "completed")
			.map((entry) => ({ task: entry.task, state: entry.state })),
	};
	return { report, tasks };
}

function renderRetro(report, tasks) {
	const lines = [
		`Retro of run ${escapeControl(report.run_id)} (${escapeControl(report.spec)}): ${escapeControl(report.state)}`,
	];
	lines.push(`Defects: ${report.defects.length}`);
	for (const defect of report.defects) {
		lines.push(
			`  ${escapeControl(defect.task)}  ${escapeControl(defect.owner)}  ${escapeControl(defect.category)}  ${escapeControl(defect.requirement)}  attempts: ${defect.attempts}`,
		);
		for (const finding of defect.findings) lines.push(`    - ${escapeControl(finding)}`);
	}
	lines.push(`Accepted after retries: ${report.retried.length}`);
	for (const entry of report.retried) {
		lines.push(`  ${escapeControl(entry.task)}  attempts: ${entry.attempts}`);
	}
	lines.push(`Unfinished: ${report.unfinished.length}`);
	for (const entry of report.unfinished) {
		lines.push(`  ${escapeControl(entry.task)}  ${escapeControl(entry.state)}`);
		const findings = tasks.find((task) => task.task === entry.task)?.findings ?? [];
		for (const finding of findings) lines.push(`    - ${escapeControl(finding)}`);
	}
	return lines;
}
