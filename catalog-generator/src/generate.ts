import { mkdir, rename, writeFile, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { postgresSchema } from "../../src/server/postgres/schema";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { readCatalog, readMarket } from "./source";
import { assemble } from "./model";
import { report, summary } from "./report";

async function readAll() {
	const connectionString = process.env.DATABASE_URL?.trim();
	if (!connectionString) throw new Error("DATABASE_URL required");
	const client = new Client({ connectionString, connectionTimeoutMillis: 15000, statement_timeout: 60000 });
	await client.connect();
	try {
		await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
		const db = drizzle(client, { schema: postgresSchema });
		const snapshots = [];
		for (const mode of TARKOV_JSON_GAME_MODES) {
			console.log("Reading", mode);
			const catalog = await readCatalog(db, mode);
			const market = await readMarket(db, catalog);
			snapshots.push(assemble(catalog, market));
		}
		return snapshots;
	} finally {
		try {
			await client.query("ROLLBACK");
		} finally {
			await client.end();
		}
	}
}

export async function generate(root: string) {
	const startedAt = new Date();
	const snapshots = await readAll();
	await mkdir(root, { recursive: true });
	const stage = await mkdtemp(join(root, ".staging-"));
	const results = [];
	for (const snapshot of snapshots) {
		const json = JSON.stringify(snapshot);
		const metrics = report(json);
		await writeFile(join(stage, snapshot.mode + ".json"), json);
		results.push(metrics);
	}
	const output = join(root, startedAt.toISOString().replace(/[:.]/g, "-"));
	await writeFile(join(stage, "report.json"), JSON.stringify({ startedAt, results }, null, 2));
	const markdown = summary(results);
	await writeFile(join(stage, "summary.md"), markdown);
	await rename(stage, output);
	console.log(markdown);
	console.log("Local snapshot:", output);
}
