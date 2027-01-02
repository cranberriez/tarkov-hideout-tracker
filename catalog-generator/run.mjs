import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { createJiti } from "jiti";

const resolve = (path) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: { "@": resolve("../src"), "server-only": require.resolve("server-only").replace(/index\.js$/, "empty.js") },
});
if (!["once", "verify"].includes(process.argv[2]) || process.argv.length !== 3) {
	console.error("Usage: node run.mjs once|verify");
	process.exitCode = 1;
} else {
	try {
		if (process.argv[2] === "verify") {
			const { verify } = await jiti.import("./src/verify.ts");
			await verify(resolve("./output"));
		} else {
			for (const path of ["../.env.local", "../.env"])
				if (existsSync(resolve(path))) process.loadEnvFile(resolve(path));
			const { generate } = await jiti.import("./src/generate.ts");
			await generate(resolve("./output"));
		}
	} catch (error) {
		// A Drizzle error can contain a large SQL statement and parameters.
		const reason = error.cause?.code || error.code || error.message.split("\n")[0];
		console.error("Catalog generation failed:", reason);
		process.exitCode = 1;
	}
}
