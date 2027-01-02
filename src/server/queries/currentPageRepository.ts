import type { TarkovDataMode } from "@/types/common";
import type { TarkovDataRepository } from "@/server/repositories/tarkov-data/types";
import { withCatalogVersion } from "@/server/db/postgres-read";
import { getDefaultRepository } from "./query-utils";

export function withPageRepository<T>(
	mode: TarkovDataMode,
	read: (repository: TarkovDataRepository, catalogVersion: string) => Promise<T>,
): Promise<T> {
	return withCatalogVersion(mode, async (contentVersion) =>
		read(await getDefaultRepository({ mode, contentVersion }), contentVersion),
	);
}
