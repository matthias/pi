// The Selection naming the newest project (`ProjectMake`): the folder holding it is where the next project's folder is
// looked for. Shared by the server (serves it) and the page (names it); not in the plugin's contract.

import { Project } from "./contract.ts";
import { codingPlugin } from "./plugin.ts";

/** The projects anywhere below a workspace, the newest made first. */
export const NewestProjects = codingPlugin.selection("newest-projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "madeAt", dir: "desc" }],
});
