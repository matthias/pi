// The project's make form (`ProjectMake`): its folder, the model its sessions start with, and Private.
// The model is prefilled from the nearest defaults the person reads and sent as shown, never left to the server's
// nearest defaults, which may be ones the person can't read. A pick is kept as made, also when its machine's row goes
// from the live list: the make, checking the machine rule, refuses it, never a silent switch to this device.
// The folder (`project-folder.ts`) shows in one line under the name, following it; a project taking a folder that is
// there is called as the folder until the person names it.

import { lastName } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	type MakeProps,
	PrivateChoice,
	RowList,
	useMakeState,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import type { ProjectInput } from "./contract.ts";
import { messages } from "./messages.ts";
import { useProjectFolder } from "./project-folder.ts";
import { ProjectFolderField } from "./project-folder-field.tsx";

/** The make form (see the file's head). */
export function ProjectMake({ workspace, named, onState }: MakeProps<ProjectInput>) {
	const { t } = useMessages(messages);
	const held = useSessionModels(workspace, "new");
	const models = held.kind === "ready" ? held.rows : undefined;
	const nearest = useNearestDefaults(workspace);
	const defaults = nearest.kind === "ready" ? nearest.defaults : undefined;
	const at = useProjectFolder(workspace, named);
	const { folder } = at;
	const machine = at.place?.machine;
	// Untouched, it shows the nearest readable defaults' model, and that is what is sent.
	const [model, setModel] = useState<ModelChoice | null | undefined>(undefined);
	const shownModel = model === undefined ? (defaults?.model ?? null) : model;
	const [priv, setPrivate] = useState(false);
	useMakeState(
		onState,
		() =>
			nearest.kind === "loading"
				? { kind: "waiting" }
				: // The defaults failed: Make held with why, never a guess.
					nearest.kind === "failed"
					? { kind: "missing", line: nearest.error }
					: folder === undefined
						? { kind: "missing", line: t("chooseFolder") }
						: at.asking
							? { kind: "waiting" }
							: {
									kind: "ready",
									...(at.itself || at.typed ? { name: lastName(folder) } : {}),
									input: {
										folder,
										machine,
										...(at.itself ? {} : { makeFolder: true }),
										model: shownModel,
										...(priv ? { private: true } : {}),
									},
								},
		[nearest, folder, machine, at.itself, at.typed, at.asking, shownModel, priv, t],
	);
	return (
		<div data-coding-project-make="">
			<ProjectFolderField at={at} workspace={workspace} />
			<RowList>
				<ModelPicker models={models} onChange={setModel} value={shownModel} variant="rows" />
				<PrivateChoice checked={priv} onChange={setPrivate} />
			</RowList>
			{held.kind === "failed" || held.kind === "unavailable" ? (
				<ErrorLine text={held.kind === "failed" ? held.error : held.why} />
			) : null}
		</div>
	);
}
