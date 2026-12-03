import { NextResponse } from "next/server";
import {
	DatabaseConfigurationError,
	DatabaseRecordNotFoundError,
	DatabaseTransientReadError,
} from "@/server/db/errors";
import { cacheHeaders, type RouteCacheId } from "@/app/api/_lib/cache-policy";

export function itemDatabaseErrorResponse(routeId: RouteCacheId, error: unknown, unavailableMessage: string) {
	const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
	if (
		error instanceof DatabaseTransientReadError ||
		code.startsWith("08") ||
		["57P01", "57P02", "57P03", "53300", "ECONNREFUSED", "ETIMEDOUT", "EHOSTUNREACH"].includes(code)
	) {
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : unavailableMessage },
			{ status: 503, headers: cacheHeaders(routeId, "error") },
		);
	}
	if (error instanceof DatabaseRecordNotFoundError) {
		return NextResponse.json(
			{ error: "Item data was not found" },
			{ status: 404, headers: cacheHeaders(routeId, "notFound") },
		);
	}

	console.error(unavailableMessage, error);
	return NextResponse.json(
		{ error: unavailableMessage },
		{
			status: error instanceof DatabaseConfigurationError ? 503 : 502,
			headers: cacheHeaders(routeId, "error"),
		},
	);
}
