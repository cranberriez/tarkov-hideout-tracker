import assert from "node:assert/strict";
import { createServer } from "node:http";
import path from "node:path";
import test, { mock } from "node:test";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";
import { notifySite } from "./notify-site.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const jiti = createJiti(import.meta.url);

async function withSite(handler, run) {
	const requests = [];
	const server = createServer((request, response) => {
		let body = "";
		request.on("data", (chunk) => (body += chunk));
		request.on("end", () => {
			requests.push({ url: request.url, secret: request.headers["x-revalidate-secret"], body: JSON.parse(body) });
			handler(response);
		});
	});
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	try {
		await run(`http://127.0.0.1:${server.address().port}/api/internal/revalidate`, requests);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
}

test("CLI writes revalidate then warm each mode when the site variables are set, and nothing otherwise", async (t) => {
	const log = mock.method(console, "log", () => undefined);
	const saved = { url: process.env.SITE_REVALIDATE_URL, secret: process.env.REVALIDATE_SECRET };
	t.after(() => {
		log.mock.restore();
		for (const [name, value] of [
			["SITE_REVALIDATE_URL", saved.url],
			["REVALIDATE_SECRET", saved.secret],
		])
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
	});
	const updates = [
		{ mode: "regular", domains: ["prices", "offers", "status"] },
		{ mode: "pve", domains: ["catalog", "prices", "offers", "status"] },
	];

	await withSite(
		(response) => response.end("{}"),
		async (url, requests) => {
			process.env.SITE_REVALIDATE_URL = url;
			process.env.REVALIDATE_SECRET = "cli-secret";
			await notifySite(projectRoot, jiti, updates);
			assert.ok(requests.every((request) => request.secret === "cli-secret"));
			const sequence = requests.map((request) => `${request.url.split("/").pop()}:${request.body.mode}`);
			for (const { mode } of updates)
				assert.ok(
					sequence.indexOf(`revalidate:${mode}`) >= 0 &&
						sequence.indexOf(`revalidate:${mode}`) < sequence.indexOf(`warm:${mode}`),
					mode,
				);
			assert.deepEqual(
				requests.find((request) => request.url.endsWith("/revalidate") && request.body.mode === "pve").body.domains,
				updates[1].domains,
			);

			requests.length = 0;
			delete process.env.REVALIDATE_SECRET;
			await notifySite(projectRoot, jiti, updates);
			assert.equal(requests.length, 0, "no secret, no call");
		},
	);
});

test("a rejecting site is logged once and never fails the script", async (t) => {
	const log = mock.method(console, "log", () => undefined);
	t.after(() => log.mock.restore());
	await withSite(
		(response) => {
			response.statusCode = 401;
			response.end("{}");
		},
		async (url, requests) => {
			process.env.SITE_REVALIDATE_URL = url;
			process.env.REVALIDATE_SECRET = "wrong";
			await notifySite(projectRoot, jiti, [{ mode: "regular", domains: ["prices"] }]);
			assert.equal(requests.length, 1, "a 401 is not retried and no warm follows");
		},
	);
});
