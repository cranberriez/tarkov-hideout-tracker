import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { ROUTE_CACHE_POLICY, cacheControl, cacheHeaders, isCompleteItemView } from "./cache-policy";

const sourceRoot = path.join(process.cwd(), "src");
const POLICY_FILE = "src/app/api/_lib/cache-policy.ts";

function sourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const entryPath = path.join(directory, entry.name);
		if (entry.isDirectory()) return sourceFiles(entryPath);
		return /\.(?:ts|tsx)$/.test(entry.name) ? [entryPath] : [];
	});
}

const relative = (file: string) => path.relative(process.cwd(), file).replaceAll("\\", "/");
const isTest = (file: string) => /\.test\.tsx?$/.test(file);
const files = sourceFiles(sourceRoot).filter((file) => !isTest(file));
const routeFiles = files.filter((file) => /(?:^|[\\/])route\.tsx?$/.test(file));
const ids = Object.keys(ROUTE_CACHE_POLICY);
const read = (file: string) => readFileSync(file, "utf8");

test("every route handler takes its caching from the registry", () => {
	assert.ok(routeFiles.length > 0);
	const missing = routeFiles.filter((file) => {
		const source = read(file);
		return !/@\/app\/api\/_lib\/cache-policy/.test(source) && !ids.some((id) => source.includes(`"${id}"`));
	});
	assert.deepEqual(missing.map(relative), []);
});

test("no cache header string is written outside the policy file", () => {
	// A client request header (cache-busting a fetch) is not a response policy.
	const requestSide = new Set(["src/features/items/deferred-prices.ts"]);
	const violations = files
		.filter((file) => relative(file) !== POLICY_FILE && !requestSide.has(relative(file)))
		.filter((file) => /cache-control|\bs-maxage\b|CacheControl\./i.test(read(file).replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, "")))
		.map(relative);
	assert.deepEqual(violations, []);
});

test("every registry entry is used and every route ID in source is registered", () => {
	const sources = files.filter((file) => relative(file) !== POLICY_FILE).map(read);
	const unused = ids.filter((id) => !sources.some((source) => source.includes(`"${id}"`)));
	assert.deepEqual(unused, []);

	const referenced = new Set<string>();
	for (const source of sources) {
		for (const match of source.matchAll(/(?:cacheHeaders|cacheControl|readModeParam|readItemRouteParams|itemDatabaseErrorResponse)\([^"'`)]*?"([a-z][^"]*)"/g))
			referenced.add(match[1]);
	}
	// The pattern also catches the outcome argument (`cacheHeaders(routeId, "invalid")`), which is not an ID.
	const outcomes = ["complete", "partial", "empty", "notFound", "invalid", "conflict", "unauthorized", "bulk", "error"];
	assert.deepEqual(
		[...referenced].filter((id) => !ids.includes(id) && !outcomes.includes(id)),
		[],
	);
});

test("every entry states its reason and data domains", () => {
	for (const [id, entry] of Object.entries(ROUTE_CACHE_POLICY)) {
		assert.ok(entry.reason.length > 20, `${id} reason`);
		assert.ok(entry.domains.length > 0, `${id} domains`);
	}
});

test("private, player and worker routes never get a public policy", () => {
	const outcomes = ["complete", "partial", "empty", "notFound", "invalid", "conflict", "unauthorized", "bulk", "error"] as const;
	for (const id of ["group/auth", "proxy/legacy-redirect", "internal/revalidate", "internal/warm", "season-news", "season-news/status"] as const) {
		for (const outcome of outcomes) assert.doesNotMatch(cacheControl(id, outcome), /public|max-age=[1-9]/, `${id} ${outcome}`);
	}
	assert.equal(cacheControl("internal/warm", "complete"), "no-store");
});

test("partial, error and invalid outcomes are never shared-cached unless an entry opts in", () => {
	for (const [id, entry] of Object.entries(ROUTE_CACHE_POLICY) as [keyof typeof ROUTE_CACHE_POLICY, Record<string, unknown>][]) {
		for (const outcome of ["partial", "error", "invalid", "conflict", "unauthorized", "bulk"] as const) {
			if (entry[outcome]) continue;
			assert.match(cacheControl(id, outcome), /no-store/, `${id} ${outcome}`);
		}
	}
});

test("every complete answer is shared-cached, or its entry says why not", () => {
	// Surfaces a new or changed route that leaves a cacheable answer as a function run on every request.
	const uncached = (Object.entries(ROUTE_CACHE_POLICY) as [keyof typeof ROUTE_CACHE_POLICY, { uncachedBecause?: string }][])
		.filter(([id]) => !/^public\b/.test(cacheControl(id, "complete")))
		.filter(([, entry]) => !entry.uncachedBecause || entry.uncachedBecause.length < 10)
		.map(([id]) => id);
	assert.deepEqual(uncached, []);
	// And the reverse: a stated reason on a publicly cached entry is stale.
	for (const [id, entry] of Object.entries(ROUTE_CACHE_POLICY) as [keyof typeof ROUTE_CACHE_POLICY, { uncachedBecause?: string }][]) {
		if (entry.uncachedBecause) assert.doesNotMatch(cacheControl(id, "complete"), /^public\b/, `${id} is cached but says why not`);
	}
});

test("catalog-keyed page data refreshes in the background instead of blocking after the CDN hour", () => {
	// Page data whose only volatile input is trader offers (prices load separately) changes rarely, so the
	// first request after the hour should get the cached copy while the CDN refreshes it.
	const catalogKeyed = (Object.entries(ROUTE_CACHE_POLICY) as [keyof typeof ROUTE_CACHE_POLICY, { domains: readonly string[] }][])
		.filter(([id]) => id.startsWith("page-data/"))
		.filter(([, entry]) => entry.domains.every((domain) => domain === "catalog" || domain === "offers"));
	assert.ok(catalogKeyed.length >= 8);
	for (const [id] of catalogKeyed) {
		assert.match(cacheControl(id, "complete"), /s-maxage=3600, stale-while-revalidate=3600$/, id);
		assert.equal(cacheControl(id, "partial"), "no-store", id);
		assert.equal(cacheControl(id, "error"), "no-store", id);
	}
	assert.equal(cacheControl("page-data/profit:priced", "complete"), "public, max-age=300, s-maxage=300");
});

test("season preview images pin the CDN headers; other routes set only Cache-Control", () => {
	const pinned = cacheHeaders("og/season-preview", "complete");
	assert.equal(pinned["CDN-Cache-Control"], pinned["Cache-Control"]);
	assert.equal(pinned["Vercel-CDN-Cache-Control"], pinned["Cache-Control"]);
	assert.deepEqual(Object.keys(cacheHeaders("items/relations", "complete")), ["Cache-Control"]);
});

test("item views with source errors are partial", () => {
	assert.equal(isCompleteItemView({ errors: { items: null } }), true);
	assert.equal(isCompleteItemView({ errors: { items: "failed" } }), false);
	assert.equal(isCompleteItemView({ errors: {}, pricesError: "failed" }), false);
});
