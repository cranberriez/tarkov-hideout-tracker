import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { loadLocalEnv } from "./lib/config.mjs";
import { notifySite } from "./lib/notify-site.mjs";
import { importDiscovery } from "./lib/discovery.mjs";
import { reportDiscoveryConflict } from "./lib/discovery-diagnostics.mjs";

const [source, ...extra] = process.argv.slice(2);
if (!source || extra.length) throw new Error("Usage: node db-scripts/discovery-import.mjs <discovery.json>");
await loadLocalEnv(fileURLToPath(new URL("../", import.meta.url)));
const jiti = createJiti(import.meta.url);
const { getPostgresPool, closePostgresPool } = await jiti.import("../src/server/postgres/connection.ts");
try {
	const result = await importDiscovery(getPostgresPool(), JSON.parse(await readFile(source, "utf8")));
	console.log(JSON.stringify(result, null, 2));
	// Discovery changes bump content_version for the modes it touched.
	if (result.changedModes?.length)
		await notifySite(
			fileURLToPath(new URL("../", import.meta.url)),
			jiti,
			result.changedModes.map((mode) => ({ mode, domains: ["catalog", "status"] })),
		);
} catch (error) {
	if (!(await reportDiscoveryConflict(error, fileURLToPath(new URL("../", import.meta.url)))))
		console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
} finally {
	await closePostgresPool();
}
