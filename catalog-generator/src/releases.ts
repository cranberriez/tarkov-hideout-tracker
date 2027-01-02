import { RELEASE_NAME } from "../../src/lib/catalog/release";
import { readFile, readdir, unlink, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import type { Snapshot } from "./model";

export async function releases(root: string) {
	return (await readdir(root, { withFileTypes: true }))
		.filter((entry) => entry.isDirectory() && RELEASE_NAME.test(entry.name))
		.map((entry) => entry.name)
		.sort();
}

export function compare(previous: Snapshot, current: Snapshot) {
	if (previous.mode !== current.mode) throw new Error("Cannot compare different modes");
	const domains = ["items", "stations", "quests", "traders", "crafts", "barters"] as const;
	const changes = Object.fromEntries(
		domains.map((domain) => {
			const before = new Map(previous[domain].map((row) => [row.id, JSON.stringify(row)] as const));
			const added: string[] = [],
				updated: string[] = [];
			for (const row of current[domain]) {
				if (!before.has(row.id)) added.push(row.id);
				else if (before.get(row.id) !== JSON.stringify(row)) updated.push(row.id);
				before.delete(row.id);
			}
			return [domain, { added, updated, removed: [...before.keys()] }];
		}),
	);
	return {
		from: previous.version,
		to: current.version,
		changes,
		marketChanged: JSON.stringify(previous.market) !== JSON.stringify(current.market),
	};
}

// Never recurse into an arbitrary output directory. Only prune our own complete, marked releases.
export async function prune(root: string) {
	const files = [...TARKOV_JSON_GAME_MODES.map((mode) => mode + ".json"), "summary.md", "report.json", "changes.json"];
	for (const name of (await releases(root)).slice(0, -2)) {
		const dir = join(root, name);
		const entries = await readdir(dir, { withFileTypes: true });
		if (entries.length !== files.length || entries.some((e) => !e.isFile() || !files.includes(e.name))) continue;
		const meta = JSON.parse(await readFile(join(dir, "changes.json"), "utf8"));
		if (meta.generator !== "tarkov-catalog-v1" || meta.release !== name) continue;
		for (const file of files) await unlink(join(dir, file));
		await rmdir(dir);
	}
}
