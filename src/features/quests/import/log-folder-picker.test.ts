import assert from "node:assert/strict";
import test from "node:test";
import { pickLogFolder, readLogFolder, type DirectoryHandleLike } from "./log-folder-picker";

test("picker reuses the saved folder read-only and reads just the paired session logs", async (t) => {
	const directory: DirectoryHandleLike = {
		name: "Logs",
		queryPermission: async () => "granted",
		requestPermission: async () => "granted",
		async *entries() {
			yield [
				"log_example",
				{
					kind: "directory",
					name: "log_example",
					async *entries() {
						for (const name of ["application_000.log", "push-notifications_000.log", "backend_000.log"]) {
							yield [name, { kind: "file", name, getFile: async () => new File([""], name) }];
						}
					},
				},
			];
		},
	};
	const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
	t.after(() => {
		if (previous) Object.defineProperty(globalThis, "window", previous);
		else Reflect.deleteProperty(globalThis, "window");
	});
	Object.defineProperty(globalThis, "window", {
		configurable: true,
		value: {
			showDirectoryPicker: async (options: unknown) => {
				assert.deepEqual(options, { mode: "read", id: "eft-logs", startIn: directory });
				return directory;
			},
		},
	});
	assert.equal(await pickLogFolder(directory), directory);
	assert.deepEqual(
		(await readLogFolder(directory)).map((file) => file.webkitRelativePath),
		["Logs/log_example/application_000.log", "Logs/log_example/push-notifications_000.log"],
	);
});
