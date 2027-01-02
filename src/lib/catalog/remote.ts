import type { QueryClient } from "@tanstack/react-query";
import type { Snapshot } from "../../../catalog-generator/src/model";
import type { TarkovJsonGameMode } from "../game-mode";
import { fetchJson } from "../query/request";
import { catalogKey, CATALOG_POINTER, RELEASE_NAME } from "./release";

export async function readRemote(origin: string, mode: TarkovJsonGameMode, signal?: AbortSignal, client?: QueryClient) {
	const latest = async () => {
		const pointer = await fetchJson<{ format: number; release: string }>(origin + "/" + CATALOG_POINTER, {
			cache: "no-store",
		});
		if (pointer?.format !== 1 || typeof pointer.release !== "string" || !RELEASE_NAME.test(pointer.release))
			throw new Error("Invalid catalog release");
		return pointer.release;
	};
	// Pin the same publication across mode switches for the lifetime of this browser session.
	const release = client
		? await client.fetchQuery({
				queryKey: ["catalog-release", origin],
				queryFn: latest,
				staleTime: Infinity,
				gcTime: Infinity,
				retry: false,
			})
		: await latest();
	return fetchJson<Snapshot>(origin + "/" + catalogKey(release, mode), { signal });
}
