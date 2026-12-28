// A project's name as its folder's (`folderNameOf`): plain words joined by `-`, never a path.

import assert from "node:assert/strict";
import { it } from "node:test";
import { folderNameOf } from "../folder-name.ts";

it("names a project's folder after it", () => {
	const cases: readonly (readonly [string, string])[] = [
		["Webshop", "webshop"],
		["  Müller & Söhne: Straßenfest 2027 ", "mueller-soehne-strassenfest-2027"],
		["Müller".normalize("NFD"), "mueller"],
		["Café Olé", "cafe-ole"],
		["バグ修正", "バグ修正"],
		["../../etc", "etc"],
		["C:\\Users", "c-users"],
		["🎉", ""],
		["", ""],
		[`${"a".repeat(59)} b`, "a".repeat(59)],
	];
	for (const [name, folder] of cases) assert.equal(folderNameOf(name), folder, name);
});
