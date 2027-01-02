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

const primary = "https://data.tarkovhideout.com";
const pages = "https://tarkovhideout-data.pages.dev";
const version = "2027-01-02T12-30-20-359Z";

test("DNS failure retries both manifest and exact mode key on Pages", async (t) => {
	const requests: string[] = [];
	t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
		requests.push(url);
		if (url.endsWith("latest.json")) assert.equal(init.cache, "no-store");
		if (url.startsWith(primary)) throw new TypeError("Failed to fetch");
		return Response.json(url.endsWith("latest.json") ? { format: 1, release: version } : { ok: true });
	});
	assert.deepEqual(await readRemote(primary, "pve"), { ok: true });
	const path = "/releases/" + version + "/pve.json";
	assert.deepEqual(requests, [primary + "/latest.json", pages + "/latest.json", primary + path, pages + path]);
});

test("failover is bounded and never masks cancellation or invalid manifests", async (t) => {
	const controller = new AbortController();
	let calls = 0;
	t.mock.method(globalThis, "fetch", async () => {
		calls++;
		if (calls <= 2) return new Response(null, { status: 503 });
		if (calls === 3) return Response.json({ format: 1, release: "../bad" });
		controller.abort();
		throw new TypeError("cancelled");
	});
	await assert.rejects(readRemote(primary, "regular"), /503/);
	assert.equal(calls, 2);
	await assert.rejects(readRemote(primary, "regular"), /Invalid catalog release/);
	assert.equal(calls, 3);
	await assert.rejects(readRemote(primary, "regular", controller.signal), /cancelled/);
	assert.equal(calls, 4);
});
