// Text taken from a file the owner did not write by hand (a run's manifest, a
// --from config) is escaped before it reaches a terminal, so a control
// sequence in it is shown, never run.

// C0, DEL and C1 control characters, and the bidi embeddings, overrides and
// isolates (U+202A-U+202E, U+2066-U+2069), which could reorder a line.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

export function unicodeEscape(char) {
	return `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
}

// Every C0, DEL, C1 and bidi control character as a visible \uXXXX escape.
export function escapeControl(text) {
	return String(text).replace(CONTROL_CHARACTERS, unicodeEscape);
}

// JSON.stringify escapes C0 but leaves DEL, C1 and the bidi controls raw:
// this escapes them too.
export function jsonText(value) {
	return JSON.stringify(value).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, unicodeEscape);
}
