import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AwsClient } from "aws4fetch";
import { CATALOG_POINTER } from "../../src/lib/catalog/release";

export interface CatalogBucket {
	put(key: string, json: string): Promise<void>;
	keys(): AsyncIterable<string>;
	remove(key: string): Promise<void>;
}

function cliBucket(bucket: string): CatalogBucket {
	const run = promisify(execFile);
	async function cf(...args: string[]) {
		args.push("--bucket-name", bucket);
		const options = { timeout: 90000, windowsHide: true, maxBuffer: 8388608 };
		const result =
			process.platform === "win32"
				? await run(
						"powershell.exe",
						[
							"-NoProfile",
							"-NonInteractive",
							"-Command",
							"$params = ConvertFrom-Json -InputObject $env:CATALOG_ARGS; cf.ps1 r2 objects @params; exit $LASTEXITCODE",
						],
						{ ...options, env: { ...process.env, CATALOG_ARGS: JSON.stringify(args) } },
					)
				: await run("cf", ["r2", "objects", ...args], options);
		return result.stdout;
	}
	return {
		async put(key, json) {
			const dir = await mkdtemp(join(tmpdir(), "catalog-upload-"));
			const file = join(dir, "catalog.json");
			try {
				await writeFile(file, json);
				await cf("put", key, "--content-type", "application/json", "--file", file);
			} finally {
				await unlink(file).catch(() => {});
				await rmdir(dir);
			}
		},
		async *keys() {
			let after = "";
			for (;;) {
				const page = JSON.parse(await cf("list", "--prefix", "releases/", ...(after ? ["--start-after", after] : [])));
				if (!Array.isArray(page)) throw new Error("Invalid R2 listing");
				if (!page.length) return;
				const last = page.at(-1).key;
				if (!last || last === after) throw new Error("R2 listing did not advance");
				for (const entry of page) yield entry.key;
				after = last;
			}
		},
		async remove(key) {
			await cf("delete", key, "--force");
		},
	};
}

export function uploader(env: NodeJS.ProcessEnv): CatalogBucket {
	const bucket = env.CATALOG_R2_BUCKET?.trim();
	if (!bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket))
		throw new Error("Set CATALOG_R2_BUCKET to a valid bucket name");
	if (env.CATALOG_R2_TRANSPORT === "cf") return cliBucket(bucket);
	const account = env.CATALOG_R2_ACCOUNT_ID?.trim();
	const accessKeyId = env.CATALOG_R2_ACCESS_KEY_ID?.trim();
	const secretAccessKey = env.CATALOG_R2_SECRET_ACCESS_KEY?.trim();
	if (!account || !/^[a-f0-9]{32}$/i.test(account) || !accessKeyId || !secretAccessKey)
		throw new Error("Missing R2 account ID or bucket credentials");
	const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 0 });
	const base = "https://" + account + ".r2.cloudflarestorage.com/" + bucket;
	async function request(path: string, method: string, json?: string) {
		const response = await client.fetch(base + path, {
			method,
			body: json,
			signal: AbortSignal.timeout(90000),
			redirect: "error",
			headers:
				json === undefined
					? {}
					: {
							"Content-Type": "application/json",
							"Cache-Control": path === "/" + CATALOG_POINTER ? "no-store" : "public,max-age=31536000,immutable",
						},
		});
		if (response.ok && method === "GET") return response.text();
		await response.body?.cancel();
		if (!response.ok) throw new Error("R2 " + method + " failed (HTTP " + response.status + ")");
		return "";
	}
	return {
		async put(key, json) {
			await request("/" + key, "PUT", json);
		},
		async remove(key) {
			await request("/" + key, "DELETE");
		},
		async *keys() {
			const params = new URLSearchParams({ "list-type": "2", prefix: "releases/", "encoding-type": "url" });
			for (;;) {
				const xml = await request("?" + params, "GET");
				// URL encoding keeps arbitrary object names out of XML markup.
				for (const match of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) yield decodeURIComponent(match[1]);
				if (xml.includes("<IsTruncated>false</IsTruncated>")) return;
				const token = xml
					.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1]
					.replaceAll("&amp;", "&");
				if (!token || token === params.get("continuation-token")) throw new Error("Invalid R2 listing");
				params.set("continuation-token", token);
			}
		},
	};
}
