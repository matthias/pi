// A machine's connection for test plugins whose machines have no real one (test code): a stand-in environment that
// places a folder as it is asked (every full path is one of its folders: `canonicalPath` and `fileInfo`, what
// `placedFolder` reads), so a location on such a machine is placed at its write, and lists every folder as empty
// (`openDirReader`); no other member of `ExecutionEnv` is called. Its requests are the plain fetch: the machine stands
// for this one.

import type { FolderPath } from "@earendil-works/pi-roam/v1";
import { plainFetch } from "@earendil-works/pi-roam/v1/environments";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import type { MachineConnection } from "@earendil-works/pi-roam/v1/server/environments";

/** The stand-in connection, its home `/home/box`. */
export const STAND_IN_CONNECTION: MachineConnection = {
	host: {
		env: {
			canonicalPath: async (path: string) => ({ ok: true, value: path }),
			fileInfo: async () => ({ ok: true, value: { kind: "directory" } }),
			openDirReader: async () => ({
				ok: true,
				value: { next: async () => ({ ok: true, value: { entries: [], done: true } }), close: async () => {} },
			}),
		} as unknown as ExecutionEnv,
		// Test code: the stand-in's own folder, as it places every one.
		home: "/home/box" as FolderPath,
		hidden: [],
		platform: "posix",
		uploads: "/home/box/uploads",
		fetch: plainFetch,
	},
	close: () => {},
};
