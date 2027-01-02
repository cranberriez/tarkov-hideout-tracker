import type { QueryClient } from "@tanstack/react-query";
import type { Snapshot } from "../../../catalog-generator/src/model";
import type { TarkovJsonGameMode } from "../game-mode";
import { fetchJson, RequestError } from "../query/request";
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
	const queryKey = ["catalog-release", origin];
	const resolve = (refresh = false) =>
		client
			? client.fetchQuery({
					queryKey,
					queryFn: latest,
					staleTime: refresh ? 0 : Infinity,
					gcTime: Infinity,
					retry: false,
				})
			: latest();
	const read = (release: string) => fetchJson<Snapshot>(origin + "/" + catalogKey(release, mode), { signal });
	const release = await resolve();
	try {
		return await read(release);
	} catch (error) {
		// R2 can omit CORS headers on a missing object, which fetch exposes as TypeError.
		const missing = error instanceof RequestError && (error.status === 404 || error.status === 410);
		if (signal?.aborted || (!missing && !(error instanceof TypeError))) throw error;
		const current = client?.getQueryData<string>(queryKey);
		const next = current && current !== release ? current : await resolve(true);
		if (next === release) throw error;
		return read(next);
	}
}
