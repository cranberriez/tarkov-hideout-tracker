import assert from "node:assert/strict";
import test from "node:test";
import { createSiteNotifier, loadRevalidateConfig } from "./revalidate";

const config = { url: "https://site.example/api/internal/revalidate", secret: "s3cret" };

test("revalidation is a no-op unless both the URL and the secret are set", async () => {
	assert.equal(loadRevalidateConfig({ SITE_REVALIDATE_URL: "https://x" }), null);
	assert.equal(loadRevalidateConfig({ REVALIDATE_SECRET: "x" }), null);
	assert.deepEqual(loadRevalidateConfig({ SITE_REVALIDATE_URL: " https://x ", REVALIDATE_SECRET: " y " }), {
		url: "https://x",
		secret: "y",
	});

	let calls = 0;
	const notifier = createSiteNotifier(null, {
		fetch: async () => {
			calls += 1;
			return new Response();
		},
	});
	notifier.notify("pve", ["prices"]);
	await notifier.drain();
	assert.equal(calls, 0);
});

test("revalidation posts the mode and domains with the secret, retries three times, and never throws", async () => {
	const seen: { body: unknown; secret: string | null }[] = [];
	const delays: number[] = [];
	let failuresLeft = 2;
	const notifier = createSiteNotifier(config, {
		sleep: async (ms) => void delays.push(ms),
		fetch: (async (_url: string, init: RequestInit) => {
			seen.push({
				body: JSON.parse(String(init.body)),
				secret: new Headers(init.headers).get("x-revalidate-secret"),
			});
			if (failuresLeft-- > 0) return new Response(null, { status: 503 });
			return new Response("{}", { status: 200 });
		}) as typeof fetch,
	});
	notifier.notify("pvp-season", ["prices", "offers"]);
	await notifier.drain();
	assert.equal(seen.length, 3, "two failures then a success");
	assert.deepEqual(seen[0], { body: { mode: "pvp-season", domains: ["prices", "offers"] }, secret: "s3cret" });
	assert.equal(delays.length, 2);

	// Every attempt fails: one try plus three retries, then the call is abandoned without throwing.
	seen.length = 0;
	delays.length = 0;
	failuresLeft = Infinity;
	notifier.notify("regular", ["analytics"]);
	await notifier.drain();
	assert.equal(seen.length, 4);
	assert.equal(delays.length, 3);
});
