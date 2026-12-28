// The Mac's folder chooser (`folder-chooser.ts`): offered on the machine Pi runs on alone, and only by a Mac; for a
// person with Use on the machine, never the server or a person the machine is hidden from. What it opens is on the
// screen of the Mac: no test presses it.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { Machine, type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { ids, owner, Place, refused, within } from "@earendil-works/pi-roam/v1/testing";
import { BY } from "../../../test/things/kind-server.ts";
import { FolderChooser } from "../own.ts";
import { type SessionsServer, sessionsServer, withMachines, withModels } from "./sessions.ts";

let s: SessionsServer;
let device: MachineId;

beforeEach(async () => {
	s = await sessionsServer(context, [...(await withMachines(context)), ...(await withModels(context))]);
	const one = await s.n.host.get(OneThing, { kind: ThisDevice.name }, context);
	device = ids.thing(await until(one.thing, (id) => id !== "", within("This device", context)), Machine);
	one.release();
});

afterEach(() => s.close());

it("is offered by a Mac on This device, to who may use it", async () => {
	const at = { workspace: s.n.pi, machine: device };
	const { person, name } = await owner(s.n, context);
	await s.n.host.root(
		async (ctx) => {
			const held = await ctx.get(FolderChooser, at);
			const mac = process.platform === "darwin";
			assert.equal(await until(held.offered, () => true, within("offered", ctx)), mac);
		},
		context,
		{ principal: { kind: "person", person, name } },
	);
	await refused(
		s.n.host.root((ctx) => ctx.get(FolderChooser, at), context),
		"forbidden",
	);
	const team = await s.n.things.makeWorkspace(
		{ kind: Place.name, workspace: s.n.pi, name: "Team", input: {}, by: BY },
		context,
	);
	await s.n.things.setSwitch({ workspace: team, item: { kind: "thing", thing: device }, shown: false }, context);
	const ann = await s.n.person("Ann");
	await refused(
		s.n.host.root(
			(ctx) => ctx.get(FolderChooser, { workspace: team, machine: device }, { readyTimeout: 500 }),
			context,
			{ principal: ann },
		),
		"forbidden",
	);
});
