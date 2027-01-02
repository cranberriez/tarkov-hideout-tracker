import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

function previewBuild(
	environment: string,
	branch: string,
	source: string,
	origin = "https://data.tarkovhideout.com",
	project = "tarkov-hideout-tracker",
) {
	// Load the actual build config in a fresh process to isolate environment and module caches.
	return execFileSync(
		process.execPath,
		[
			"--import",
			"jiti/register",
			"-e",
			"process.stdout.write(require('./next.config.ts').default.env.CATALOG_R2_PREVIEW)",
		],
		{
			encoding: "utf8",
			stdio: "pipe",
			env: {
				...process.env,
				VERCEL_ENV: environment,
				VERCEL_PROJECT_NAME: project,
				VERCEL_GIT_COMMIT_REF: branch,
				NEXT_PUBLIC_CATALOG_SOURCE: source,
				NEXT_PUBLIC_CATALOG_ORIGIN: origin,
			},
		},
	);
}

test("only the opted-in development preview uses R2", () => {
	assert.equal(previewBuild("preview", "development", "r2"), "true");
	assert.equal(previewBuild("production", "development", "r2"), "false");
	assert.equal(previewBuild("production", "main", "r2"), "false");
	assert.equal(previewBuild("production", "development", "r2", undefined, "tht-development"), "true");
	assert.equal(previewBuild("production", "development", "api", undefined, "tht-development"), "false");
	assert.equal(previewBuild("production", "main", "r2", undefined, "tht-development"), "false");
	assert.equal(previewBuild("preview", "feature", "r2"), "false");
	assert.equal(previewBuild("preview", "development", "api"), "false");
	assert.equal(previewBuild("preview", "development", ""), "false");
	assert.throws(() => previewBuild("preview", "development", "r2", ""), /NEXT_PUBLIC_CATALOG_ORIGIN/);
	assert.throws(() => previewBuild("preview", "development", "r2", "http://example.org"), /NEXT_PUBLIC_CATALOG_ORIGIN/);
});
