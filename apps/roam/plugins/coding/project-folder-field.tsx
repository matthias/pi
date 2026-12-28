// The folder of a project being made, as the make form's field (`ProjectMake`): one line under the name says the folder,
// following the name as it is typed. The whole path is a text field: what the person types is the folder, and emptied it
// follows the name again. The button at its end opens the machine's folders in a sheet on top, at the place the
// folder goes in, to pick another; the checkbox says whether the project gets a new folder there or takes the place
// itself, where that folder isn't there already.

import { Button, Checkbox, SelectionControlAndLabel } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	FolderIcon,
	KeyboardArrowDownIcon,
	PickRow,
	RowList,
	SheetFrame,
	useComponent,
	useMessages,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { useFolderChooser } from "@earendil-works/pi-roam/v1/web/sessions";
import { type KeyboardEvent, useState } from "react";
import { messages } from "./messages.ts";
import type { ProjectFolder, ProjectPlace } from "./project-folder.ts";
import styles from "./project-folder-field.module.css";

/** The field (see the file's head) over `at`. */
export function ProjectFolderField({ workspace, at }: { readonly workspace: WorkspaceId; readonly at: ProjectFolder }) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const { place, folder } = at;
	// The words as typed, while the person types them.
	const [draft, setDraft] = useState<{ readonly text: string; readonly base: string }>();
	const machine = at.elsewhere === undefined ? undefined : (at.elsewhere.name ?? t("machineGone"));
	const asides = [machine, !at.itself && at.there === true ? t("folderThere") : undefined].filter(
		(each) => each !== undefined,
	);
	return (
		<div className={styles.field} data-coding-folder="">
			<div className={styles.path}>
				<FolderIcon />
				<input
					aria-label={t("folder")}
					autoCapitalize="off"
					autoComplete="off"
					className={styles.words}
					data-coding-folder-path=""
					disabled={place === undefined}
					onBlur={() => setDraft(undefined)}
					onChange={(event) => {
						const text = event.currentTarget.value;
						// A relative path is read in the place shown as the typing began, not the one it says by now.
						const base = draft?.base ?? place?.folder;
						if (base === undefined) return;
						setDraft({ text, base });
						at.write(text, base);
					}}
					onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
						if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
					}}
					placeholder={place === undefined ? t("folder") : t("inFolder", at.said(place.folder))}
					spellCheck={false}
					title={folder ?? place?.folder}
					type="text"
					value={draft?.text ?? (folder === undefined ? "" : at.said(folder))}
				/>
				{asides.length === 0 ? null : <span className={styles.aside}>{asides.join(" · ")}</span>}
				<button
					aria-label={t("chooseFolderTitle")}
					className={styles.open}
					data-coding-folder-open=""
					disabled={place === undefined}
					onClick={() => sheet.open("folders")}
					title={t("chooseFolderTitle")}
					type="button"
				>
					<KeyboardArrowDownIcon />
				</button>
			</div>
			{at.named && (at.itself || at.there !== true) ? (
				<SelectionControlAndLabel
					control={
						<Checkbox.Root
							checked={!at.itself}
							data-coding-folder-new=""
							// Whether the place is a repository decides it: no press lands while that is asked.
							disabled={at.asking}
							onCheckedChange={(checked: boolean) => at.takeItself(!checked)}
						>
							<Checkbox.Indicator />
						</Checkbox.Root>
					}
				>
					{t("newFolder")}
				</SelectionControlAndLabel>
			) : null}
			{place !== undefined && sheet.isOpen("folders") ? (
				<FolderSheet onClose={sheet.close} onPick={at.pick} place={place} workspace={workspace} />
			) : null}
		</div>
	);
}

/** The folders of `place`'s machine, or another's the person may use, one folder at a time, starting at `place`. */
function FolderSheet({
	workspace,
	place,
	onPick,
	onClose,
}: {
	readonly workspace: WorkspaceId;
	readonly place: ProjectPlace;
	readonly onPick: (place: ProjectPlace) => void;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const Picker = useComponent(FolderPicker);
	const machines = useMachines(workspace);
	const [machine, setMachine] = useState(place.machine);
	const chooser = useFolderChooser(workspace, machine);
	const [shown, setShown] = useState<string>();
	const usable = (machines.kind === "ready" ? machines.rows : []).filter(
		(row) => row.access === "use" && row.status !== "unavailable",
	);
	const start = machine === place.machine ? place.folder : undefined;
	const pick = (folder: string) => {
		onPick({ machine, folder });
		onClose();
	};
	const choose = async () => {
		const chosen = await chooser?.choose(shown ?? start ?? "");
		if (chosen?.kind === "done" && chosen.value !== null) pick(chosen.value);
	};
	return (
		<SheetFrame onClose={onClose} title={t("chooseFolderTitle")}>
			{usable.length < 2 ? null : (
				<RowList>
					<PickRow
						data={{ "data-coding-folder-machine": "" }}
						label={t("machine")}
						onPick={setMachine}
						options={usable.map((row) => ({ value: row.machine, label: row.name }))}
						value={machine}
					/>
				</RowList>
			)}
			<div className={styles.folders}>
				{Picker === undefined ? null : (
					<Picker
						frame="inline"
						machine={machine}
						onClose={onClose}
						onPick={pick}
						onShown={setShown}
						workspace={workspace}
						{...(start === undefined ? {} : { start })}
					/>
				)}
			</div>
			<ErrorLine text={chooser?.error} />
			<div className={styles.foot}>
				{chooser === undefined ? null : (
					<Button hierarchy="secondary" onClick={() => void choose()} pending={chooser.pending}>
						{chooser.title}
					</Button>
				)}
				<Button
					className={styles.confirm}
					data-coding-folder-choose=""
					disabled={shown === undefined}
					onClick={() => shown !== undefined && pick(shown)}
				>
					{t("choose")}
				</Button>
			</div>
		</SheetFrame>
	);
}
