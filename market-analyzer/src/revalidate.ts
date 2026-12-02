import type { TarkovDataMode } from "../../src/types/common";
import { log } from "./log";

export type RevalidateDomain = "prices" | "offers" | "catalog" | "analytics";

export interface RevalidateConfig {
	url: string;
	secret: string;
}

/** Waits before retries 1, 2 and 3; the call is abandoned after the last failure. */
export const RETRY_DELAYS_MS: readonly number[] = [1_000, 5_000, 20_000];
const REQUEST_TIMEOUT_MS = 10_000;

export function loadRevalidateConfig(env: NodeJS.ProcessEnv = process.env): RevalidateConfig | null {
	const url = env.SITE_REVALIDATE_URL?.trim();
	const secret = env.REVALIDATE_SECRET?.trim();
	return url && secret ? { url, secret } : null;
}

export interface NotifierDependencies {
	fetch?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	retryDelaysMs?: readonly number[];
}

export interface SiteNotifier {
	/** Fire-and-forget: never throws and never delays the caller. */
	notify(mode: TarkovDataMode, domains: readonly RevalidateDomain[]): void;
	/** Resolves once every call started so far has succeeded or been abandoned. */
	drain(): Promise<void>;
}

/**
 * Tells the website which per-mode caches just changed so it refills them while PostgreSQL is awake.
 * The data is already committed, so a failure here only costs freshness (the site's 24 h safety net
 * bounds it) and is logged, never raised. Disabled with one log line when the URL or secret is unset.
 */
export function createSiteNotifier(
	config: RevalidateConfig | null,
	dependencies: NotifierDependencies = {},
): SiteNotifier {
	const pending = new Set<Promise<void>>();
	if (!config) {
		log("revalidate-disabled", {
			hint: "Set SITE_REVALIDATE_URL and REVALIDATE_SECRET to refresh site caches after pushes.",
		});
		return { notify: () => undefined, drain: async () => undefined };
	}
	const send = dependencies.fetch ?? fetch;
	const sleep = dependencies.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
	const delays = dependencies.retryDelaysMs ?? RETRY_DELAYS_MS;

	async function post(mode: TarkovDataMode, domains: readonly RevalidateDomain[]): Promise<void> {
		for (let attempt = 0; ; attempt++) {
			let failure: string;
			try {
				const response = await send(config!.url, {
					method: "POST",
					headers: { "content-type": "application/json", "x-revalidate-secret": config!.secret },
					body: JSON.stringify({ mode, domains }),
					signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
				});
				if (response.ok) {
					log("revalidate-ok", { mode, domains, attempts: attempt + 1 });
					return;
				}
				failure = `HTTP ${response.status}`;
			} catch (error) {
				failure = error instanceof Error ? error.message : String(error);
			}
			if (attempt >= delays.length) {
				log("revalidate-failed", { mode, domains, attempts: attempt + 1, error: failure });
				return;
			}
			log("revalidate-retry", { mode, domains, attempt: attempt + 1, error: failure, retryInMs: delays[attempt] });
			await sleep(delays[attempt]);
		}
	}

	return {
		notify(mode, domains) {
			const call = post(mode, domains)
				.catch((error) => log("revalidate-failed", { mode, domains, error: String(error) }))
				.finally(() => pending.delete(call));
			pending.add(call);
		},
		async drain() {
			await Promise.allSettled([...pending]);
		},
	};
}
