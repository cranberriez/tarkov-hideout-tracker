// Pages advanced mode. Serve only the public release pointer and mode snapshots.
const snapshot = /^releases\/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\/(regular|pve|pvp-season)\.json$/;
const origins = new Set([
	"http://localhost:3000",
	"http://127.0.0.1:3000",
	"https://dev.tarkovhideout.com",
	"https://tarkovhideout.com",
	"https://www.tarkovhideout.com",
]);

const catalogHandler = {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		const key = url.pathname.slice(1);
		const origin = request.headers.get("Origin");
		const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" });
		if (origins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
		if (request.method !== "GET" && request.method !== "HEAD") {
			headers.set("Allow", "GET, HEAD");
			return new Response(null, { status: 405, headers });
		}
		const immutable = snapshot.test(key);
		if (!immutable && key !== "latest.json") return new Response(null, { status: 404, headers });
		const head = request.method === "HEAD";
		// A cached response never carries another visitor's Origin header.
		const cacheKey = url.origin + url.pathname;
		const cache = immutable && !head ? caches.default : null;
		const hit = await cache?.match(cacheKey);
		if (hit) {
			const response = new Response(hit.body, hit);
			for (const [k, v] of headers) if (k !== "cache-control") response.headers.set(k, v);
			return response;
		}
		const object = head ? await env.CATALOG.head(key) : await env.CATALOG.get(key);
		if (!object) return new Response(null, { status: 404, headers });
		const result = new Response(head ? null : object.body, {
			headers: {
				"Content-Type": "application/json; charset=utf-8",
				"Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-store",
				ETag: object.httpEtag,
			},
		});
		if (cache) ctx.waitUntil(cache.put(cacheKey, result.clone()));
		for (const [k, v] of headers) if (k !== "cache-control") result.headers.set(k, v);
		return result;
	},
};

export default catalogHandler;
