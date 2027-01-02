import type { TarkovDataMode } from "@/types/common";
import type { TarkovDataRepository } from "@/server/repositories/tarkov-data/types";
export * from "../../lib/catalog/query-utils";

export async function getDefaultRepository(scope?: {
	mode: TarkovDataMode;
	contentVersion: string;
}): Promise<TarkovDataRepository> {
	const { createPostgresRepository } = await import("@/server/repositories/tarkov-data/postgres-repository");
	return createPostgresRepository(scope);
}
