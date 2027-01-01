import type { TarkovJsonGameMode } from "../game-mode";
import type { QuestProgressRow, QuestWorkspaceIndexData } from "../../types/quest-workspace";
import { compactProgressRow, selectQuestProgress } from "../quests/selectQuestProgress";

type Snapshot = {
	version: string;
	index?: QuestProgressRow[];
	scopes?: Map<string, QuestProgressRow[]>;
};
const STORE = "progress";
const MAX_SCOPES = 50;

// One atomic snapshot per mode. Late drawer responses cannot demote a complete index.
export function mergeSnapshot(
	previous: Snapshot | undefined,
	version: string,
	rows: QuestProgressRow[],
	rootId?: string,
): Snapshot | undefined {
	if (!rows.length || Number(previous?.version) > Number(version)) return;
	if (!rootId) return { version, index: rows };
	if (!rows.some((row) => row.id === rootId)) return;
	const current = previous?.version === version ? previous : undefined;
	if (current?.index) return;
	const scopes = new Map(current?.scopes);
	scopes.set(rootId, rows);
	if (scopes.size > MAX_SCOPES) scopes.delete(scopes.keys().next().value!);
	return { version, scopes };
}

export function cachedRows(snapshot: Snapshot | undefined, version: string, rootId: string) {
	if (snapshot?.version !== version) return null;
	const rows = snapshot.index ? selectQuestProgress(snapshot.index, rootId) : snapshot.scopes?.get(rootId);
	return rows?.some((row) => row.id === rootId) ? rows : null;
}

// Keep disposable catalog data outside the player's storage quota for localStorage.
// Reading and merging in the same transaction also serializes writes from other tabs.
function access(
	mode: TarkovJsonGameMode,
	update?: (current?: Snapshot) => Snapshot | undefined,
): Promise<Snapshot | undefined> {
	return new Promise<Snapshot | undefined>((resolve, reject) => {
		const open = indexedDB.open("tarkov-quest-metadata", 1);
		open.onupgradeneeded = () => open.result.createObjectStore(STORE);
		open.onerror = () => reject(open.error);
		open.onblocked = () => resolve(undefined);
		open.onsuccess = () => {
			const db = open.result;
			try {
				const transaction = db.transaction(STORE, update ? "readwrite" : "readonly");
				const store = transaction.objectStore(STORE);
				const key = "v1:" + mode;
				const read = store.get(key);
				transaction.onabort = () => reject(transaction.error);
				transaction.oncomplete = () => resolve(read.result);
				if (update)
					read.onsuccess = () => {
						try {
							const next = update(read.result);
							if (next) store.put(next, key);
						} catch {
							transaction.abort();
						}
					};
			} catch (error) {
				reject(error);
			} finally {
				db.close();
			}
		};
	}).catch(() => undefined);
}

export async function readQuestProgress(mode: TarkovJsonGameMode, version: string, rootId: string) {
	try {
		return cachedRows(await access(mode), version, rootId);
	} catch {
		return null;
	}
}

export function cacheQuestIndex(mode: TarkovJsonGameMode, data: QuestWorkspaceIndexData) {
	const { catalogVersion, quests, error } = data;
	if (!catalogVersion || error || !quests?.length) return;
	return access(mode, (previous) => mergeSnapshot(previous, catalogVersion, quests.map(compactProgressRow)));
}

export function cacheQuestScope(mode: TarkovJsonGameMode, version: string, rootId: string, rows: QuestProgressRow[]) {
	return access(mode, (previous) => mergeSnapshot(previous, version, rows, rootId));
}
