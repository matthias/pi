// The Mac's own folder chooser on the page (`FolderChooser`), for the location page and any form that takes a folder.

import { type FolderPath, isLoopback, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { type Result, useAction, useHeld, useMessages, useThings } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { FolderChooser } from "./own.ts";

/** What the page reads of the chooser. */
const OFFERED = ["offered"] as const;

/**
 * Whether the person sits at a Mac whose own address the page has: that Mac is then the one Pi runs on, and its folder
 * chooser opens before them. A page a program drives has nobody before the screen.
 */
const AT_A_MAC =
	typeof window !== "undefined" &&
	isLoopback(new URL(window.location.href)) &&
	navigator.platform.startsWith("Mac") &&
	navigator.maxTouchPoints === 0 &&
	!navigator.webdriver;

/** The chooser as a control offers it. */
export type FolderChoosing = {
	/** The control's words ("Choose in Finder…"). */
	readonly title: string;
	/** Whether it is open. */
	readonly pending: boolean;
	/** Why it couldn't open. */
	readonly error: string | undefined;
	/** Opens it at folder `start`: the folder chosen, `null` when the person cancels. */
	readonly choose: (start: string) => Promise<Result<FolderPath | null>>;
};

/** The system's folder chooser for `machine`; none where the person doesn't sit before that machine's screen. */
export function useFolderChooser(workspace: WorkspaceId, machine: MachineId | undefined): FolderChoosing | undefined {
	const { t } = useMessages(messages);
	const devices = useThings(workspace, { kind: ThisDevice });
	const device = devices.kind === "ready" ? devices.rows[0]?.thing : undefined;
	const at = AT_A_MAC && machine !== undefined && machine === device ? { workspace, machine } : undefined;
	const hold = useHeld(FolderChooser, at, OFFERED);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	if (hold.kind !== "ready" || !hold.held.data.offered) return undefined;
	const calls = hold.held.plain;
	return {
		title: t("chooseInFinder"),
		pending: action.pending,
		error: action.error,
		choose: (start) => action.run((ctx) => calls.choose({ prompt: t("chooserPrompt"), start }, ctx)),
	};
}
