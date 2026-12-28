// `FolderChooser` on the server: the Mac's own folder chooser, opened on the screen of the Mac Pi Roam runs on. A web
// page is never told a folder's full path by the browser's chooser, so Pi opens the system's. Only This device has a
// screen the person may sit at, and only a Mac offers it (`offered`); whether the person does sit there, the page judges
// (`use-folder-chooser.ts`). For who may use the machine: a chosen path is a path read on it.

import {
	allow,
	type Context,
	constant,
	deny,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	parentPath,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerOfPrincipal, OneThing, placedFolder, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, type MachineHost, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { placeAccess } from "@earendil-works/pi-roam/v1/server/files";
import { messages } from "./messages.ts";
import { FolderChooser } from "./own.ts";

/** In seconds: a chooser nobody answers closes. */
const PATIENCE = 15 * 60;

/** Prints the chosen folder's path, nothing when the person cancels. Its arguments: the prompt, the folder it opens at. */
const SCRIPT = `on run {question, start}
	activate
	try
		return POSIX path of (choose folder with prompt question default location (POSIX file start))
	on error number -128
		return ""
	end try
end run`;

/** Serves `FolderChooser` on `host`. */
export function serveFolderChooser(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		FolderChooser,
		({ workspace, machine }, _principal, _admitted, self) => {
			const things = self.get(Things, {});
			const keep = self.registry(MachineConnections);
			const device = self.get(OneThing, { kind: ThisDevice.name });
			const offers = (id: string) => process.platform === "darwin" && id === machine;
			return {
				offered: self.derive([device.thing], ([id]) => offers(id)),
				choose: async ({ prompt, start }, ctx) => {
					const at = offers(device.thing.value)
						? await reachMachine(things, keep.value, workspace, machine as MachineId, ctx)
						: undefined;
					if (at === undefined) throw unopened("not this Mac");
					let output = "";
					const ran = await at.env.exec(
						["/usr/bin/osascript", "-e", SCRIPT, prompt, await nearest(at, start, ctx)],
						{
							timeout: PATIENCE,
							onOutput: (text, _context, { stream }) => {
								if (stream === "stdout") output += text;
							},
						},
						ctx,
					);
					if (!ran.ok) throw unopened(ran.error.message);
					if (ran.value.exitCode !== 0) throw unopened(`osascript ended with ${ran.value.exitCode}`);
					// `osascript` ends what it prints with one line break; a folder's name may hold others.
					const path = output.replace(/\n$/, "");
					if (path === "") return null;
					const placed = await placedFolder(at.env, path, ctx);
					if (!placed.ok) throw unopened(placed.error.message);
					return placed.value;
				},
			};
		},
		{
			admit: (params, principal, self) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "person") return constant(NOT_A_PERSON);
				return self.derive([placeAccess(params, caller, self)], ([access]) =>
					access.kind === "use" ? USE : NO_USE,
				);
			},
		},
	);
}

const USE = allow({});
const NOT_A_PERSON = deny("sessions: the folder chooser is for people");
const NO_USE = deny("sessions: the folder chooser needs Use on the machine");

/** Folder `path`, or the nearest one above it that is there: the chooser refuses to open at a missing one. */
async function nearest(at: MachineHost, path: string, context: Context): Promise<string> {
	for (let folder = path; ; ) {
		const info = await at.env.fileInfo(folder, context);
		const above = parentPath(folder);
		if ((info.ok && info.value.kind === "directory") || above === undefined || above === folder) return folder;
		folder = above;
	}
}

/** The chooser's refusal: `why` for logs. */
function unopened(why: string) {
	return invalid("args", `sessions: the folder chooser failed: ${why}`, {
		message: messages.message("chooserFailed"),
	});
}
