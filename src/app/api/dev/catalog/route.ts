import { isTarkovJsonGameMode } from "@/lib/game-mode";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";

export async function GET(request: Request) {
	const headers = cacheHeaders("dev/catalog", "complete");
	if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404, headers });
	const mode = new URL(request.url).searchParams.get("mode");
	if (!isTarkovJsonGameMode(mode)) return Response.json({ error: "Invalid mode" }, { status: 400, headers });
	try {
		const { readPreview } = await import("../../../../../catalog-generator/src/read-preview");
		const json = await readPreview(mode);
		return new Response(json, { headers: { ...headers, "Content-Type": "application/json" } });
	} catch {
		return Response.json(
			{ error: "No local snapshot. Run pnpm --dir catalog-generator run once." },
			{ status: 503, headers },
		);
	}
}
