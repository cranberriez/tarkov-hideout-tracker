import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { readRemote } from "./remote";

test("remote catalogs share one release, reject unsafe paths and retry a failed manifest", async (t) => {
	const client = new QueryClient();
	t.after(() => client.clear());
	const origin = "https://catalog.example";
	const release = "2027-01-02T11-19-51-368Z";
	const requests: string[] = [];
	t.mock.method(globalThis, "fetch", async (url: string) => {
		requests.push(url);
		return Response.json(
			url.endsWith("latest.json") ? { format: 1, release: requests.length === 1 ? "../bad" : release } : {},
		);
	});
	const read = (mode: "regular" | "pve") => readRemote(origin, mode, undefined, client);
	await assert.rejects(read("regular"), /Invalid catalog release/);
	await Promise.all([read("regular"), read("pve")]);
	assert.deepEqual(requests, [
		origin + "/latest.json",
		origin + "/latest.json",
		origin + "/releases/" + release + "/regular.json",
		origin + "/releases/" + release + "/pve.json",
	]);
});

for (const failure of ["404", "cors", "unchanged", "aborted", "500", "twice"]) {
	test("remote release recovery: " + failure, async (t) => {
		const client = new QueryClient();
		t.after(() => client.clear());
		const controller = new AbortController();
		const origin = "https://catalog.example";
		const old = "2027-01-02T11-19-51-368Z";
		const next = "2027-01-02T12-19-51-368Z";
		let pointers = 0;
		const reads: string[] = [];
		t.mock.method(globalThis, "fetch", async (url: string) => {
			if (url.endsWith("latest.json"))
				return Response.json({ format: 1, release: ++pointers === 1 || failure === "unchanged" ? old : next });
			reads.push(url);
			if (url.includes(next) && failure !== "twice") return Response.json({ ok: true });
			if (failure === "aborted") controller.abort();
			if (failure === "cors" || failure === "aborted") throw new TypeError("Failed to fetch");
			return new Response(null, { status: failure === "500" ? 500 : 404 });
		});
		const result = readRemote(origin, "regular", controller.signal, client);
		if (failure === "404" || failure === "cors") {
			assert.deepEqual(await result, { ok: true });
			await readRemote(origin, "pve", undefined, client);
			assert.equal(reads[2], origin + "/releases/" + next + "/pve.json");
		} else await assert.rejects(result);
		assert.equal(pointers, failure === "500" || failure === "aborted" ? 1 : 2);
		assert.equal(reads.length, failure === "twice" ? 2 : ["404", "cors"].includes(failure) ? 3 : 1);
	});
}
