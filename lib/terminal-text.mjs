// Text taken from a file the owner did not write by hand (a run's manifest, a
// --from config) is escaped before it reaches a terminal, so a control
// sequence in it is shown, never run.

// C0, DEL and C1 control characters.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g;

export function unicodeEscape(char) {
	return `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
}

// Every C0, DEL and C1 character as a visible \uXXXX escape.
export function escapeControl(text) {
	return String(text).replace(CONTROL_CHARACTERS, unicodeEscape);
}

// JSON.stringify escapes C0 but leaves DEL and C1 raw: this escapes them too.
export function jsonText(value) {
	return JSON.stringify(value).replace(/[\u007f-\u009f]/g, unicodeEscape);
}
