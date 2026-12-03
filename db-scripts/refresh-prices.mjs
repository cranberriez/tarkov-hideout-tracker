import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createJiti } from "jiti";
import { loadLocalEnv, parseModes } from "./lib/config.mjs";
import { notifySite } from "./lib/notify-site.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "..");

function parseArguments(argv) {
	const options = { modes: ["regular", "pve", "pvp-season"], concurrency: 12 };
	for (let index = 0; index < argv.length; index += 1) {
		const argument = argv[index];
		if (argument === "--modes") options.modes = parseModes(argv[++index]);
		else if (argument === "--concurrency") options.concurrency = Number(argv[++index]);
		else throw new Error(`Unknown argument: ${argument}`);
	}
	if (!Number.isInteger(options.concurrency) || options.concurrency < 1 || options.concurrency > 32) {
		throw new Error("--concurrency must be an integer between 1 and 32");
	}
	return options;
}

async function main() {
	await loadLocalEnv(projectRoot);
	const options = parseArguments(process.argv.slice(2));
	const jiti = createJiti(pathToFileURL(import.meta.url).href, {
		alias: { "@": path.join(projectRoot, "src") },
	});
	const [{ refreshPriceMode }, { PostgresPriceRefreshStore }, postgres] = await Promise.all([
		jiti.import(path.join(projectRoot, "src/server/prices/refresh-prices.ts")),
		jiti.import(path.join(projectRoot, "src/server/prices/price-store.ts")),
		jiti.import(path.join(projectRoot, "src/server/postgres/connection.ts")),
	]);
	const store = new PostgresPriceRefreshStore(postgres.getPostgresDb());
	const updates = [];
	try {
		for (const mode of options.modes) {
			process.stdout.write(`Refreshing ${mode} prices…\n`);
			const summary = await refreshPriceMode({
				mode,
				store,
				concurrency: options.concurrency,
				onProgress(checked, eligible) {
					if (checked % 300 === 0 || checked === eligible) {
						process.stdout.write(`  ${mode}: ${checked}/${eligible}\n`);
					}
				},
			});
			if (summary.status !== "failed") updates.push({ mode, domains: ["prices", "offers", "status"] });
			process.stdout.write(`${JSON.stringify(summary)}\n`);
		}
	} finally {
		// Modes refreshed before a later failure are already committed, so they are still announced.
		await notifySite(projectRoot, jiti, updates);
		await postgres.closePostgresPool();
	}
}

main().catch((error) => {
	process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
	process.exitCode = 1;
});
