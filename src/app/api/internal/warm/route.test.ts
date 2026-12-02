import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { createJiti } from "jiti";

const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: {
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
	},
});
const { POST } = await jiti.import<typeof import("./route")>("./route.ts");

function post(body: string, secret?: string) {
	return POST(
		new Request("http://localhost/api/internal/warm", {
			method: "POST",
			headers: secret === undefined ? {} : { "x-revalidate-secret": secret },
			body,
		}),
	);
}

// Every rejected request returns before the route touches a cache or a database.
test("warm route needs the shared secret and a known mode before it reads anything", async (t) => {
	const previous = process.env.REVALIDATE_SECRET;
	t.after(() => {
		if (previous === undefined) delete process.env.REVALIDATE_SECRET;
		else process.env.REVALIDATE_SECRET = previous;
	});
	const body = JSON.stringify({ mode: "pve" });

	delete process.env.REVALIDATE_SECRET;
	assert.equal((await post(body, "anything")).status, 503, "unset secret");

	process.env.REVALIDATE_SECRET = "s3cret";
	assert.equal((await post(body)).status, 401, "missing header");
	assert.equal((await post(body, "wrong")).status, 401, "wrong secret");
	for (const bad of ["{", "null", "{}", JSON.stringify({ mode: "all" }), JSON.stringify({ mode: "pvp" }), "x".repeat(2000)])
		assert.equal((await post(bad, "s3cret")).status, 400, bad.slice(0, 20));
});
