import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { releases } from "./releases";
import type { TarkovJsonGameMode } from "../../src/lib/game-mode";

async function latest(root: string) {
	try {
		return (await releases(root)).at(-1);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
		throw error;
	}
}
export async function readPreview(mode: TarkovJsonGameMode) {
	const standalone = join(process.cwd(), "catalog-generator", "output");
	const worker = join(process.cwd(), "market-analyzer", "data", "catalogs");
	const [a, b] = await Promise.all([latest(standalone), latest(worker)]);
	if (b && (!a || b > a)) return readFile(join(worker, b, mode + ".json"), "utf8");
	if (a) return readFile(join(standalone, a, mode + ".json"), "utf8");
	throw new Error("No snapshots");
}
