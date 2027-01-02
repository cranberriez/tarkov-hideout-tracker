# Local catalog experiment

Run from the repository root with the site's dependencies installed and Node 22.13+.

```sh
pnpm --dir catalog-generator run once
pnpm --dir catalog-generator run verify
pnpm --dir catalog-generator test
pnpm --dir catalog-generator run typecheck
```

`once` uses the existing `DATABASE_URL` (environment first, then root `.env.local`, then `.env`). It can wake the configured database. [The reader](src/generate.ts) takes one repeatable-read, read-only snapshot across the modes in [GAME_MODE_CONFIG](../src/lib/game-mode.ts). Passing that connection to the site's readers bypasses Next caches. The CLI makes no provider requests, database writes, uploads or cache invalidations.

Each finished run gets its own ignored `output/<UTC timestamp>/` directory. Only consume timestamped directories. Incomplete writes stay under `.staging-*`. The [retention job](src/releases.ts) keeps two full marked releases per output root. Older unmarked directories and directories containing other files are left untouched. Each changes.json lists added, removed and updated catalog IDs against the previous release and flags market changes. `verify` loads the latest completed files offline, checks references and reconstructs the compact search index. It prints fresh measurements without changing the files.

## Snapshot

[The adapter](src/source.ts) reads the catalog and the market worker's last persisted data separately. [Assembly](src/model.ts) joins them in one JSON file per mode. The [worker](../market-analyzer/README.md#worker-commands) can run this job after updates. It reads committed data from PostgreSQL and leaves web delivery unchanged. The standalone command remains available for local tests.

- Item summaries, types and preset parts appear once in the item list. Station requirements, quest objectives, crafts and barters preserve stable IDs. The client can index by ID and derive relations, usage and acquisition paths. No expanded per-item trees are included.
- Market data includes current price records, trader offers and bulk analysis with sparklines where applicable. A price record can have no usable flea quote. Trader-only seasons exclude stale flea analysis. Market data can change without a catalog version bump, so the version alone is unsafe as a file cache key.
- Quest-only craft inputs outside the ordinary item dictionary remain explicit in `missing.questOnlyInputs`. Never substitute a regular item or assume a satisfied requirement. Missing ordinary item references fail generation.
- Quest records precede client-side preparation. Search uses the existing preparation and filtering rules. No player state, images, full price history or external account data is bundled.

[The report](src/report.ts) writes measurements to `report.json` and `summary.md`. Only uncompressed JSON catalogs are written. Compression sizes are measured in memory. Section sizes are independent and will not sum exactly to the combined size. Node parse times exclude decompression, indexing and rendering. This is a local candidate format, with no publication or freshness guarantees.

## Possible next steps

1. Expand the [local preview](../src/lib/catalog/local.ts) beyond item views after comparing results, browser memory and startup.
2. Compare combined files with independently refreshed market data. Test worker handoff and rollback locally.
3. Inventory remaining server dependencies and try a static build before choosing hosting or storage.
