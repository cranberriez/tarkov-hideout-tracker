import { log } from "./log";

export const DEFAULT_RETENTION_DAYS = 30;
/** Nothing newer than this is ever deleted, whatever the environment says. */
export const MIN_RETENTION_DAYS = 14;
/** Rows per DELETE statement, so one statement never holds its row locks for long. */
export const PURGE_BATCH_SIZE = 5_000;
/** Per DELETE statement; the batch rescans the retained window, so allow more than the pool's 30 s default. */
export const PURGE_STATEMENT_TIMEOUT_MS = 120_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Retention {
	days: number;
	/** True when the configured value was invalid or too low and the minimum was used instead. */
	clamped: boolean;
}

/** Unset means the default; a lower or invalid value is raised to the minimum rather than trusted. */
export function resolveRetentionDays(raw: string | undefined): Retention {
	const text = raw?.trim();
	if (!text) return { days: DEFAULT_RETENTION_DAYS, clamped: false };
	const value = Number(text);
	if (!Number.isFinite(value) || value < MIN_RETENTION_DAYS) return { days: MIN_RETENTION_DAYS, clamped: true };
	return { days: value, clamped: false };
}

export function loadRetention(env: NodeJS.ProcessEnv = process.env): Retention {
	const retention = resolveRetentionDays(env.MARKET_OBSERVATION_RETENTION_DAYS);
	if (retention.clamped)
		log("retention-clamped", {
			configured: env.MARKET_OBSERVATION_RETENTION_DAYS,
			usingDays: retention.days,
			hint: `MARKET_OBSERVATION_RETENTION_DAYS must be a number of at least ${MIN_RETENTION_DAYS}.`,
		});
	return retention;
}

export function retentionCutoff(now: number, days: number): number {
	return now - days * DAY_MS;
}
