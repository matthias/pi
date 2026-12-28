// The project's make form (`project-make.tsx`), its folder a path under the name to type in, its button opening the
// machine's folders in a sheet. Its machine (Astra's round-1 case of
// ERNDL-1537): a folder the reader picked on another machine (the box) stays picked
// when that machine's row leaves the live list (here its box is removed): the line says the machine is no longer here,
// and the make sends it, so the server's machine rule refuses it; the project is never made on This device instead.
// Its model, at both widths: the one shown (the nearest defaults the person reads) is sent, never left to the server's
// nearest defaults, which may be ones the person can't read, and Make waits while the nearest readable defaults are
// listed but not read yet.

import assert from "node:assert/strict";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, type OpenedPage, PHONE, pageWorld, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { codingWorld } from "../../../test/coding-world.ts";
import { gateFrames, heldFrames, releaseFrames, THINGS_PROBE } from "../../../test/page-tools.ts";
import { CodingBox } from "../../../test/plugins/coding-box/contract.ts";
import { BY } from "../../../test/things/kind-server.ts";
import { eventually } from "../../../test/until.ts";

/** A model no new session's agents are offered anywhere: a make that starts with it is refused. */
const NOT_OFFERED = { provider: "no-such-provider", model: "no-such-model", thinking: "off" } as ModelChoice;

/** The box test plugin (paths from `apps/roam`). */
const CODING_BOX = "test/plugins/coding-box";

/** The folder's path under the name, a text field. */
const PATH = "[data-coding-folder-path]";

/** The button at its end. */
const FOLDER = "[data-coding-folder-open]";

/** The line's words, in the page. */
const LINE = `((path) => path && [path.value || path.placeholder, path.parentElement.querySelector("span")?.textContent].filter(Boolean).join(" · "))(document.querySelector("${PATH}"))`;

/** Whether the project gets a new folder in the one shown. */
const NEW = "[data-coding-folder-new]";

/** A folder in the sheet's list, a folder above it in its crumbs, and the button taking the one shown. */
const entry = (name: string) => `[data-files-entry="${name}"]`;
const crumb = (name: string) => `[data-files-crumb$="/${name}"]`;
const USE = "[data-coding-folder-choose]:not([disabled])";

/** The name's field. */
const NAME = "[data-things-make-name]";

/** The make step's Make. */
const MAKE = "[data-things-make-go]";

/** Names the project, then takes the home of This device itself as its folder, once the home is known. */
async function pickHomeIn(page: OpenedPage): Promise<void> {
	const { browser } = page;
	await browser.wait(`${LINE} === "In ~"`);
	await browser.click(NAME);
	await browser.call("Input.insertText", { text: "Home sweet" });
	await browser.wait(`${LINE} === "~/home-sweet"`);
	await browser.click(NEW);
	await browser.wait(`${LINE} === "~"`);
}

/** In the folders the line opens, goes to `names` in turn (a crumb's or an entry's selector each) and uses the last. */
async function browseTo(page: OpenedPage, steps: readonly string[]): Promise<void> {
	const { browser } = page;
	await browser.click(FOLDER);
	for (const step of steps) {
		await browser.settled(step);
		await browser.click(step);
		const name = step.split('"')[1]!.replace("/", "");
		await browser.wait(`document.querySelector('[data-files-picker-at$="/${name}"]') !== null`);
	}
	await browser.settled(USE);
	await browser.click(USE);
	await browser.wait(`document.querySelector("[data-files-picker]") === null`);
}

describe("a project's machine", { skip: BROWSER_SKIP }, () => {
	it("keeps a picked machine whose row went: shown gone, sent, refused, never This device (desktop)", async () => {
		const w = await codingWorld(DESKTOP, "light", "owner", [CODING_BOX]);
		try {
			const { browser } = w.page;
			const box = await w.store((store, ctx) =>
				store.make({ kind: CodingBox.name, workspace: w.pi, name: "Build box", input: {}, by: BY }, ctx),
			);
			await w.page.open(w.at([w.pi]));
			await browser.wait(`document.querySelector("[data-coding-new-more]") !== null`);
			await browser.click("[data-coding-new-more]");
			await browser.click("[data-coding-new-entry='pi.coding.project']");
			await browser.wait(`${LINE} === "In ~"`);
			await browser.click(NAME);
			await browser.call("Input.insertText", { text: "Boxed" });
			await browser.click(FOLDER);
			await browser.settled("[data-coding-folder-machine]");
			await browser.click("[data-coding-folder-machine]");
			const option = `Array.from(document.querySelectorAll('[role="menuitemradio"], [role="option"]')).find((each) => each.textContent.includes("Build box"))`;
			await browser.wait(`${option} !== undefined`);
			await browser.evaluate(`${option}.click()`);
			await browser.wait(`document.querySelector('[data-files-picker-at="/home/box"]') !== null`);
			await browser.settled(USE);
			await browser.click(USE);
			// The test box says any folder is there, a `.git` too: the project takes the place itself.
			await browser.wait(`${LINE} === "~ · Build box"`);
			await w.store((store, ctx) => store.remove({ workspace: w.pi, thing: box }, ctx));
			await browser.wait(`${LINE} === "/home/box · a machine no longer here"`);
			await browser.wait(`document.querySelector("${MAKE}:not([disabled])") !== null`);
			await browser.click(MAKE);
			// The make's end: its refusal in the sheet, or (wrongly) the project made and opened.
			const refusal = `document.querySelector("[data-things-add-thing] [data-error-line]")`;
			await browser.wait(`${refusal} !== null || document.querySelector("[data-coding-project]") !== null`);
			const made = await w.store(async (store, ctx) =>
				(await store.children(w.pi, ctx)).filter((row) => row.kind === Project.name && row.name !== "p3"),
			);
			assert.deepEqual(made, [], "a gone machine's project was made on This device");
			assert.ok(await browser.evaluate<boolean>(`${refusal} !== null`), "the make was refused");
			assert.deepEqual(browser.errors, []);
		} finally {
			await w.close();
		}
	});
});

describe("a project's folder", { skip: BROWSER_SKIP }, () => {
	for (const viewport of [DESKTOP, PHONE]) {
		const form = viewport.phone ? "phone" : "desktop";
		it(`is a folder picked or the one shown, the project called as it, each pressed with the mouse (${form})`, async () => {
			const w = await codingWorld(viewport);
			try {
				const { browser } = w.page;
				const home = w.page.server.home;
				await mkdir(join(home, "work"));
				/** Makes a project from the rail's + New, its folder picked by `pick`, the line then reading `shown`. */
				const project = async (pick: () => Promise<void>, shown: string) => {
					await w.page.open(w.at([w.pi]));
					if (viewport.phone) {
						await browser.wait(`document.querySelector("[data-coding-rail-open]") !== null`);
						await browser.click("[data-coding-rail-open]");
						// The drawer slides in: a tap aimed while it moves lands elsewhere.
						await browser.settled("[data-coding-drawer]");
					}
					await browser.wait(`document.querySelector("[data-coding-new-more]") !== null`);
					await browser.click("[data-coding-new-more]");
					await browser.click("[data-coding-new-entry='pi.coding.project']");
					await browser.wait(`${LINE}?.startsWith("In ~")`);
					await w.page.browser.wait(
						`document.querySelector('[data-things-private-choice][role="checkbox"]') !== null`,
					);
					await pick();
					await browser.wait(`${LINE} === ${JSON.stringify(shown)}`);
					await browser.screenshot(join(SHOTS, `project-make-browsed-${form}.png`));
					await browser.wait(`document.querySelector("${MAKE}:not([disabled])") !== null`);
					await browser.click(MAKE);
					await browser.wait(`document.querySelector("[data-coding-project]") !== null`);
				};
				// Without a name, a folder picked is the project's, which is called as it.
				await project(() => browseTo(w.page, [entry("work")]), "~/work");
				// The next one is looked for beside it, in home.
				await project(() => pickHomeIn(w.page), "~");
				const made = await w.store(async (store, ctx) =>
					(await store.children(w.pi, ctx)).filter((row) => row.kind === Project.name && row.name !== "p3"),
				);
				assert.deepEqual(made.map((row) => row.name).sort(), ["Home sweet", "work"].sort());
				assert.deepEqual(browser.errors, []);
			} finally {
				await w.close();
			}
		});
	}
});

describe("a named project's folder", { skip: BROWSER_SKIP }, () => {
	it("is a new one named after it, beside the newest project, or in the folder picked, or that folder itself (desktop)", async () => {
		const w = await codingWorld(DESKTOP);
		try {
			const { browser, server } = w.page;
			for (const folder of ["code/shop/.git", "code/tools", "notes/cafe-ole"])
				await mkdir(join(server.home, folder), { recursive: true });
			const shop = { folder: join(server.home, "code/shop") };
			await w.store((store, ctx) =>
				store.makeWorkspace({ kind: Project.name, workspace: w.pi, name: "Shop", input: shop, by: BY }, ctx),
			);
			await w.page.open(w.at([w.pi]));
			await browser.wait(`document.querySelector("[data-coding-new-more]") !== null`);
			await browser.click("[data-coding-new-more]");
			await browser.click("[data-coding-new-entry='pi.coding.project']");
			// The name first: its field has the focus, and the line under it follows.
			await browser.wait(`document.activeElement?.matches("${NAME}") && ${LINE} === "In ~/code"`);
			await browser.call("Input.insertText", { text: "Café Olé" });
			await browser.wait(`${LINE} === "~/code/cafe-ole"`);
			await browser.screenshot(join(SHOTS, "project-make-named.png"));
			// A place picked holds the new folder.
			await browseTo(w.page, [entry("tools")]);
			await browser.wait(`${LINE} === "~/code/tools/cafe-ole"`);
			// Or the project takes the place itself, keeping its name.
			// Held while the machine is asked whether the place is a repository.
			await browser.settled(`${NEW}:not([data-disabled])`);
			await browser.click(NEW);
			await browser.wait(`${LINE} === "~/code/tools"`);
			// A repository is a project already: taken itself until the person says otherwise.
			await browseTo(w.page, [crumb("code"), entry("shop")]);
			await browser.wait(`${LINE} === "~/code/shop"`);
			await browser.click(NEW);
			await browser.wait(`${LINE} === "~/code/shop/cafe-ole"`);
			await browseTo(w.page, [crumb("code")]);
			await browser.wait(`${LINE} === "~/code/cafe-ole"`);
			assert.equal(await browser.evaluate<string>(`document.querySelector("${NAME}").value`), "Café Olé");
			// The whole path typed: the folder as written, also once the name changes.
			const write = async (path: string) => {
				await browser.click(PATH);
				await browser.evaluate(`document.activeElement.select()`);
				await browser.call("Input.insertText", { text: path });
			};
			await write("~/code/New Place/Olé");
			await browser.enter();
			await browser.click(NAME);
			await browser.call("Input.insertText", { text: "X" });
			await browser.wait(`${LINE} === "~/code/New Place/Olé"`);
			// A relative one is read in the place shown.
			await write("deep/er");
			await browser.enter();
			await browser.wait(`${LINE} === "~/code/New Place/deep/er"`);
			// One that is there is said, with nothing to make.
			await write("~/code/tools");
			await browser.wait(`${LINE} === "~/code/tools · already there" && document.querySelector("${NEW}") === null`);
			await browser.enter();
			// Emptied, it follows the name again, in the place it was.
			await write("");
			await browser.wait(`document.querySelector("${PATH}").value === ""`);
			await browser.enter();
			await browser.evaluate(`document.querySelector("${NAME}").focus(), document.activeElement.select()`);
			await browser.call("Input.insertText", { text: "Café Olé" });
			await browser.wait(`${LINE} === "~/code/cafe-ole"`);
			await assert.rejects(stat(join(server.home, "code/cafe-ole")), "nothing is made before the project");
			await browser.click(MAKE);
			await browser.wait(`document.querySelector("[data-coding-project]") !== null`);
			assert.ok((await stat(join(server.home, "code/cafe-ole"))).isDirectory());
			assert.deepEqual(browser.errors, []);
		} finally {
			await w.close();
		}
	});
});

describe("a project's model", { skip: BROWSER_SKIP }, () => {
	it("is sent as shown, also where the nearest defaults are ones the person can't read (desktop)", async () => {
		const w = await pageWorld({ plugins: [THINGS_PROBE], viewport: DESKTOP });
		try {
			const { browser } = w.page;
			// Nested's own defaults start sessions with a model nobody is offered, but this Editor can't read them (a None
			// row on them): the form shows Pi's (none), and a make leaving the model to the server would be refused.
			const nested = await w.workspace("Nested", w.team);
			const defaults = { model: NOT_OFFERED, shared: true, location: null, opensWith: null };
			const unreadable = await w.store((store, ctx) =>
				store.make(
					{
						kind: SessionDefaultsKind.name,
						workspace: nested,
						name: "Managed only",
						by: BY,
						input: { defaults },
					},
					ctx,
				),
			);
			await w.role(w.party, "none", { workspace: nested, thing: unreadable });
			await w.recordFrames();
			await w.probe("add-start", { w: nested, start: "pi.coding.project" });
			await pickHomeIn(w.page);
			await browser.screenshot(join(SHOTS, "project-make-desktop.png"));
			await browser.wait(`document.querySelector("${MAKE}:not([disabled])") !== null`);
			// Team's readable defaults come while the page's read of them is held back: Make waits for what it will show.
			await gateFrames(w.page, "");
			const readable = await w.store((store, ctx) =>
				store.make(
					{
						kind: SessionDefaultsKind.name,
						workspace: w.team,
						name: "Readable",
						by: BY,
						input: { defaults: { ...defaults, model: null } },
					},
					ctx,
				),
			);
			try {
				await eventually(
					() => heldFrames(w.page),
					(frames) => frames.some((frame) => frame.kind === "hold" && frame.params.includes(readable)),
				);
				await browser.wait(`document.querySelector("${MAKE}[disabled]") !== null`);
			} finally {
				await releaseFrames(w.page);
			}
			await browser.wait(`document.querySelector("${MAKE}:not([disabled])") !== null`);
			await browser.click(MAKE);
			await browser.wait(
				`document.querySelector("[data-added]").textContent !== "" || document.querySelector("[data-error-line]") !== null`,
			);
			assert.ok(await w.gone("[data-error-line]"), "made with the model shown (none), not refused for another");
		} finally {
			await w.close();
		}
	});
});
