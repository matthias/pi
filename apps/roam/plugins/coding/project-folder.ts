// The folder of a project being made (`ProjectMake`). It goes in a place: the folder the person picks, or until they do
// the one holding the newest project they see, wherever in Pi that is: projects tend to lie side by side. Without one,
// or where that machine can't be used now or the folder holding it is no place for projects (a root, one holding the
// home), This device's home. There the project gets a new folder named after it (`folderNameOf`), or takes the place
// itself: where the person says so, and until they say, where they picked a repository (a project already), a folder
// called as the project, or gave no name to call a new one by. A path the person types is the folder as they wrote it,
// whatever the project's name becomes. Nothing is made here: the project's make makes the folder.

import {
	appendedPath,
	BACKGROUND_CONTEXT,
	type Context,
	type FolderPath,
	fromHome,
	isFullPath,
	lastName,
	PI_WORKSPACE,
	parentPath,
	pathBelow,
	resolvedPath,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { useHeld, useSelection, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useState } from "react";
import { folderNameOf } from "./folder-name.ts";
import { NewestProjects } from "./newest-project.ts";

/** A folder on a machine, as the person says it: the project's make places it. */
export type ProjectPlace = { readonly machine: MachineId; readonly folder: string };

/** Where a new project's folder goes. */
export type ProjectFolder = {
	/** The folder new projects go in, or the project's own, not placed yet; none until it is known. */
	readonly place: ProjectPlace | undefined;
	/** Its machine's name where it isn't This device (`undefined` in it: its row went). */
	readonly elsewhere: { readonly name: string | undefined } | undefined;
	/** Whether there is a name to call a new folder by. */
	readonly named: boolean;
	/** Whether the person typed the folder's name, which then doesn't follow the project's. */
	readonly typed: boolean;
	/** Whether the project takes the place itself. */
	readonly itself: boolean;
	/** The project's folder, a path not placed yet; none before it has a name or the person picked a place. */
	readonly folder: string | undefined;
	/** Whether `folder` is there already; none while the machine is asked. */
	readonly there: boolean | undefined;
	/** Whether the machine is still asked what the place is. */
	readonly asking: boolean;
	/** A path below the machine's home as `~/…`. */
	readonly said: (path: string) => string;
	readonly pick: (place: ProjectPlace) => void;
	/** Takes the folder typed as `text`: full, from `~`, or read in folder `base`; "" follows the project's name again. */
	readonly write: (text: string, base: string) => void;
	readonly takeItself: (itself: boolean) => void;
};

/** How long typing the name pauses before the machine is asked whether the folder is there. */
const PAUSE_MS = 250;

const HOME = ["home"] as const;

/** The folder of a project named `named` (`undefined`: not yet) made in `workspace` (see the file's head). */
export function useProjectFolder(workspace: WorkspaceId, named: string | undefined): ProjectFolder {
	const beside = useNewestLocation(workspace);
	const machinesHold = useMachines(workspace);
	const devices = useThings(workspace, { kind: ThisDevice });
	const device = devices.kind === "ready" ? devices.rows[0]?.thing : undefined;
	const rows = machinesHold.kind === "ready" ? machinesHold.rows : undefined;
	const usable = (machine: string | undefined) =>
		rows?.find((row) => row.machine === machine && row.access === "use" && row.status !== "unavailable")?.machine;
	const [picked, setPicked] = useState<ProjectPlace>();
	const [said, setSaid] = useState<boolean>();
	const [called, setCalled] = useState<string>();
	const first = beside === "asking" ? undefined : (usable(beside?.machine) ?? usable(device));
	const machine = picked?.machine ?? first;
	const hold = useHeld(Files, machine === undefined ? undefined : { workspace, machine }, HOME);
	const files = hold.kind === "ready" ? hold.held.plain : undefined;
	const read = hold.kind === "ready" ? hold.held.data.home : undefined;
	const home = read?.kind === "found" ? read.home : undefined;
	const near = beside !== "asking" && beside?.machine === machine ? beside?.folder : undefined;
	const proposed = usePlaceFor(files, near, home);
	const within = picked?.folder ?? proposed;
	const repository = useIsThere(files, picked === undefined ? undefined : appendedPath(picked.folder, ".git"), 0);
	const name = called ?? folderNameOf(named ?? "");
	const own = picked !== undefined && (name === "" || folderNameOf(lastName(picked.folder)) === folderNameOf(name));
	const itself = said ?? (own || repository === true);
	const made = within === undefined || name === "" ? undefined : appendedPath(within, name);
	const there = useIsThere(files, itself ? undefined : made, PAUSE_MS);
	return {
		place: machine === undefined || within === undefined ? undefined : { machine, folder: within },
		elsewhere:
			machine === undefined || machine === device
				? undefined
				: { name: rows?.find((row) => row.machine === machine)?.name },
		named: name !== "",
		typed: called !== undefined,
		itself,
		folder: itself ? within : made,
		there: itself ? true : there,
		asking: picked !== undefined && said === undefined && !own && files !== undefined && repository === undefined,
		said: (path) => (home === undefined ? undefined : fromHome(path, home)) ?? path,
		pick: (place) => {
			setPicked(place);
			setSaid(undefined);
			// Without a project's name the typed one went with the place typed.
			if (!named) setCalled(undefined);
		},
		write: (text, base) => {
			if (machine === undefined) return;
			const path = typedPath(text.trim(), home, base);
			if (path === undefined) return;
			const last = text.trim() === "" ? undefined : lastName(path);
			// A root has no name: it is the project's folder itself.
			const within = last === undefined || last === "" ? path : (parentPath(path) ?? path);
			setPicked({ machine, folder: within });
			setCalled(last === "" ? undefined : last);
			setSaid(last === "");
		},
		takeItself: (now) => {
			setSaid(now);
			// Their choice is of this place on this machine: it stays, also when the machine's row goes.
			if (machine !== undefined && within !== undefined) setPicked({ machine, folder: within });
		},
	};
}

/** The full path `text` says: itself, from `home` with `~`, else read in `base`; none while the home isn't known. */
function typedPath(text: string, home: string | undefined, base: string): string | undefined {
	if (isFullPath(text)) return resolvedPath(text, "");
	// machine-paths: a typed `~` and the separator after it, never a path's own separator.
	if (/^~(?:[/\\]|$)/.test(text)) return home === undefined ? undefined : appendedPath(home, text.slice(1));
	return appendedPath(base, text);
}

/**
 * The folder holding project folder `near` as the machine places it, where it is a place for projects (see the file's
 * head), else `home`; none while it is asked.
 */
function usePlaceFor(files: Placing | undefined, near: string | undefined, home: FolderPath | undefined) {
	const above = near === undefined ? undefined : parentPath(near);
	const fits =
		home !== undefined && above !== undefined && lastName(above) !== "" && pathBelow(above, home) === undefined;
	const path = fits ? above : undefined;
	const [placed, setPlaced] = useState<{ readonly path: string; readonly folder: FolderPath | undefined }>();
	useEffect(() => {
		if (files === undefined || path === undefined) return;
		let gone = false;
		files.folder({ path }, BACKGROUND_CONTEXT).then(
			(folder) => gone || setPlaced({ path, folder }),
			() => gone || setPlaced({ path, folder: undefined }),
		);
		return () => {
			gone = true;
		};
	}, [files, path]);
	if (path === undefined) return home;
	return placed?.path === path ? (placed.folder ?? home) : undefined;
}

/** The one call of `Files` that places a folder. */
type Placing = { folder(args: { readonly path: string }, context: Context): Promise<FolderPath> };

/** The one call of `Files` that tells is at a path, a rejection for nothing. */
type Info = { info(args: { readonly path: string }, context: Context): Promise<unknown> };

/** Whether something is at `path`, asked of `files` after `pause`; none while it is asked, or nothing to ask. */
function useIsThere(files: Info | undefined, path: string | undefined, pause: number): boolean | undefined {
	const [found, setFound] = useState<{ readonly path: string; readonly there: boolean }>();
	useEffect(() => {
		if (files === undefined || path === undefined) return;
		let gone = false;
		const answer = (there: boolean) => gone || setFound({ path, there });
		const timer = setTimeout(() => {
			// What the machine can't tell now, the make's refusal says.
			files.info({ path }, BACKGROUND_CONTEXT).then(
				() => answer(true),
				() => answer(false),
			);
		}, pause);
		return () => {
			gone = true;
			clearTimeout(timer);
		};
	}, [files, path, pause]);
	return path !== undefined && found?.path === path ? found.there : undefined;
}

/** The newest project's folder: `asking` until known, none without a project or a folder that can be read. */
function useNewestLocation(workspace: WorkspaceId): Location | "asking" | undefined {
	const projects = useSelection(NewestProjects, { workspace: PI_WORKSPACE });
	const newest = projects.kind === "ready" ? projects.rows[0]?.row : undefined;
	// Without a project, the hold the form has already.
	const nearest = useNearestDefaults(newest ?? workspace);
	if (projects.kind === "loading" || (newest !== undefined && nearest.kind === "loading")) return "asking";
	const choice = newest !== undefined && nearest.kind === "ready" ? nearest.defaults?.location : undefined;
	return choice?.kind === "folder" ? choice.location : undefined;
}
