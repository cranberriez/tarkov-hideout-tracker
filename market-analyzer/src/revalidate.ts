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
	/**
	 * Fire-and-forget revalidate call: never throws and never delays the caller. It does not warm; the mode's
	 * single warm for the cycle is requested with `warmPending` once the cycle's notifications are all sent.
	 */
	notify(mode: TarkovDataMode, domains: readonly RevalidateDomain[]): void;
	/**
	 * Fire-and-forget: asks for one warm per mode (every mode when omitted) that had a revalidate succeed since
	 * its last warm. It runs after that mode's in-flight revalidates settle, so one warm covers a whole cycle's
	 * push, catalog and analysis revalidations. Never throws.
	 */
	warmPending(mode?: TarkovDataMode): void;
	/** Stops scheduling retries; a call already on the wire still finishes (bounded by `drain`). */
	stop(): void;
	/**
	 * Resolves once every call started so far has succeeded or been abandoned, or after `timeoutMs`, when
	 * whatever is still running is aborted and logged. Never rejects.
	 */
	drain(timeoutMs?: number): Promise<void>;
}

/** Used when a 429 carries no usable `Retry-After`; the warm route's default minimum interval. */
export const DEFAULT_WARM_BRAKE_MS = 30_000;
/** Added to the advertised wait so the deferred warm lands after the brake, not on its edge. */
const BRAKE_MARGIN_MS = 1_000;

/** The wait a 429 asks for: `Retry-After` seconds, then the body's `retryAfterSeconds`, then the route default. */
async function brakeIntervalMs(response: Response): Promise<number> {
	const header = Number(response.headers.get("retry-after"));
	if (response.headers.get("retry-after")?.trim() && Number.isFinite(header) && header >= 0) return header * 1000;
	const body = (await response.json().catch(() => null)) as { retryAfterSeconds?: unknown } | null;
	const seconds = Number(body?.retryAfterSeconds);
	return typeof body?.retryAfterSeconds === "number" && Number.isFinite(seconds) && seconds >= 0
		? seconds * 1000
		: DEFAULT_WARM_BRAKE_MS;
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
		return { notify: () => undefined, warmPending: () => undefined, stop: () => undefined, drain: async () => undefined };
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
		deferral: { deferMs?: number } = {},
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
				if (name === "warm" && response.status === 429) {
					// Not an error: the site warmed this mode moments ago. The caller schedules one deferred warm.
					deferral.deferMs = (await brakeIntervalMs(response)) + BRAKE_MARGIN_MS;
					log("warm-deferred", { mode, error: failure, hint: "Warmed recently, deferred.", retryInMs: deferral.deferMs });
					return false;
				}
				if (await isPermanentFailure(response)) {
					// Logged once: retrying a rejected secret or an unconfigured site only repeats the same answer.
					log(`${name}-rejected`, {
						mode,
						...fields,
						error: failure,
						...(response.status === 401 || response.status === 400
							? { hint: "Not retried; check REVALIDATE_SECRET on both sides." }
							: { hint: "Not retried." }),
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
	/** Modes with a successful revalidate not yet followed by a warm. */
	const needsWarm = new Set<TarkovDataMode>();
	/** Revalidate calls in flight, per mode, so a warm waits for the whole burst. */
	const revalidating = new Map<TarkovDataMode, Set<Promise<void>>>();

	function queueWarm(mode: TarkovDataMode, allowDefer = true): Promise<void> {
		if (warmQueued.has(mode)) return warmChain;
		warmQueued.add(mode);
		warmChain = warmChain.then(async () => {
			warmQueued.delete(mode);
			const deferral: { deferMs?: number } = {};
			await call("warm", config!.warmUrl, WARM_TIMEOUT_MS, mode, {}, {}, deferral);
			if (deferral.deferMs !== undefined) {
				if (allowDefer) track(deferWarm(mode, deferral.deferMs));
				else log("warm-deferred-gave-up", { mode, hint: "The deferred warm was also refused; a visitor will refill." });
			}
		});
		return warmChain;
	}

	/** Exactly one deferred warm after the brake interval; it is not deferred again. */
	async function deferWarm(mode: TarkovDataMode, ms: number): Promise<void> {
		const waited = await Promise.race([sleep(ms).then(() => "slept" as const), stopRequested, aborted]);
		if (waited !== "slept") {
			log("warm-failed", { mode, error: "deferred warm cancelled", stopping: true });
			return;
		}
		await queueWarm(mode, false);
	}

	function track(job: Promise<void>): void {
		const tracked: Promise<void> = job
			.catch((error) => log("site-notify-failed", { error: String(error) }))
			.finally(() => pending.delete(tracked));
		pending.add(tracked);
	}

	async function post(mode: TarkovDataMode, domains: readonly RevalidateDomain[]): Promise<void> {
		// Warming before the entries are marked stale would refill nothing, so it only follows a success.
		if (await call("revalidate", config!.url, REQUEST_TIMEOUT_MS, mode, { domains }, { domains })) needsWarm.add(mode);
	}

	async function warmWhenSettled(mode: TarkovDataMode): Promise<void> {
		await Promise.allSettled([...(revalidating.get(mode) ?? [])]);
		if (needsWarm.delete(mode)) await queueWarm(mode);
	}

	return {
		notify(mode, domains) {
			const jobs = revalidating.get(mode) ?? new Set<Promise<void>>();
			revalidating.set(mode, jobs);
			const job = post(mode, domains)
				.catch((error) => log("revalidate-failed", { mode, domains, error: String(error) }))
				.finally(() => {
					pending.delete(job);
					jobs.delete(job);
				});
			pending.add(job);
			jobs.add(job);
		},
		warmPending(mode) {
			for (const target of mode ? [mode] : [...new Set([...revalidating.keys(), ...needsWarm])])
				track(warmWhenSettled(target));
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
			// A deferred warm is added while the drain waits, so wait until nothing is left.
			const settled = (async () => {
				while (pending.size) await Promise.allSettled([...pending]);
			})();
			const outcome = await Promise.race([settled, timeout]);
			clearTimeout(timer);
			if (outcome === "timeout") {
				log("site-notify-abandoned", { inFlight: pending.size, afterMs: timeoutMs });
				abort.abort();
				while (pending.size) await Promise.allSettled([...pending]);
			}
		},
	};
}
