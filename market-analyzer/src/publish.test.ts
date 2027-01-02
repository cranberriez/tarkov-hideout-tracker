import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { uploader, type CatalogBucket } from "./bucket";
import { publishRelease } from "./publish";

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
	const old = "2027-01-01T11-19-51-368Z";
	const stale = TARKOV_JSON_GAME_MODES.map((mode) => "releases/" + old + "/" + mode + ".json");
	const bucket: CatalogBucket = {
		async put(key, json) {
			files.push(key);
			if (key === "latest.json") assert.deepEqual(JSON.parse(json), { format: 1, release });
		},
		async *keys() {
			assert.equal(files.at(-1), "latest.json");
			yield* stale;
			yield "releases/" + release + "/regular.json";
			yield "releases/" + old + "/notes.json";
			yield "releases/" + old + "/nested/pve.json";
			yield "releases/2028-01-01T00-00-00-000Z/regular.json";
			yield "releases/other/pve.json";
			yield "latest.json";
		},
		async remove(key) {
			files.push("delete " + key);
		},
	};
	for (const failAt of [2, 4]) {
		files.length = 0;
		await assert.rejects(
			publishRelease(root, release, {
				...bucket,
				async put(key, json) {
					await bucket.put(key, json);
					if (files.length === failAt) throw Error("interrupted");
				},
			}),
			/interrupted/,
		);
		assert.equal(files.length, failAt);
	}
	files.length = 0;
	await assert.rejects(
		publishRelease(root, release, {
			...bucket,
			async remove() {
				throw Error("cleanup failed");
			},
		}),
		/cleanup failed/,
	);
	assert.equal(files.at(-1), "latest.json");
	files.length = 0;
	await publishRelease(root, release, bucket);
	assert.deepEqual(files, [
		...TARKOV_JSON_GAME_MODES.map((mode) => "releases/" + release + "/" + mode + ".json"),
		"latest.json",
		...stale.map((key) => "delete " + key),
	]);
	files.length = 0;
	await writeFile(join(dir, "pvp-season.json"), "{}");
	await assert.rejects(publishRelease(root, release, bucket), /mismatch/);
	assert.deepEqual(files, []);
});

test("S3 uploads sign the bucket path, avoid caching the pointer and surface rejected writes", async (t) => {
	const { put } = uploader({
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

test("signed S3 cleanup follows pagination and removes the requested key", async (t) => {
	const bucket = uploader({
		CATALOG_R2_BUCKET: "test-bucket",
		CATALOG_R2_ACCOUNT_ID: "a".repeat(32),
		CATALOG_R2_ACCESS_KEY_ID: "id",
		CATALOG_R2_SECRET_ACCESS_KEY: "test",
	});
	const key = "releases/" + release + "/regular.json";
	const calls: string[] = [];
	t.mock.method(globalThis, "fetch", async (req: Request) => {
		const url = new URL(req.url);
		assert.ok(req.headers.has("authorization"));
		calls.push(req.method);
		if (req.method === "DELETE") {
			assert.equal(url.pathname, "/test-bucket/" + key);
			return new Response(null, { status: 204 });
		}
		assert.equal(url.searchParams.get("prefix"), "releases/");
		assert.equal(url.searchParams.get("list-type"), "2");
		if (calls.length === 1)
			return new Response(
				"<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>a+b=</NextContinuationToken></ListBucketResult>",
			);
		assert.equal(url.searchParams.get("continuation-token"), "a+b=");
		return new Response(
			"<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>" +
				encodeURIComponent(key) +
				"</Key></Contents></ListBucketResult>",
		);
	});
	for await (const entry of bucket.keys()) await bucket.remove(entry);
	assert.deepEqual(calls, ["GET", "GET", "DELETE"]);
});
