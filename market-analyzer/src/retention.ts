import { log } from "./log";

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

/**
 * Unset (or blank) means the purge is disabled: it deletes rows, so it only runs where someone chose a value
 * for that environment. A lower or invalid value is raised to the minimum rather than trusted.
 */
export function resolveRetentionDays(raw: string | undefined): Retention | null {
	const text = raw?.trim();
	if (!text) return null;
	const value = Number(text);
	if (!Number.isFinite(value) || value < MIN_RETENTION_DAYS) return { days: MIN_RETENTION_DAYS, clamped: true };
	return { days: value, clamped: false };
}

/** The configured retention, or null (with one info line) when the purge is not opted in. */
export function loadRetention(env: NodeJS.ProcessEnv = process.env): Retention | null {
	const retention = resolveRetentionDays(env.MARKET_OBSERVATION_RETENTION_DAYS);
	if (!retention) {
		log("observations-purge-disabled", {
			hint: `Set MARKET_OBSERVATION_RETENTION_DAYS (at least ${MIN_RETENTION_DAYS}; 30 recommended) to purge superseded market observations.`,
		});
		return null;
	}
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
