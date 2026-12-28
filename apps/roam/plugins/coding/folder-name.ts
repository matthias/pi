// The name of the folder a new project gets, from the project's name.

/** The longest folder name made, in characters. */
const LONGEST = 60;

/** German's spellings without its letters: "Müller" is `mueller`, never `muller`. */
const SPELLED: Readonly<Record<string, string>> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };

/**
 * Project name `name` as a folder's name: lower case, its words joined by `-`, Latin letters without their accents,
 * other scripts' letters kept ("Müller & Söhne" is `mueller-soehne`); "" when nothing in it can be one.
 */
export function folderNameOf(name: string): string {
	const plain = name
		.normalize("NFC")
		.toLowerCase()
		.replace(/[äöüß]/g, (letter) => SPELLED[letter]!)
		.normalize("NFD")
		// The accents alone: a Japanese or Hindi mark makes another letter.
		.replace(/[\u0300-\u036f]/g, "")
		.normalize("NFC")
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-");
	return [...plain.replace(/^-/, "")].slice(0, LONGEST).join("").replace(/-$/, "");
}
