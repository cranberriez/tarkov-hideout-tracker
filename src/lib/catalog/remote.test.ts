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
