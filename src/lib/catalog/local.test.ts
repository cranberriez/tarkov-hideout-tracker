import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { loadCatalog } from "./local";

test("a failed download is shared, stays visible, and can be retried without a server fallback", async (t) => {
	const client = new QueryClient();
	t.after(() => client.clear());
	const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
		assert.equal(url, "/api/dev/catalog?mode=regular");
		return Response.json({ error: "No local snapshot" }, { status: 503 });
	});
	const a = loadCatalog(client, "regular");
	const b = loadCatalog(client, "regular");
	await Promise.all([assert.rejects(a, /No local snapshot/), assert.rejects(b, /No local snapshot/)]);
	assert.equal(fetch.mock.callCount(), 1);
	fetch.mock.mockImplementation(async () => Response.json({ format: 1, version: "5", mode: "pve" }));
	await assert.rejects(loadCatalog(client, "regular"), /mode mismatch/);
	assert.equal(fetch.mock.callCount(), 2);
});
