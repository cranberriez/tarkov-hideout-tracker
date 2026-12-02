import type { TarkovDataMode } from "../../src/types/common";
import { log } from "./log";

export type RevalidateDomain = "prices" | "offers" | "catalog" | "analytics" | "status";

/**
 * Domains to send for one mode after a catalog pass. `catalog` only when that mode's content actually
 * changed: it hard-expires the version identity, and every pass touches `checked_at` and source freshness
 * (shown in status) whether or not content changed. `changedModes` absent means unknown, so assume changed.
 */
export function catalogPassDomains(
	mode: TarkovDataMode,
	changedModes: readonly string[] | undefined,
): RevalidateDomain[] {
	const changed = !changedModes || changedModes.includes(mode);
	return changed ? ["catalog", "prices", "offers", "status"] : ["prices", "offers", "status"];
}

export interface RevalidateConfig {
	url: string;
	secret: string;
	/** The warm-up route that sits next to the revalidate route; derived from the same URL. */
	warmUrl: string;
}

/** Waits before retries 1, 2 and 3; the call is abandoned after the last failure. */
export const RETRY_DELAYS_MS: readonly number[] = [1_000, 5_000, 20_000];
const REQUEST_TIMEOUT_MS = 10_000;
/** A warm call waits for the site to refill a mode's entries (its route allows 60 s). */
const WARM_TIMEOUT_MS = 65_000;

/**
 * Logs what a warm call did. A warm that follows a revalidate should have refilled something: zero refills
 * means the revalidate landed on an instance this call did not see (or the stale entries were already
 * refilled by a visitor), so the next visitor may pay for the refill.
 */
function reportWarm(mode: TarkovDataMode, body: unknown): void {
	if (typeof body !== "object" || body === null) return;
	const { refills, failed, timedOut, oversized, nearLimit } = body as Record<string, unknown>;
	log("warm-result", { mode, refills, failed, timedOut });
	if (refills === 0)
		log("warm-no-refills", { mode, hint: "No stale entries were refilled after the revalidate call." });
	if (Array.isArray(oversized) && oversized.length) log("warm-oversized", { mode, entries: oversized });
	if (Array.isArray(nearLimit) && nearLimit.length) log("warm-near-limit", { mode, entries: nearLimit });
}

/** `.../api/internal/revalidate` -> `.../api/internal/warm`. */
export function warmUrlFor(revalidateUrl: string): string {
	const suffix = /\/revalidate\/?$/;
	return suffix.test(revalidateUrl)
		? revalidateUrl.replace(suffix, "/warm")
		: new URL("warm", revalidateUrl).toString();
}

export function loadRevalidateConfig(env: NodeJS.ProcessEnv = process.env): RevalidateConfig | null {
	const url = env.SITE_REVALIDATE_URL?.trim();
	const secret = env.REVALIDATE_SECRET?.trim();
	return url && secret ? { url, secret, warmUrl: warmUrlFor(url) } : null;
}

export interface NotifierDependencies {
	fetch?: typeof fetch;
	sleep?: (ms: number) => Promise<void>;
	retryDelaysMs?: readonly number[];
}

/** How long a shutdown waits for in-flight site calls before abandoning them (Docker allows 60 s in total). */
export const DRAIN_TIMEOUT_MS = 15_000;

export interface SiteNotifier {
	/** Fire-and-forget: never throws and never delays the caller. */
	notify(mode: TarkovDataMode, domains: readonly RevalidateDomain[]): void;
	/** Stops scheduling retries; a call already on the wire still finishes (bounded by `drain`). */
	stop(): void;
	/**
	 * Resolves once every call started so far has succeeded or been abandoned, or after `timeoutMs`, when
	 * whatever is still running is aborted and logged. Never rejects.
	 */
	drain(timeoutMs?: number): Promise<void>;
}

/** 4xx never succeeds on retry (bad secret, bad body, rate limit); 503 `unavailable` is the site's secret unset. */
async function isPermanentFailure(response: Response): Promise<boolean> {
	if (response.status >= 400 && response.status < 500) return true;
	if (response.status !== 503) return false;
	const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
	return body?.error === "unavailable";
}

/**
 * Tells the website which per-mode caches just changed, then asks it to refill them while PostgreSQL is
 * still awake (the revalidate call only marks entries stale; the next read does the refill).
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
		return { notify: () => undefined, stop: () => undefined, drain: async () => undefined };
	}
	const send = dependencies.fetch ?? fetch;
	const sleep = dependencies.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
	const delays = dependencies.retryDelaysMs ?? RETRY_DELAYS_MS;
	// Aborted by `drain` after its bound; `stopped` only ends the retry loop.
	const abort = new AbortController();
	let stopped = false;
	const aborted = new Promise<"aborted">((resolve) => abort.signal.addEventListener("abort", () => resolve("aborted")));
	let stopNow: () => void = () => undefined;
	const stopRequested = new Promise<"stopped">((resolve) => (stopNow = () => resolve("stopped")));

	/** One site call with the shared retry schedule; true once it succeeded, false once abandoned. */
	async function call(
		name: "revalidate" | "warm",
		url: string,
		timeoutMs: number,
		mode: TarkovDataMode,
		payload: Record<string, unknown>,
		fields: Record<string, unknown>,
	): Promise<boolean> {
		for (let attempt = 0; ; attempt++) {
			let failure: string;
			try {
				const response = await send(url, {
					method: "POST",
					headers: { "content-type": "application/json", "x-revalidate-secret": config!.secret },
					body: JSON.stringify({ mode, ...payload }),
					signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), abort.signal]),
				});
				if (response.ok) {
					log(`${name}-ok`, { mode, ...fields, attempts: attempt + 1 });
					if (name === "warm") reportWarm(mode, await response.json().catch(() => null));
					return true;
				}
				failure = `HTTP ${response.status}`;
				if (await isPermanentFailure(response)) {
					// Logged once: retrying a rejected secret or an unconfigured site only repeats the same answer.
					log(`${name}-rejected`, {
						mode,
						...fields,
						error: failure,
						hint: "Not retried; check REVALIDATE_SECRET on both sides.",
					});
					return false;
				}
			} catch (error) {
				failure = error instanceof Error ? error.message : String(error);
			}
			if (stopped || abort.signal.aborted || attempt >= delays.length) {
				log(`${name}-failed`, {
					mode,
					...fields,
					attempts: attempt + 1,
					error: failure,
					...(stopped ? { stopping: true } : {}),
				});
				return false;
			}
			log(`${name}-retry`, { mode, ...fields, attempt: attempt + 1, error: failure, retryInMs: delays[attempt] });
			// A stop cuts the wait short, then the loop ends at the check above on the next pass.
			const outcome = await Promise.race([sleep(delays[attempt]).then(() => "slept" as const), stopRequested, aborted]);
			if (outcome !== "slept") {
				log(`${name}-failed`, { mode, ...fields, attempts: attempt + 1, error: failure, stopping: true });
				return false;
			}
		}
	}

	/** Warm calls run one at a time (a catalog pass notifies all three modes) and one per mode at a time. */
	let warmChain: Promise<void> = Promise.resolve();
	const warmQueued = new Set<TarkovDataMode>();
	function queueWarm(mode: TarkovDataMode): Promise<void> {
		if (warmQueued.has(mode)) return warmChain;
		warmQueued.add(mode);
		warmChain = warmChain.then(async () => {
			warmQueued.delete(mode);
			await call("warm", config!.warmUrl, WARM_TIMEOUT_MS, mode, {}, {});
		});
		return warmChain;
	}

	async function post(mode: TarkovDataMode, domains: readonly RevalidateDomain[]): Promise<void> {
		// Warming before the entries are marked stale would refill nothing, so it only follows a success.
		if (await call("revalidate", config!.url, REQUEST_TIMEOUT_MS, mode, { domains }, { domains }))
			await queueWarm(mode);
	}

	return {
		notify(mode, domains) {
			const job = post(mode, domains)
				.catch((error) => log("revalidate-failed", { mode, domains, error: String(error) }))
				.finally(() => pending.delete(job));
			pending.add(job);
		},
		stop() {
			stopped = true;
			stopNow();
		},
		async drain(timeoutMs = DRAIN_TIMEOUT_MS) {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const timeout = new Promise<"timeout">((resolve) => {
				timer = setTimeout(() => resolve("timeout"), timeoutMs);
			});
			const settled = Promise.allSettled([...pending]);
			const outcome = await Promise.race([settled, timeout]);
			clearTimeout(timer);
			if (outcome === "timeout") {
				log("site-notify-abandoned", { inFlight: pending.size, afterMs: timeoutMs });
				abort.abort();
				await Promise.allSettled([...pending]);
			}
		},
	};
}
