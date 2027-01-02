# Operations

## Local setup

Install dependencies with `pnpm install`. Copy [.sample.env](../.sample.env) only when no
local environment file already exists. Development defaults to [local catalog
snapshots](data-layer.md#local-catalog-preview) for supported pages. Production,
generation and remaining database-backed features require PostgreSQL.

| Variable                       | Purpose                                                 |
| ------------------------------ | ------------------------------------------------------- |
| DATABASE_URL                   | Runtime, catalog and price PostgreSQL connection        |
| NEXT_PUBLIC_CATALOG_SOURCE     | Set to `api` and restart Next to test production reads in development |
| DATABASE_MIGRATION_URL         | Optional direct migration connection for pooled hosting |
| PG_POOL_MAX                    | Connection pool limit (default 10)                      |
| PG_STATEMENT_TIMEOUT_MS        | Statement timeout (default 30000 ms)                    |
| PG_QUERY_LOG                   | Opt-in SQL logging: 1 for summaries, verbose for SQL (default off) |
| TEST_DATABASE_URL              | Separate disposable PostgreSQL test database            |
| syncEnabled                    | Companion sync tooling outside development: only `true` enables it; unset defaults to false |
| APINATOR_KEY, APINATOR_SECRET, APINATOR_CLUSTER | Apinator app that signs Mappinator group channels (`/api/group/auth`); unset returns 503 |
| APINATOR_GROUP_ACCESS_KEY      | Optional shared key the desktop app sends (`X-Group-Key`); empty leaves group auth open |
| REVALIDATE_SECRET              | Shared secret for `/api/internal/revalidate` and `/api/internal/warm` (site and worker); unset: the route returns 503, the worker skips the call, and the site keeps the old short cache lifetimes (300 s prices and offers, 2 h catalog version) instead of 24 h |
| SITE_REVALIDATE_URL            | Full URL of the site's revalidate route (`https://<site>/api/internal/revalidate`); the warm route is derived from it (`.../revalidate` becomes `.../warm`). Read by the worker and by `db:update`, `db:prices:refresh` and `db:discovery:import` when set in their environment. Not set on the deployed site; the local dev server also reads it to notify production after a season news status change |
| WARM_MIN_INTERVAL_MS           | Optional: minimum milliseconds between warm calls for one mode on one instance (default 30000; 0 disables the brake) |
| MARKET_OBSERVATION_RETENTION_DAYS | Worker only, opt-in: days of superseded market observations to keep (30 recommended, minimum 14). Unset: the purge is disabled (`observations-purge-disabled` at start-up). Set it only in an environment whose database you mean to purge; each purge logs `observations-purge target=<host> retentionDays=N` first |
| TARKOV_JSON_REQUEST_TIMEOUT_MS | Existing provider per-attempt timeout override          |
| NEWS_AGENT_TOKEN, NEWS_ADMIN_TOKEN | Bearer tokens for the local-only season news API (agent: draft/preview entries; admin: publish/hide). Unset or equal: the routes return 503. Every news route returns 404 on a deployed site |
| NEWS_EXTRA_REVALIDATE_URLS     | Optional comma-separated list of additional full `/api/internal/revalidate` URLs for news authoring and `news:publish` only. Use trusted deployments that share `REVALIDATE_SECRET`. |
| NEWS_DATABASE_URL              | Optional: database the news routes, pages and `news:publish` use instead of `DATABASE_URL`. Set to production only while working on news; leave unset otherwise |
| SEASON_PREVIEWS_DISABLED       | Only `true` turns off season link-preview images and build embeds; needs a redeploy |

Companion sync is always available under `pnpm run dev`. In production, set
`syncEnabled=true` to enable `/sync`, its navigation/status indicator, background
companion polling and queued updates, and `/api/group/auth`. Otherwise the page
and group auth endpoint return 404 and the controller stays unmounted. Disabling
the feature preserves saved pairing and sync history.

Only the optional one-time Turso discovery export uses `TURSO_DATABASE_URL` and
`TURSO_AUTH_TOKEN`; see the [CLI guide](../db-scripts/README.md).

The [environment loader](../db-scripts/lib/config.mjs) preserves process values,
then reads .env.local before .env. Never commit credentials. Use your provider's
verified TLS configuration; migration/build operations do not disable certificate
validation. Apply schema explicitly with pnpm run db:migrate before deploying code
that needs it. Runtime and builds never run migrations.

Run `pnpm run db:update` to bootstrap the catalog and discovery directly in PostgreSQL,
then `pnpm run db:prices:refresh`. No SQLite backup or discovery import is required.
If a verified `discovery.json` exists in the project root, the update imports it
atomically with catalog changes; `--discovery path.json` selects a different file.
Without a file, the first update records current items with unknown first-seen dates;
later updates timestamp genuinely new items. See the [CLI guide](../db-scripts/README.md).
For local catalog reads, use an existing worker export or run
`pnpm --dir catalog-generator run once` against a populated database with current
prices, trader offers and flea analysis. The [development reader](../catalog-generator/src/read-preview.ts)
selects the latest completed export across `catalog-generator/output/` and
`market-analyzer/data/catalogs/`. Reload after generation. A missing export returns
503 without switching to database reads.

Run `pnpm run dev` and open [localhost:3000](http://localhost:3000). A production
build uses pnpm run build followed by pnpm start. Database routes require initialized
catalog data and bootstrapped offers/prices for every served mode.

## Catalog delivery

On Vercel, scope `NEXT_PUBLIC_CATALOG_SOURCE=r2` and
`NEXT_PUBLIC_CATALOG_ORIGIN=https://data.tarkovhideout.com` to the dedicated
`tht-development` project's Production environment for `dev.tarkovhideout.com`.
Leave the main site's Production settings alone. [Next config](../next.config.ts)
requires the `development` branch and either a Preview deployment or the dedicated
development project for Production builds. Keep Vercel system variables
enabled and allow `https://dev.tarkovhideout.com` in R2 GET/HEAD CORS. Rebuild with
source `api` to roll back. Keep database settings for the remaining API routes.

[Worker uploads](../market-analyzer/README.md#r2-publication) go to
`tarkovhideout-catalog`. Its R2 custom domain `data.tarkovhideout.com` publicly
serves every object by key. Only upload public mode snapshots and `latest.json`.
Cloudflare manages the `data` DNS record through R2. Keep the Vercel records
DNS-only and the development `r2.dev` endpoint disabled.

Verify `/latest.json` and all three [release files](../src/lib/catalog/release.ts)
over HTTPS. Scope cache rules to the data hostname, bypass the pointer and cache
versioned JSON. The [Pages Function](../catalog-pages/_worker.js) remains available
at `tarkovhideout-data.pages.dev`. The [reader](../src/lib/catalog/remote.ts)
retries the same key there on network failures, timeouts and 5xx responses
from the custom domain. Keep browser origins allowed on both endpoints.

## Measuring database activity locally

Start a fresh server from PowerShell with logging enabled:

```powershell
$env:PG_QUERY_LOG = '1'
pnpm run dev
```

Browse normally and watch `[postgres]` lines next to Next.js request logs. Each
completed driver query reports its start timestamp, process ID, cumulative count,
query fingerprint, operation, table names, duration, status, and `quietMs` since
the latest observed query completion (null for the first query). Concurrent work
can produce out-of-order start timestamps; overlapping queries report zero quiet
time. Counts and gaps are per server process/pool and reset on restart. Timings
include driver execution/transport, but exclude pool acquisition and connection
setup. Table extraction is a best-effort SQL summary, not a full SQL parser.

Repeat the same navigation after warming caches, then leave the app untouched
for more than five minutes. Repeated fingerprints identify recurring SQL;
requests without SQL lines indicate no observed queries through this app's pool.
These are query logs, not exact cache-hit metrics or Neon billing measurements:
other clients, connection activity, background jobs, and separate CLI pools are
not captured. Standard pool and transaction queries are covered; streaming
Submittable queries are passed through without logging. The logger issues no SQL.

For caching closer to deployment, stop the dev server and run `pnpm run build`,
then `pnpm start` with the same environment variable. Treat build-time activity
separately. Development reloads and caching behavior can distort comparisons.
Keep the same game mode for repeated visits, then test mode switches separately.

Use `PG_QUERY_LOG=verbose` to include SQL text. Bound parameter values, result
rows, connection strings, and error messages are never printed by this logger;
verbose SQL can still contain literals embedded directly in a statement. Logs
stay in the server terminal unless you redirect them. To save a local session,
use `pnpm run dev 2>&1 | Tee-Object -FilePath "$env:TEMP\tarkov-postgres.log"`.
Set the variable to `0` or remove it, then restart the server to disable logging.

## Validation

### Local artwork generation

`pnpm run dev` and `pnpm run build` run `pnpm run artwork:generate` and
[prepare-pass-solver](../scripts/prepare-pass-solver.mjs) (copies the `highs` solver
wasm into `public/battle-pass/highs` for the Battle Pass optimizer) first. The
[generator](../scripts/generate-artwork.mjs) reads checked-in local artwork and
creates WebP story hover previews and battle-pass variants under
`public/images/generated-artwork/` (ignored by Git). No external storage or image
downloads are needed. Run the generator after changing source artwork and include
its updated feature manifests in the same commit. Warm runs reuse existing files.

Generated URLs hash the encoded bytes and use a one-year immutable cache header.
Story thumbnails and full-size dialogs retain their existing paths; provider-hosted
item and map imagery is unchanged. Deploy with `pnpm run build` so every referenced
variant exists. Invoking `next build` directly skips the generation lifecycle.

### Checks

Run from the repository root:

```bash
pnpm run docs:check
pnpm run test:architecture
pnpm run test:theme
pnpm run test:contracts
pnpm run test:query
pnpm run test:search
pnpm run test:page-data
pnpm run test:reusable-reads
pnpm run test:recipe-reads
pnpm run test:sync
pnpm run test:group-auth
pnpm run test:revalidate
pnpm run test:season-news
pnpm run test:postgres
pnpm run lint
pnpm run build
node --test --import jiti/register src/lib/quests/quest-availability.test.ts
```

PostgreSQL tests require TEST_DATABASE_URL and use isolated disposable schemas.
Pure contract/model tests require no database. The local link check validates
repository links, not remote service availability. Use adjacent pricing, discovery,
ingestion and adapter tests when changing those owners. Validate affected routes,
loading/error states, item details/search/profits and all three mode switches in
the development UI. Preserve browser player storage. Report environmental blockers
instead of resetting data or hiding unrelated failures.

For a change that touches saved player data, the automated
[storage regression tests](../src/lib/stores/user-state-storage.test.ts) cover old
versions, profile relocation, conversion, resets and write failures. A manual
old-to-new test must use a disposable browser profile on the same scheme, host and
port as the old build (storage is localStorage); never clear real player storage.

## Catalog updates

```bash
pnpm run db:update --dry-run
pnpm run db:update
pnpm run db:status
pnpm run db:status --storage
```

Catalog ingestion fetches/normalizes all three modes, validates complete input,
composes current item details and atomically applies changed domain rows. All-mode
updates reconcile shared presentation and variant overrides. Partial-mode catalog
writes are rejected. New discoveries record their observation timestamp without stamping a patch.
Dry runs validate and report without writing. They do not consume discoveries.

The catalog advisory lock and content-version check reject competing stale writers.
Catalog writes preserve prices and existing discovery, and malformed/empty inputs
cannot publish readiness. A no-op may advance source/check freshness in the small
status row without changing content_version. There is no release directory,
activation, snapshot hash registry, manual pin or historical catalog rollback.

Optional discovery input is checksummed and conflict-checked. A present but invalid
file stops the update; it is never silently ignored. Dry runs preview discovery
without importing or initializing it. Standalone `db:discovery:import` writes only
discovery metadata; it does not require a catalog update. Later imports can enrich
wholly unknown bootstrap records, but cannot overwrite established observations or
known historical baselines. Unknown imported records cannot erase known facts.
Conflicts are checked before expensive catalog preparation and again under the
transaction lock. Console output shows counts and at most five examples; the full
prior/incoming records are written to `db-scripts/.generated/diagnostics/`.
Capture complete command output when diagnosing a run, for example in PowerShell:
`pnpm run db:update *> db-scripts/.generated/catalog-update.log` (create the output
directory first). Keep logs and reports local; never include environment values.

## Release timeline

Edit [game-releases.json](../src/lib/data/game-releases.json) to associate first-seen
observations with game releases. The configured dates were supplied by the project
owner: 1.0 on November 15, 2025; Seasons on August 3, 2026; Lighthouse/Lightkeeper
on September 8, 2026; and League System on September 15, 2026. November 15 is
interpreted as the 1.0/beta boundary. Times were not supplied, so these boundaries
use midnight UTC and can be refined later.

Numeric patches accept four components plus an optional fifth build number.
Keep the build numbers to distinguish the two 1.1.5 updates. Optional `name` fields
explain each entry in the config. A `"patch": "beta", "releasedAt": null` entry
covers dated observations before 1.0 without inventing a beta start date. It does
not assign a release to observations whose timestamp is unknown.

```json
{
  "releases": [
    { "patch": "1.1.5.0.47242", "name": "Lighthouse and Lightkeeper Rework", "releasedAt": "2026-09-08T00:00:00Z" }
  ]
}
```

Entries apply to all modes unless `"modes": ["regular", "pve"]` (or
`"pvp-season"` for KORD) is supplied. Order does not matter. Duplicate patches or
start times within a mode, malformed dates, and unknown modes are rejected.
An observation belongs to the most recent release starting at or before its
first-seen timestamp, until the next release. Add missing releases or correct dates
and redeploy; associations are calculated on reads, so no database backfill is
needed. Existing browser/API caches may retain old labels until refreshed/expired.

The database keeps the original observation timestamp; it is never replaced with a
release date. Unknown bootstrap timestamps remain unknown. Old stored patch labels
remain in storage for provenance. Imported labels are a fallback when no timeline
entry covers an observation; old locally stamped labels are not trusted as a fallback.
The `pre-1.1.5` historical baseline remains intact. An association describes when the
tracker first saw an item, not proof of when the game introduced it.

`CURRENT_GAME_PATCH` and the CLI `--patch` option are removed. New observations
store a timestamp with a null patch; discovery exports/imports accept those records
alongside existing historical records without changing their checksums or history.

## Current dataset dashboard

The page also contains an [ItemImage gallery](../src/app/dev/ItemImageGallery.tsx)
with all visual flag combinations, sizes, image fallbacks, and local interaction
examples. It uses a fixed sample item and remains available when dashboard data
fails. Its custom controls do not modify saved player data.

The development-only [/dev page](../src/app/dev/page.tsx) always reads PostgreSQL.
Use [catalog status](../src/lib/catalog/CatalogStatus.tsx) to inspect the browser's
loaded snapshots. The database dashboard displays current status,
counts, content version and freshness by mode, plus the latest price push, market
analysis runs and biggest movers. The API keeps releaseId only as a
compatibility field containing the string content version. It is not a release
lifecycle. Search's stale-token protocol remains unchanged.

The compact site feedback row reads current `good` and `bad` totals directly from
the singleton through [get-site-feedback.ts](../src/server/site-rating/get-site-feedback.ts).
These counts are site-wide across modes and retain bigint precision. A missing row
or read failure is shown explicitly while the rest of the page remains available.

## Mutable price refresh

```bash
pnpm run db:prices:refresh --modes pvp-season
pnpm run db:prices:refresh --modes regular,pve --concurrency 12
```

[refresh-prices.ts](../src/server/prices/refresh-prices.ts) separately accepts
catalog reference values/trader offers and conditional flea history. Failed inputs
retain their own previous good values. The store uses renewable owned leases,
chunked guarded writes, current sync state and only the latest run summary.
The retained recent window has at most ten points per item/mode. The History tab
continues its independent on-demand upstream fetch.

The Dockerized [market-analyzer worker](../market-analyzer/README.md) owns scheduled
price refreshes: Seasonal near-live, regular/PVE every six hours, pushed hourly,
plus derived analytics. Manual price refreshes share its per-mode lease.

### Scheduled catalog updates

Run `pnpm run db:migrate` before deploying the changelog reader or writer.
[Migration 0011](../db-scripts/migrations/0011_catalog_changes.sql) stores the
comparison baseline and history in PostgreSQL. The first successful catalog update
establishes the baseline without backfilling events. No separate job is needed.

The [market analyzer](../market-analyzer/README.md) runs the shared
[full catalog updater](../src/server/catalog/refresh-catalog.ts) on startup when due
and every two hours after success. It always prepares all three modes, regardless
of the configured price modes, and uses the same validated atomic writer as
`db:update`. Prices and discovery are preserved; migrations and local discovery
imports remain explicit CLI operations.

The worker saves attempt/success timestamps in `/data/catalog.json`; failed runs
retry after 15 minutes without advancing success. Catalog failures are logged as
`catalog-failed` and do not prevent the per-mode price/analytics steps from running.
`catalog-started` and `catalog-completed` identify successful passes. The volume
lock and heartbeat remain refreshed during long catalog runs. `status` reports
catalog timestamps alongside mode state. Use `pnpm run db:status` for database
freshness and `pnpm run db:update` for an immediate manual recovery.

[vercel.json](../vercel.json) has no cron schedules; the worker owns scheduling.
After each successful push, catalog pass and analysis pass the worker posts to the
website's revalidate route (see [server read caching](data-layer.md#server-read-caching));
without that call the site's 24-hour cache TTL is the only freshness bound.
The worker then warms each mode once per cycle, after that cycle's revalidations; a 429 from the warm
route (30 s per-mode brake) logs `warm-deferred` and schedules one deferred warm after its `Retry-After`.

### Cache invalidation outside the worker

The site keeps catalog, price and offer reads for up to 24 hours and learns about writes only through the
revalidate call, so a write that skips it is invisible for up to a day. `db:update`,
`db:prices:refresh` and `db:discovery:import` therefore post to the revalidate route and then the warm
route (through the worker's [client](../market-analyzer/src/revalidate.ts), via
[notify-site](../db-scripts/lib/notify-site.mjs)) for the modes and domains they wrote, **only when
`SITE_REVALIDATE_URL` and `REVALIDATE_SECRET` are both in the script's environment** (`.env.local` counts, so
a local `.env` that points at production notifies production). Without them the script logs
`revalidate-disabled` and the change shows when the cached entries expire. A failed call is logged, never
fails the script, and never rolls back the write. Dry runs notify nothing. Writes made any other way
(SQL by hand, another tool) are not announced.

Rollout order when enabling revalidation: first set `REVALIDATE_SECRET` and `SITE_REVALIDATE_URL` in the
worker's environment and redeploy it, then set `REVALIDATE_SECRET` on the site. The site's secret is what
switches its cache lifetimes from 300 s to 24 h; a site secret without a notifying worker freezes prices
for up to 24 hours. To roll back, remove the site's secret first.

### Flea stability evidence and validation

On September 5, 2026, read-only inspection of the configured release
`20260904T211847Z` and mutable storage covered 10,750 current rows and 106,017
stored observations. No production refresh or release publication was performed.
The sampling unit is an observed listing snapshot, not a transaction.

| Data mode  | Current rows | Latest depth median / p90 | Latest aggregate/minimum p95 / p99 | Stored points with depth 1–2 |
| ---------- | -----------: | ------------------------: | ---------------------------------: | ---------------------------: |
| regular    |        3,541 |                    3 / 21 |                        1.63 / 2.52 |                        46.9% |
| pve        |        3,695 |                    6 / 40 |                        2.03 / 3.75 |                        33.5% |
| pvp-season |        3,514 |                    4 / 26 |                        1.65 / 2.69 |                        35.5% |

Reviewed sugar, bolts, Iskra and Salewa, base/default AK-74N, both M1A presets,
Red keycards, graphics cards, LEDX and T-7 goggles in every mode. Sugar's ten
minimums ranged 49–64k regular, 62–92.4k PVE and 38.9–52k KORD, with depths
23–375 across modes. Red keycards ranged roughly 780k–1.11m with depths 5–58.
T-7s legitimately remained 10–30m: PVE had depths 3–10, while KORD's six
observations repeated 18m at depth one. High absolute value is not an anomaly;
repetition of one listing is not proof of liquidity.

Stored aggregate/minimum ratios at least 2x occurred in 2.6%, 5.9% and 2.8% of
regular/PVE/KORD observations. Adjacent minimum ratios at p90 were 1.85x, 2.00x
and 1.69x. Thus 2x divergence/jump signals target substantial moves while the
median tolerates ordinary commodity variation. The 1.25x confirmation cluster,
three-observation/two-hour deep confirmation, five-observation/eight-hour thin
confirmation, and 72-hour stale cutoff are conservative policy choices aligned
with approximately two-hour provider observations and daily regular/PVE refresh.
They are not statistically calibrated transaction-confidence thresholds.

Sustained observed regimes were also reviewed: regular SMW car key settled from
about 20–23k to 10k for three observations at depth 7–8 over 3.83 hours; PVE
default Kedr moved from 14.5–20k through thin spikes to 49–49.6k at depth 3–4 over
3.83 hours. KORD's SPRM rail returned from 24–25k single offers to three 9,995
observations at depth 3–4 over 3.83 hours. These support accepting sustained
regimes while flagging transition windows; they cannot establish completed sales.
There were no zero/null-depth stored points; eight empty current rows had null
depth. Zero, null and malformed cases therefore use synthetic regression coverage.

At inspection time the conservative model classified 1,251 regular, 1,455 PVE and
1,499 KORD items as stable. This classification is advisory: thin/stale/volatile
items retain rough minimum estimates for costs and profits, with a compact warning
on selected unstable flea sales. Only unavailable inputs leave calculations unpriced. Ten points cannot preserve a historical anchor indefinitely, and stable
listings still do not prove throughput or guarantee fill quantity. Reassess using
future observed distributions rather than adding category-specific hard caps.

Additional focused coverage:

```bash
node --test --import jiti/register src/lib/utils/flea-price.test.ts src/lib/utils/price-history.test.ts src/server/services/priceHistory.test.ts src/server/db/price-data.test.ts src/features/items/item-detail/ItemDetailMarket.test.ts
```

### Season news authoring

Entries are created on a local `pnpm run dev` with `Authorization: Bearer $NEWS_AGENT_TOKEN`:
`GET|POST /api/season-news` (filters `feed`, `status`), `GET|PATCH /api/season-news/<id>`. Writes are
`draft` or `preview`; `preview` entries show with a Preview badge on the local pages. jacobv publishes
with `POST /api/season-news/<id>/status` (`{"status":"published"}`, admin token) or
`pnpm run news:publish <id>`. With `REVALIDATE_SECRET` set, both paths refresh `SITE_REVALIDATE_URL`
and all distinct URLs in `NEWS_EXTRA_REVALIDATE_URLS` in parallel. Use final URLs because redirects are rejected.
Production reads `published` only. Apply migrations through 0010 before deploying news reads.
Set `endOfTheLine: true` alongside `feed: "season-2-news"` on creation or PATCH the flag on an
unpublished entry. The local news controls can also change the flag on published posts.

## Diagnostics and content maintenance

Use db:status for discovery readiness, current catalog counts/freshness and price
summaries; --storage adds PostgreSQL relation sizes. Inspect
[database errors](../src/app/api/_lib/route-errors.ts),
[search](../src/server/db/search-manifest.ts), and
[price store](../src/server/prices/price-store.ts) for the corresponding failures.
Do not treat content_version as a restore point.

Server render, route handler and action errors are logged by
[instrumentation](../src/instrumentation.ts) as one `[server-error]` line with the
route and digest; the digest matches the "Error reference" shown on error pages.

`pnpm run trader-resets` ([script](../scripts/track-trader-resets.mjs)) is a
long-running observer that logs trader restock times to JSON; it is research
tooling, not part of the site.

Map/quest-content utilities remain independent: pnpm run pull-map-loot-categories, quest-series-candidates and quest-data-compare. See [maps](maps.md), [quests](quests.md)
and [data layer](data-layer.md) for their source policies.

## Seasonal rollover rehearsal

The single availability setting is Season 1's `endsAt` in
[seasons.ts](../src/lib/cfg/seasons.ts). Its configured end remains December 7,
2026 at 09:00 UTC (1:00 AM PST). Season 2 is **UNTAR** (UNTAR Control), still using
placeholder pass data. Crossing the
boundary changes availability and navigation; character activation is manual.

Use a disposable browser origin/profile rather than an existing player's save:

1. Select KORD, record recognizable level, inventory, story and pass progress.
2. In development, set `NEXT_PUBLIC_SEASON_OVERRIDE="season-2"` in `.env` and
   restart `pnpm run dev` (production builds ignore it). The old character must
   remain selected, with an Activate UNTAR banner and unchanged progress.
3. Activate UNTAR. Confirm a new default character and separate pass progress.
   Repeated activation must preserve any UNTAR edits.
4. Open the profile menu, choose **View past**, then KORD. The three current
   profile choices are replaced by past seasonal characters. Confirm old progress
   remains editable and the banner now offers **Switch to UNTAR**.
5. Switch among KORD, UNTAR, PVP and PVE, reload, and check pass/map links and
   document consumption isolation. Export/import a v2 backup with both seasons;
   a v1 KORD backup must affect Season 1 only.
6. Remove the override and restart. This changes availability only; it does not
   remove the disposable UNTAR character. Never clear real player data to rerun.

Focused checks:

```bash
node --test --import jiti/register src/lib/cfg/seasons.test.ts src/lib/stores/useUserStore.profile.test.ts src/lib/stores/user-state-storage.test.ts src/features/settings/progress-backup.test.ts src/features/battle-pass/lib/battle-pass-seasons.test.ts
```

The historical character keeps progress IDs. It does not freeze the live
`pvp-season` server catalog; only the bundled seasonal battlepass/map content is
versioned by this preparation.
