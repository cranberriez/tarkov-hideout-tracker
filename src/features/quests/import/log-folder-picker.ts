/**
 * Folder access for the quest log import. The File System Access picker remembers the
 * last chosen folder (per `id`), so returning users open where they left off. Drag and
 * drop and the plain directory input remain as fallbacks. Push-notification and session application logs
 * are collected, with `webkitRelativePath` set the way the parser expects.
 */

const QUEST_LOG_FILE = /(?:push-notifications|application_\d+).*\.log$/i;
const PICKER_ID = "eft-logs";

export interface DirectoryHandleLike {
	name: string;
	entries(): AsyncIterable<[string, FileSystemHandleLike]>;
	queryPermission(options: { mode: "read" }): Promise<PermissionState>;
	requestPermission(options: { mode: "read" }): Promise<PermissionState>;
}

interface FileSystemHandleLike {
	kind: "file" | "directory";
	name: string;
	getFile?: () => Promise<File>;
	entries?: DirectoryHandleLike["entries"];
}

type PickerWindow = Window & {
	showDirectoryPicker?: (options: {
		id: string;
		mode: "read";
		startIn?: DirectoryHandleLike;
	}) => Promise<DirectoryHandleLike>;
};

function withPath(file: File, path: string) {
	Object.defineProperty(file, "webkitRelativePath", { value: path });
	return file;
}

async function collectFromHandle(directory: DirectoryHandleLike, prefix: string, files: File[]) {
	for await (const [name, handle] of directory.entries()) {
		const path = `${prefix}/${name}`;
		if (handle.kind === "directory") {
			await collectFromHandle(handle as unknown as DirectoryHandleLike, path, files);
		} else if (QUEST_LOG_FILE.test(name) && handle.getFile) {
			files.push(withPath(await handle.getFile(), path));
		}
	}
}

export async function readLogFolder(directory: DirectoryHandleLike) {
	const files: File[] = [];
	await collectFromHandle(directory, directory.name, files);
	return files;
}

export async function pickLogFolder(previous?: DirectoryHandleLike) {
	const picker = (window as PickerWindow).showDirectoryPicker;
	if (!picker) return undefined;
	try {
		return await picker.call(window, { id: PICKER_ID, mode: "read", ...(previous ? { startIn: previous } : {}) });
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError") return null;
		throw error;
	}
}

/** Store only the read handle. Permission remains under browser control. */
export function savedLogFolder(change?: DirectoryHandleLike | null): Promise<DirectoryHandleLike | undefined> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open("tarkov-quest-logs", 1);
		request.onupgradeneeded = () => request.result.createObjectStore("folders");
		request.onerror = () => reject(request.error);
		request.onblocked = () => reject(new Error("Folder storage blocked"));
		request.onsuccess = () => {
			const db = request.result;
			try {
				const tx = db.transaction("folders", change === undefined ? "readonly" : "readwrite");
				const store = tx.objectStore("folders");
				const read = change === undefined ? store.get("logs") : null;
				if (change === null) store.delete("logs");
				else if (change) store.put(change, "logs");
				tx.oncomplete = () => resolve(read ? read.result : (change ?? undefined));
				tx.onabort = () => reject(tx.error);
			} catch (error) {
				reject(error);
			} finally {
				db.close();
			}
		};
	});
}

function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
	return new Promise((resolve, reject) => {
		const all: FileSystemEntry[] = [];
		const readBatch = () =>
			reader.readEntries((batch) => {
				if (batch.length === 0) resolve(all);
				else {
					all.push(...batch);
					readBatch();
				}
			}, reject);
		readBatch();
	});
}

async function collectFromEntry(entry: FileSystemEntry, files: File[]) {
	const path = entry.fullPath.replace(/^\//, "");
	if (entry.isDirectory) {
		for (const child of await readAllEntries((entry as FileSystemDirectoryEntry).createReader())) {
			await collectFromEntry(child, files);
		}
	} else if (QUEST_LOG_FILE.test(entry.name)) {
		const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
		files.push(withPath(file, path));
	}
}

/** Files from a dropped folder (or files); read synchronously off the event, resolved async. */
export async function collectDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
	const entries = Array.from(dataTransfer.items)
		.map((item) => item.webkitGetAsEntry?.())
		.filter((entry): entry is FileSystemEntry => !!entry);
	const files: File[] = [];
	for (const entry of entries) await collectFromEntry(entry, files);
	return files;
}
