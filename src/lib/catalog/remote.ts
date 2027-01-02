import type { QueryClient } from "@tanstack/react-query";
import type { Snapshot } from "../../../catalog-generator/src/model";
import type { TarkovJsonGameMode } from "../game-mode";
import { fetchJson, RequestError } from "../query/request";
import { catalogKey, CATALOG_POINTER, RELEASE_NAME } from "./release";

const primary = "https://data.tarkovhideout.com";
const fallback = "https://tarkovhideout-data.pages.dev";

// Both origins read the same bucket. Keep the exact object key on failover.
async function fetchCatalog<T>(origin: string, key: string, init: RequestInit): Promise<T> {
	const url = origin + "/" + key;
	if (origin !== primary) return fetchJson<T>(url, init);
	const timeout = AbortSignal.timeout(key === CATALOG_POINTER ? 8000 : 30000);
	const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
	try {
		return await fetchJson<T>(url, { ...init, signal });
	} catch (error) {
		const unavailable =
			error instanceof TypeError || timeout.aborted || (error instanceof RequestError && error.status >= 500);
		if (init.signal?.aborted || !unavailable) throw error;
		return fetchJson<T>(fallback + "/" + key, init);
	}
}

export async function readRemote(origin: string, mode: TarkovJsonGameMode, signal?: AbortSignal, client?: QueryClient) {
	const latest = async () => {
		const pointer = await fetchCatalog<{ format: number; release: string }>(origin, CATALOG_POINTER, {
			cache: "no-store",
			signal: client ? undefined : signal,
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
	const read = (release: string) => fetchCatalog<Snapshot>(origin, catalogKey(release, mode), { signal });
	const release = await resolve();
	signal?.throwIfAborted();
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
