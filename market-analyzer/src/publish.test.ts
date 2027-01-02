import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { publishRelease, uploader } from "./publish";

const release = "2027-01-02T11-19-51-368Z";
test("all modes are validated before the first PUT and the pointer is committed last", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "catalog-test-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const dir = join(root, release);
	await mkdir(dir);
	await writeFile(join(dir, "changes.json"), JSON.stringify({ generator: "tarkov-catalog-v1", release }));
	const files: string[] = [];
	for (const mode of TARKOV_JSON_GAME_MODES) {
		const json = JSON.stringify({
			format: 1,
			mode,
			version: "1",
			items: [{ id: "one" }],
			quests: [{ id: "q", objectives: [] }],
			traders: [{ id: "t" }],
			stations: [{ id: "s", levels: [] }],
			crafts: [{ id: "c", productItemId: "one", requiredItems: [], requiredQuestItems: [] }],
			barters: [{ id: "b", offeredItemId: "one", requiredItems: [] }],
			market: { version: "1", mode, prices: { one: {} }, offers: { one: [{}] }, analytics: [], fleaEnabled: false },
		});
		await writeFile(join(dir, mode + ".json"), json);
	}
	await assert.rejects(
		publishRelease(root, release, async (key) => {
			files.push(key);
			if (files.length === 2) throw Error("interrupted");
		}),
		/interrupted/,
	);
	assert.ok(!files.includes("latest.json"));
	files.length = 0;
	await publishRelease(root, release, async (key, json) => {
		files.push(key);
		if (key === "latest.json") assert.deepEqual(JSON.parse(json), { format: 1, release });
	});
	assert.deepEqual(files, [...TARKOV_JSON_GAME_MODES.map((mode) => `releases/${release}/${mode}.json`), "latest.json"]);
	files.length = 0;
	await writeFile(join(dir, "pvp-season.json"), "{}");
	await assert.rejects(
		publishRelease(root, release, async (key) => {
			files.push(key);
		}),
		/mismatch/,
	);
	assert.deepEqual(files, []);
});

test("S3 uploads sign the bucket path, avoid caching the pointer and surface rejected writes", async (t) => {
	const put = uploader({
		CATALOG_R2_BUCKET: "test-bucket",
		CATALOG_R2_ACCOUNT_ID: "a".repeat(32),
		CATALOG_R2_ACCESS_KEY_ID: "id",
		CATALOG_R2_SECRET_ACCESS_KEY: "test",
	});
	t.mock.method(globalThis, "fetch", async (req: Request) => {
		assert.equal(req.method, "PUT");
		assert.ok(req.headers.get("authorization")?.startsWith("AWS4-HMAC-SHA256"));
		assert.equal(new URL(req.url).pathname, "/test-bucket/latest.json");
		assert.equal(req.headers.get("cache-control"), "no-store");
		return new Response("", { status: 403 });
	});
	await assert.rejects(put("latest.json", "{}"), /HTTP 403/);
});
