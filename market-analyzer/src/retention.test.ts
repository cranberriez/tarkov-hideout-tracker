import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { PostgresAnalyticsStore } from "./analytics-store";
import { MIN_RETENTION_DAYS, loadRetention, resolveRetentionDays, retentionCutoff } from "./retention";

const require = createRequire(import.meta.url);
const { postgresFixture } = require("../../db-scripts/lib/test-postgres.mjs") as {
	postgresFixture: () => Promise<{ pool: import("pg").Pool; close: () => Promise<void> }>;
};

const DAY = 24 * 60 * 60 * 1000;

test("the purge is opt-in: unset or blank retention disables it", () => {
	assert.equal(resolveRetentionDays(undefined), null);
	assert.equal(resolveRetentionDays("  "), null);
	assert.equal(loadRetention({}), null);
	assert.deepEqual(loadRetention({ MARKET_OBSERVATION_RETENTION_DAYS: "30" }), { days: 30, clamped: false });
});

test("retention never goes below 14, whatever the environment says", () => {
	assert.deepEqual(resolveRetentionDays("45"), { days: 45, clamped: false });
	assert.deepEqual(resolveRetentionDays(String(MIN_RETENTION_DAYS)), { days: MIN_RETENTION_DAYS, clamped: false });
	for (const bad of ["13", "0", "-5", "abc", "NaN", "Infinity"])
		assert.deepEqual(resolveRetentionDays(bad), { days: MIN_RETENTION_DAYS, clamped: true }, bad);
	assert.equal(retentionCutoff(100 * DAY, 30), 70 * DAY);
});

test(
	"purge deletes only superseded rows past the cutoff, keeps each item's newest, and spares referenced runs",
	{ skip: !process.env.TEST_DATABASE_URL },
	async () => {
		const fixture = await postgresFixture();
		try {
			const now = 1_000 * DAY;
			const cutoff = retentionCutoff(now, 30);
			for (const [runId, mode, at] of [
				["old-1", "pve", now - 60 * DAY],
				["old-2", "pve", now - 45 * DAY],
				["old-empty", "pve", now - 50 * DAY],
				["recent", "pve", now - 1 * DAY],
				["other-mode", "regular", now - 90 * DAY],
			] as const)
				await fixture.pool.query(
					`INSERT INTO market_analysis_runs (run_id, mode, started_at, completed_at, status, analyzed_count, unchanged_count, missing_count)
					VALUES ($1, $2, $3, $3, 'succeeded', 0, 0, 0)`,
					[runId, mode, at],
				);
			const insert = (mode: string, itemId: string, runId: string, at: number) =>
				fixture.pool.query(
					`INSERT INTO item_market_observations (mode, item_id, calculated_at, run_id, source_updated_at, stability, trend,
						confidence, confidence_reasons, stability_reasons, coverage_24h, coverage_7d, coverage_30d, regime_points)
					VALUES ($1, $2, $3, $4, $3, 'stable', 'stable', 'high', '{}', '{}', 1, 1, 1, 1)`,
					[mode, itemId, at, runId],
				);
			await insert("pve", "a", "old-1", now - 60 * DAY); // superseded and old: deleted
			await insert("pve", "a", "old-2", now - 45 * DAY); // superseded and old: deleted
			await insert("pve", "a", "recent", now - 1 * DAY); // newest: kept
			await insert("pve", "b", "old-2", now - 45 * DAY); // only row, old: kept (latest reads have no age limit)
			await insert("pve", "c", "recent", now - 10 * DAY); // superseded but inside retention: kept
			await insert("pve", "c", "recent", now - 2 * DAY);
			await insert("regular", "a", "other-mode", now - 90 * DAY); // another mode: untouched

			// A batch size of 1 forces several loop iterations.
			const store = new PostgresAnalyticsStore(fixture.pool);
			assert.deepEqual(await store.purgeBefore("pve", cutoff, 1), { observations: 2, runs: 2 });

			const remaining = await fixture.pool.query<{ mode: string; item_id: string; age: string }>(
				"SELECT mode, item_id, ($1::bigint - calculated_at) / $2 AS age FROM item_market_observations ORDER BY mode, item_id, calculated_at",
				[now, DAY],
			);
			assert.deepEqual(
				remaining.rows.map((row) => `${row.mode}:${row.item_id}:${row.age}`),
				["pve:a:1", "pve:b:45", "pve:c:10", "pve:c:2", "regular:a:90"],
			);
			// old-1 lost its last observation and is old: gone. old-empty never had any: gone. old-2 still owns item b.
			const runs = await fixture.pool.query<{ run_id: string }>("SELECT run_id FROM market_analysis_runs ORDER BY run_id");
			assert.deepEqual(
				runs.rows.map((row) => row.run_id),
				["old-2", "other-mode", "recent"],
			);
			assert.deepEqual(await store.purgeBefore("pve", cutoff), { observations: 0, runs: 0 });
		} finally {
			await fixture.close();
		}
	},
);
