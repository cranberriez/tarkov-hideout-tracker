import assert from "node:assert/strict";
import test from "node:test";
import { catalogPassDomains, createSiteNotifier, loadRevalidateConfig, warmUrlFor } from "./revalidate";

const config = {
	url: "https://site.example/api/internal/revalidate",
	secret: "s3cret",
	warmUrl: "https://site.example/api/internal/warm",
};

test("revalidation is a no-op unless both the URL and the secret are set", async () => {
	assert.equal(loadRevalidateConfig({ SITE_REVALIDATE_URL: "https://x" }), null);
	assert.equal(loadRevalidateConfig({ REVALIDATE_SECRET: "x" }), null);
	assert.deepEqual(
		loadRevalidateConfig({ SITE_REVALIDATE_URL: " https://x/api/internal/revalidate ", REVALIDATE_SECRET: " y " }),
		{
			url: "https://x/api/internal/revalidate",
			secret: "y",
			warmUrl: "https://x/api/internal/warm",
		},
	);
	assert.equal(warmUrlFor("https://x/api/internal/revalidate/"), "https://x/api/internal/warm");
	assert.equal(warmUrlFor("https://x/hook"), "https://x/warm");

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
	const seen: { url: string; body: unknown; secret: string | null }[] = [];
	const delays: number[] = [];
	let failuresLeft = 2;
	const notifier = createSiteNotifier(config, {
		sleep: async (ms) => void delays.push(ms),
		fetch: (async (url: string, init: RequestInit) => {
			seen.push({
				url,
				body: JSON.parse(String(init.body)),
				secret: new Headers(init.headers).get("x-revalidate-secret"),
			});
			if (url === config.url && failuresLeft-- > 0) return new Response(null, { status: 503 });
			return new Response("{}", { status: 200 });
		}) as typeof fetch,
	});
	notifier.notify("pvp-season", ["prices", "offers"]);
	notifier.warmPending("pvp-season");
	await notifier.drain();
	assert.equal(seen.length, 4, "two failures, a success, then the warm call");
	assert.deepEqual(seen[0], {
		url: config.url,
		body: { mode: "pvp-season", domains: ["prices", "offers"] },
		secret: "s3cret",
	});
	assert.deepEqual(seen[3], { url: config.warmUrl, body: { mode: "pvp-season" }, secret: "s3cret" });
	assert.equal(delays.length, 2);

	// Every revalidate attempt fails: one try plus three retries, then abandoned without throwing, and no warm.
	seen.length = 0;
	delays.length = 0;
	failuresLeft = Infinity;
	notifier.notify("regular", ["analytics"]);
	notifier.warmPending();
	await notifier.drain();
	assert.equal(seen.length, 4);
	assert.ok(seen.every((call) => call.url === config.url));
	assert.equal(delays.length, 3);
});

test("warming follows a successful revalidate, is serialized, retried like it, and never blocks or throws", async () => {
	const seen: string[] = [];
	const delays: number[] = [];
	let active = 0;
	let overlapped = false;
	let warmFailures = 0;
	const notifier = createSiteNotifier(config, {
		sleep: async (ms) => void delays.push(ms),
		fetch: (async (url: string, init: RequestInit) => {
			const { mode } = JSON.parse(String(init.body)) as { mode: string };
			seen.push(`${url === config.warmUrl ? "warm" : "revalidate"}:${mode}`);
			if (url !== config.warmUrl) return new Response("{}", { status: 200 });
			active += 1;
			overlapped ||= active > 1;
			await new Promise((resolve) => setTimeout(resolve, 5));
			active -= 1;
			return warmFailures-- > 0 ? new Response(null, { status: 502 }) : new Response("{}", { status: 200 });
		}) as typeof fetch,
	});
	// notify returns at once; a catalog pass notifies several modes together.
	for (const mode of ["pvp-season", "regular", "pve"] as const) notifier.notify(mode, ["prices"]);
	notifier.warmPending();
	await notifier.drain();
	assert.equal(overlapped, false, "one warm at a time");
	assert.deepEqual(seen.filter((entry) => entry.startsWith("warm")).sort(), [
		"warm:pve",
		"warm:pvp-season",
		"warm:regular",
	]);
	for (const mode of ["pvp-season", "regular", "pve"])
		assert.ok(seen.indexOf(`revalidate:${mode}`) < seen.indexOf(`warm:${mode}`), "warm only after its revalidate");

	// A warm that keeps failing is retried three times, then abandoned; nothing throws.
	seen.length = 0;
	delays.length = 0;
	warmFailures = Infinity;
	notifier.notify("pve", ["analytics"]);
	notifier.warmPending("pve");
	await notifier.drain();
	assert.equal(seen.filter((entry) => entry === "warm:pve").length, 4);
	assert.equal(delays.length, 3);

	// A second notification for a mode already waiting for its warm shares that warm.
	seen.length = 0;
	warmFailures = 0;
	notifier.notify("regular", ["prices"]);
	notifier.notify("regular", ["analytics"]);
	notifier.warmPending("regular");
	notifier.warmPending("regular");
	await notifier.drain();
	assert.equal(seen.filter((entry) => entry === "revalidate:regular").length, 2);
	assert.equal(seen.filter((entry) => entry === "warm:regular").length, 1, "one warm serves both notifications");
});

test("push then analysis in one cycle gives exactly one warm, made after both revalidates", async () => {
	const seen: string[] = [];
	const notifier = createSiteNotifier(config, {
		fetch: (async (url: string, init: RequestInit) => {
			const body = JSON.parse(String(init.body)) as { mode: string; domains?: string[] };
			seen.push(url === config.warmUrl ? `warm:${body.mode}` : `revalidate:${body.mode}:${body.domains?.join("+")}`);
			if (url === config.url) await new Promise((resolve) => setTimeout(resolve, 5));
			return new Response("{}", { status: 200 });
		}) as typeof fetch,
	});
	notifier.notify("pve", ["prices", "offers"]);
	notifier.notify("pve", ["analytics"]);
	notifier.warmPending("pve"); // requested while both revalidates are still in flight
	await notifier.drain();
	assert.deepEqual(seen.slice(0, 2).sort(), ["revalidate:pve:analytics", "revalidate:pve:prices+offers"]);
	assert.deepEqual(seen.slice(2), ["warm:pve"]);

	// Nothing revalidated since that warm: asking again does not call the site.
	seen.length = 0;
	notifier.warmPending();
	await notifier.drain();
	assert.deepEqual(seen, []);
});

test("a 429 from the warm route gets exactly one deferred warm after its Retry-After, then no more", async () => {
	for (const [answers, expectedWarms, expectedWait] of [
		[[429, 200], 2, 4_000 + 1_000],
		[[429, 429, 200], 2, 4_000 + 1_000],
	] as const) {
		const seen: string[] = [];
		const delays: number[] = [];
		let warmCalls = 0;
		const notifier = createSiteNotifier(config, {
			sleep: async (ms) => void delays.push(ms),
			fetch: (async (url: string) => {
				if (url !== config.warmUrl) return new Response("{}", { status: 200 });
				seen.push("warm");
				const status = answers[warmCalls++];
				return status === 429
					? new Response(JSON.stringify({ error: "too-frequent" }), { status, headers: { "Retry-After": "4" } })
					: new Response("{}", { status: 200 });
			}) as typeof fetch,
		});
		notifier.notify("pve", ["prices"]);
		notifier.warmPending("pve");
		await notifier.drain();
		assert.equal(seen.length, expectedWarms, "the refused warm and one deferred retry, never a third");
		assert.deepEqual(delays, [expectedWait], "no retry-loop sleeps: one wait of Retry-After plus the margin");
	}

	// No Retry-After header: the body's retryAfterSeconds, then the route's default.
	for (const [response, wait] of [
		[() => Response.json({ retryAfterSeconds: 7 }, { status: 429 }), 8_000],
		[() => new Response(null, { status: 429 }), 31_000],
	] as const) {
		const delays: number[] = [];
		const notifier = createSiteNotifier(config, {
			sleep: async (ms) => void delays.push(ms),
			fetch: (async (url: string) => (url === config.warmUrl ? response() : new Response("{}"))) as typeof fetch,
		});
		notifier.notify("regular", ["analytics"]);
		notifier.warmPending("regular");
		await notifier.drain();
		assert.deepEqual(delays, [wait]);
	}
});

test("a catalog pass sends the catalog domain only for modes whose content changed", () => {
	assert.deepEqual(catalogPassDomains("pve", ["pve"]), ["catalog", "prices", "offers", "status"]);
	assert.deepEqual(catalogPassDomains("regular", ["pve"]), ["prices", "offers", "status"]);
	assert.deepEqual(catalogPassDomains("regular", []), ["prices", "offers", "status"]);
	assert.deepEqual(catalogPassDomains("regular", undefined), ["catalog", "prices", "offers", "status"]);
});

test("4xx answers and an unconfigured site (503 unavailable) are logged once and never retried", async () => {
	for (const reply of [
		() => new Response("{}", { status: 401 }),
		() => new Response("{}", { status: 400 }),
		() => Response.json({ error: "unavailable" }, { status: 503 }),
	]) {
		let calls = 0;
		const delays: number[] = [];
		const notifier = createSiteNotifier(config, {
			sleep: async (ms) => void delays.push(ms),
			fetch: (async () => {
				calls += 1;
				return reply();
			}) as typeof fetch,
		});
		notifier.notify("regular", ["prices"]);
		await notifier.drain();
		assert.equal(calls, 1);
		assert.equal(delays.length, 0);
	}
});

test("a stop cuts a retry wait short and a drain is bounded, aborting what is still running", async () => {
	// A retry waiting on a long sleep ends as soon as the notifier is stopped.
	let calls = 0;
	const stoppable = createSiteNotifier(config, {
		sleep: () => new Promise<void>(() => undefined),
		fetch: (async () => {
			calls += 1;
			return new Response(null, { status: 502 });
		}) as typeof fetch,
	});
	stoppable.notify("pve", ["prices"]);
	await new Promise((resolve) => setTimeout(resolve, 10));
	stoppable.stop();
	await stoppable.drain(1_000);
	assert.equal(calls, 1);

	// A request that never answers is aborted when the drain bound passes.
	let signal: AbortSignal | undefined;
	const hung = createSiteNotifier(config, {
		fetch: ((_url: string, init: RequestInit) => {
			signal = init.signal as AbortSignal;
			return new Promise((_resolve, reject) => signal!.addEventListener("abort", () => reject(new Error("aborted"))));
		}) as typeof fetch,
	});
	hung.notify("regular", ["prices"]);
	const started = Date.now();
	await hung.drain(50);
	assert.ok(Date.now() - started < 2_000);
	assert.equal(signal?.aborted, true);
});
