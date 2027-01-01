import type { TarkovDataMode } from "@/types/common";
import { getCatalogVersion } from "@/server/db/postgres-read";
import { getDefaultRepository } from "./query-utils";

export async function getCurrentPageRepository(mode: TarkovDataMode) {
	return (await getVersionedPageRepository(mode)).repository;
}

export async function getVersionedPageRepository(mode: TarkovDataMode) {
	const contentVersion = await getCatalogVersion(mode);
	return { catalogVersion: contentVersion, repository: await getDefaultRepository({ mode, contentVersion }) };
}
