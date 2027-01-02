import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CatalogBucket } from "./bucket";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { catalogKey, CATALOG_POINTER, RELEASE_NAME } from "../../src/lib/catalog/release";
import { validateSnapshot } from "../../src/lib/catalog/validate";
import { assemble } from "../../catalog-generator/src/model";

export async function publishRelease(root: string, release: string, bucket: CatalogBucket) {
	if (!RELEASE_NAME.test(release)) throw new Error("Invalid catalog release");
	const dir = join(root, release);
	const meta = JSON.parse(await readFile(join(dir, "changes.json"), "utf8"));
	if (meta.generator !== "tarkov-catalog-v1" || meta.release !== release) throw new Error("Unmarked catalog release");
	const files = [];
	for (const mode of TARKOV_JSON_GAME_MODES) {
		const json = await readFile(join(dir, mode + ".json"), "utf8");
		const snapshot = validateSnapshot(JSON.parse(json), mode);
		assemble(snapshot, snapshot.market);
		files.push({ key: catalogKey(release, mode), json });
	}
	// Never advance the public pointer until all three mode objects have succeeded.
	for (const file of files) await bucket.put(file.key, file.json);
	await bucket.put(CATALOG_POINTER, JSON.stringify({ format: 1, release }));
	// Finish pagination before deleting. Only retire exact, older worker keys.
	const obsolete = new Set<string>();
	for await (const key of bucket.keys()) {
		const previous = key.split("/")[1];
		if (
			RELEASE_NAME.test(previous) &&
			previous < release &&
			TARKOV_JSON_GAME_MODES.some((mode) => key === catalogKey(previous, mode))
		)
			obsolete.add(key);
	}
	for (const key of obsolete) await bucket.remove(key);
}
