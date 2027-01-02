import assert from "node:assert/strict";
import test from "node:test";
import handler from "./_worker.js";

const url = "https://data.tarkovhideout.com";
const key = "releases/2027-01-02T11-19-51-368Z/regular.json";
test("allow only the pointer and mode files, never uploads or internal object names", async () => {
	for (const [path, method, status] of [
		["latest.json", "POST", 405],
		["report.json", "GET", 404],
		[key.replace("regular", "changes"), "GET", 404],
	]) {
		assert.equal((await handler.fetch(new Request(url + "/" + path, { method }), {}, {})).status, status);
	}
});

test("read the pointer fresh and isolate browser origins on cached downloads", async (t) => {
	const store = new Map();
	let reads = 0;
	const env = { CATALOG: { get: async () => ({ body: String(++reads), httpEtag: '"v1"' }) } };
	const ctx = { waitUntil: () => {} };
	const fetchFile = (path, origin) => handler.fetch(new Request(url + "/" + path, { headers: { origin } }), env, ctx);
	Object.defineProperty(globalThis, "caches", {
		configurable: true,
		value: { default: { match: (key) => store.get(key)?.clone(), put: (key, response) => store.set(key, response) } },
	});
	t.after(() => {
		delete globalThis.caches;
	});
	for (const n of [1, 2]) {
		const response = await fetchFile("latest.json", "http://localhost:3000");
		assert.equal(response.headers.get("cache-control"), "no-store");
		assert.equal(await response.text(), String(n));
	}
	for (const origin of [
		"http://localhost:3000",
		"https://dev.tarkovhideout.com",
		"https://tarkovhideout.com",
		"https://example.org",
	]) {
		const response = await fetchFile(key, origin);
		assert.equal(response.headers.get("access-control-allow-origin"), origin === "https://example.org" ? null : origin);
		assert.equal(await response.text(), "3");
	}
	assert.equal(reads, 3);
});
