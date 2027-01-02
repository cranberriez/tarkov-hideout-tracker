import { execFile } from "node:child_process";
import { readFile, mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { AwsClient } from "aws4fetch";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { catalogKey, CATALOG_POINTER, RELEASE_NAME } from "../../src/lib/catalog/release";
import { validateSnapshot } from "../../src/lib/catalog/validate";
import { assemble } from "../../catalog-generator/src/model";

type Put = (key: string, json: string) => Promise<void>;

// Desktop testing uses the existing CLI login. Only the generated JSON is passed to cf.
function cliUploader(bucket: string): Put {
	return async (key, json) => {
		const dir = await mkdtemp(join(tmpdir(), "catalog-upload-"));
		const file = join(dir, "catalog.json");
		try {
			await writeFile(file, json);
			const run = promisify(execFile);
			const options = { timeout: 90000, windowsHide: true };
			if (process.platform === "win32") {
				await run(
					"powershell.exe",
					[
						"-NoProfile",
						"-NonInteractive",
						"-Command",
						"cf.cmd r2 objects put $env:UPLOAD_KEY --bucket-name $env:UPLOAD_BUCKET --content-type application/json --file $env:UPLOAD_FILE; exit $LASTEXITCODE",
					],
					{ ...options, env: { ...process.env, UPLOAD_KEY: key, UPLOAD_BUCKET: bucket, UPLOAD_FILE: file } },
				);
			} else
				await run(
					"cf",
					["r2", "objects", "put", key, "--bucket-name", bucket, "--content-type", "application/json", "--file", file],
					options,
				);
		} finally {
			await unlink(file).catch(() => {});
			await rmdir(dir);
		}
	};
}

export function uploader(env: NodeJS.ProcessEnv): Put {
	const bucket = env.CATALOG_R2_BUCKET?.trim();
	if (!bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket))
		throw new Error("Set CATALOG_R2_BUCKET to a valid bucket name");
	if (env.CATALOG_R2_TRANSPORT === "cf") return cliUploader(bucket);
	const account = env.CATALOG_R2_ACCOUNT_ID?.trim();
	const accessKeyId = env.CATALOG_R2_ACCESS_KEY_ID?.trim();
	const secretAccessKey = env.CATALOG_R2_SECRET_ACCESS_KEY?.trim();
	if (!account || !/^[a-f0-9]{32}$/i.test(account) || !accessKeyId || !secretAccessKey)
		throw new Error("Missing R2 account ID or bucket credentials");
	const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 0 });
	return async (key, json) => {
		const response = await client.fetch(`https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`, {
			method: "PUT",
			body: json,
			signal: AbortSignal.timeout(90000),
			redirect: "error",
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": key === CATALOG_POINTER ? "no-store" : "public,max-age=31536000,immutable",
			},
		});
		await response.body?.cancel();
		if (!response.ok) throw new Error(`R2 upload failed for ${key} (HTTP ${response.status})`);
	};
}

export async function publishRelease(root: string, release: string, put: Put) {
	if (!RELEASE_NAME.test(release)) throw new Error("Invalid catalog release");
	const dir = join(root, release);
	const meta = JSON.parse(await readFile(join(dir, "changes.json"), "utf8"));
	if (meta.generator !== "tarkov-catalog-v1" || meta.release !== release) throw new Error("Unmarked catalog release");
	const files = [];
	for (const mode of TARKOV_JSON_GAME_MODES) {
		const json = await readFile(join(dir, mode + ".json"), "utf8");
		const snapshot = validateSnapshot(JSON.parse(json), mode);
		assemble(snapshot, snapshot.market);
		files.push({ key: catalogKey(release, mode), json });
	}
	// Never advance the public pointer until all three mode objects have succeeded.
	for (const file of files) await put(file.key, file.json);
	await put(CATALOG_POINTER, JSON.stringify({ format: 1, release }));
}
