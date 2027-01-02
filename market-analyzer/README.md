# Market analyzer

A small Dockerized worker for the VPS. It keeps flea prices fresh and records derived
market analytics in the site's PostgreSQL. The website still owns reads; this worker
only writes. The website reads each item's latest observation (the 7-day median and
range for its price flags, the whole row for the item dialog's Analytics tab), so
renaming or removing columns needs a matching website change.

It bundles the website's own pricing code from [src/](../src/) (history normalization,
effective price, flea tax, trader comparisons), so both produce identical results for
identical inputs.

## What it does

| Step      | Seasonal (`pvp-season`) | Regular / PVE | Touches PostgreSQL?                         |
| --------- | ----------------------- | ------------- | ------------------------------------------- |
| Poll      | every 30 min            | every 6 h     | No (upstream + local cache only)            |
| Push      | hourly                  | hourly        | Only if something changed                   |
| Catalog prices | every 6 h               | every 6 h     | Reference prices / trader offers, at a push |
| Analytics | 00:00 / 12:00 UTC       | 00:00 UTC     | One row per item with new upstream data     |

- **Full catalog**: on startup when due, then every two hours after success,
  rebuilds all three modes using the site's validated atomic catalog updater.
  This replaces the Vercel nightly cron and is separate from catalog prices above.
  Failed attempts retry after 15 minutes; prices and analytics still run after a
  catalog failure. `/data/catalog.json` preserves attempt/success timestamps across
  restarts. Logs use `catalog-started`, `catalog-completed`, and `catalog-failed`.
  The `run` scheduler owns this job; `once` and `run-now` retain their price/analytics
  scope. For an immediate full update use `npm run db:update` from the repository.
  The existing `DATABASE_URL` role must have catalog/discovery write permissions.
- **Poll**: conditional (ETag) requests to `json.tarkov.dev/{mode}/prices/{id}`. A full
  304 pass takes a few seconds. Full histories are cached on the `/data` volume, never
  in PostgreSQL; Tarkov.dev stays the canonical raw history.
- **Push**: changed items go through the site's
  [price store](../src/server/prices/price-store.ts) under the same per-mode lease as the
  manual price refreshes, so they never write concurrently. Not-modified checks are not written.
  The cache is the push buffer (dirty flags), so a restart cannot lose changes.
- **Exclusions**: items that 404 or have no history since the cutoff are not on the flea
  in that mode. They are skipped on later polls until a recheck is requested.
- **Analytics**: [explainable measurements](src/analytics/metrics.ts) and the
  [economic envelope](src/analytics/economics.ts), written to `item_market_observations`
  with one `market_analysis_runs` row per pass. After each pass the worker deletes superseded
  observations older than `MARKET_OBSERVATION_RETENTION_DAYS` in batches of 5,000 and logs
  `observations-purged`. The purge is opt-in: unset, it is disabled (one `observations-purge-disabled`
  line at start-up). Set it explicitly per environment (30 is recommended; minimum 14, a lower or
  invalid value is raised to 14 with a `retention-clamped` log line). Each purge first logs a warning,
  `observations-purge target=<host:port/db> retentionDays=N` (never credentials), so a worker pointed
  at the wrong database shows it before deleting. An item's newest observation is never deleted at any age (items
  without new upstream data are not re-analyzed and all readers take the latest row), and runs
  go only once they own no observations and are not the newest of their mode.

## Analytics fields

Market state uses flea minimum listing prices. Windows are time-weighted: each
observation counts for the time it represents. Upstream keeps daily aggregates (00:00
UTC, held up to 26 h) for older history and a snapshot about every two hours recently
(held up to 3 h). It records nothing when no listings exist, so a gap never counts as
the last price persisting.

Upstream also has recording outages shared by all modes (e.g. 27 h on 2026-09-15/16)
and, in PvE since mid-September 2026, skipped scans of liquid items. Tarkov.dev does not
publish these, so the item's own data decides: a gap of up to 48 h with at least 3 offers
on both sides and a price within 1.25× counts as **unrecorded** and is removed from the
coverage denominator. Thin items keep "gap = no market". At least half of each window
must remain after that, so a statistic always rests on a quarter of its window.
`no-recent-listings` means no observation in 24 h: right after a long outage that is
no recent data rather than a listing-free market.

| Field                                       | Meaning                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| `live_*`                                    | Latest upstream observation                                               |
| `market_value`, `stability`                 | The site's robust current estimate (same function as `item_prices.price`) |
| `median_24h/7d/30d`                         | Time-weighted medians; null below 50% coverage of recorded time           |
| `range_low_7d/high_7d`                      | 7-day p10–p90: the recent normal range                                    |
| `change_6h/24h/7d`                          | Market value now vs the market value as of then (null if either is stale) |
| `change_24h_rub/7d_rub`                     | The same changes in roubles, e.g. to compare with `flea_fee`              |
| `current_level`                             | Median of the last 3 snapshots: responsive, unlike the market value       |
| `move_12h`                                  | Robust (Theil–Sen) direction of the last 12 h, as change per 12 h         |
| `shock_*`, `retracement`                    | A ≥2× move within 72 h and how much of it has been given back (below)     |
| `percentile_30d`                            | Share of the last 30 days spent below the market value                    |
| `volatility_7d`                             | (p75 − p25) / median over 7 days                                          |
| `trend`                                     | 7-day change beyond max(5%, volatility / 2); `unknown` without coverage   |
| `persistence_hours`                         | How long the current price regime (within 1.25×) has held                 |
| `depth_median_24h`                          | Listing depth: supporting evidence, not volume                            |
| `confidence`, `confidence_reasons`          | high / medium / low with reasons (stale, thin, thin-large-move, …)        |
| `trader_value`, `base_price`                | Best trader buyback and inferred base value                               |
| `flea_net`, `flea_fee`                      | Net of listing at market value (no Intelligence Center reduction)         |
| `trader_break_even`, `practical_break_even` | Asking price matching the trader, and beating it by min(5%, 5,000 ₽)      |
| `max_net_price`, `max_net`                  | Listing price with the highest net; above it fees eat the increase        |

### Shocks and retracement

Flea spikes rarely persist: a demand shock draws sellers in and undercutting walks the
minimum back down (crashes the reverse). A **shock** is a robust level (median of three
consecutive snapshots, so a lone listing cannot form one) at least 2× away from the market
value 24 h before it, within the last 72 h. `retracement` is the share of the jump given
back. The phase is `reverted` (≥ 85% back), `retracing` (the 12 h move is ≥ 10% against
the shock), `holding` (< 25% back) or `settled` (a new level). Example: VAZ car key, 2k →
18k, retracing, 56% back, −23% over 12 h, where the 24 h change alone says +800%.

## Run it

The migration is shared with the site: run `npm run db:migrate` from the repository
root against the target database first (applies `0002_market_analytics.sql`).

```bash
cp .sample.env .env
docker compose up -d --build
```

Commands run inside the container: `docker compose exec market-analyzer node dist/worker.cjs <command>`.

### Deploy (published image, automatic updates)

The [Publish market analyzer workflow](../.github/workflows/publish-market-analyzer.yml)
runs on every push to `development` that touches code the worker is built from
(`market-analyzer/`, `src/server|lib|types/`, `db-scripts/lib/`, the lockfile). It
typechecks and tests the worker, then publishes a Linux AMD64 image as
`ghcr.io/cranberriez/tarkov-market-analyzer:development` and `:sha-<commit>`. It
can also be run by hand (**Actions → Publish market analyzer → Run workflow**).
The package is public, so devices pull without logging in.

On the deployment device, keep [compose.deploy.yml](compose.deploy.yml),
[update.sh](update.sh) and `.env` (from [.sample.env](.sample.env)) in one folder, then:

```bash
chmod +x update.sh
./update.sh            # first pull and start
crontab -e             # add the line below
*/10 * * * * /path/to/folder/update.sh >> /path/to/folder/update.log 2>&1
```

`update.sh` pulls `:development` and recreates the container only when the image
changed; the worker finishes or abandons its cycle on SIGTERM within the 60 s grace
period and resumes from its `/data` state. It logs one line per update with the old
and new commit.

- **Pin or roll back:** set `MARKET_ANALYZER_TAG=sha-<commit>` in `.env` and run
  `./update.sh`. Remove the line to follow `development` again.
- **Stop auto-updates:** remove the cron line.

A merge to `development` that changes worker code reaches the device within about
ten minutes of the workflow finishing. The workflow's test job is the only gate.

### Deploy or update using an image file

Without registry access, build and load an image by hand, and do not run `update.sh`.

1. On the build machine, from the repository root (add `--platform linux/amd64` or
   `linux/arm64` if the device's CPU differs):

   ```bash
   docker build -f market-analyzer/Dockerfile -t tarkov-market-analyzer:local .
   docker save -o market-analyzer.tar tarkov-market-analyzer:local
   ```

2. Copy `market-analyzer.tar` to the device. In `compose.deploy.yml` there, set
   `image: tarkov-market-analyzer:local` and add `pull_policy: never`.
3. In the deployment folder:

   ```bash
   docker load -i market-analyzer.tar
   docker compose -f compose.deploy.yml up -d --force-recreate
   docker compose -f compose.deploy.yml logs -f market-analyzer
   ```

### Deployment notes

- For a first deployment, copy [.sample.env](.sample.env) to `.env` and set
  `DATABASE_URL` to the initialized, migrated site database. Keep `.env` when updating.
- Keep the deployment folder, Compose project name and named volume to preserve
  analyzer state. Never run `docker compose down -v`, which deletes the volume.
  Images carry neither the database nor volume data.
- The device needs Docker with Linux containers and network access to the database
  and Tarkov.dev.
- `-f compose.deploy.yml` is required because Compose does not discover that
  filename; rename it to `compose.yml` to omit `-f`.
- If publishing fails with a permission error on an existing GHCR package, grant this
  repository Actions access in the package settings.

### Worker commands

The existing image, service name and updater also run the optional [catalog exporter](../catalog-generator/README.md). Run `docker compose exec market-analyzer node dist/worker.cjs export` to write all modes under `/data/catalogs` without starting a market cycle. For scheduled generation, set `CATALOG_EXPORT=1` in the worker environment and recreate the container. [The scheduler](src/main.ts) exports on startup and once after cycles containing successful catalog, flush or analysis work. Failed exports retry independently. Generation uses a separate read-only database snapshot. The two most recent marked releases are retained on disk.

#### R2 publication

Set `CATALOG_R2_BUCKET=tarkovhideout-catalog` alongside `CATALOG_EXPORT=1` to upload after each scheduled export. In the VPS worker environment set `CATALOG_R2_ACCOUNT_ID`, `CATALOG_R2_ACCESS_KEY_ID` and `CATALOG_R2_SECRET_ACCESS_KEY` using an R2 Object Read & Write key scoped to that bucket. Recreate the container after changing its environment. Never send credentials to Next.js. On a workstation with a logged-in Cloudflare CLI, use `CATALOG_R2_TRANSPORT=cf` instead of S3 credentials.

[The publisher](src/publish.ts) validates all modes before writing versioned JSON and updates `latest.json` last. A failed upload leaves the prior pointer intact and the scheduler retries. Run `node dist/worker.cjs publish` from the worker directory to upload the newest completed local export without querying Postgres. Use one publisher per bucket. After the pointer succeeds, the publisher lists the releases prefix and deletes only older versioned mode files. A cleanup failure leaves the new release live and the next publish retries cleanup. Keep list and delete permissions enabled for both [upload transports](src/bucket.ts).


With the deployment filename, use
`docker compose -f compose.deploy.yml exec market-analyzer node dist/worker.cjs <command>`.

| Command                        | Purpose                                                              |
| ------------------------------ | -------------------------------------------------------------------- |
| `run` (default)                | Long-running scheduler                                               |
| `run-now <spec>`               | Ask the running worker to run steps now (picked up within ~5 s)      |
| `once [spec]`                  | Run steps once and exit (default `all`); refused while a worker runs |
| `status [--modes …]`           | Catalog timestamps and mode cache/state summary (no database access)                       |
| `recheck-excluded [--modes …]` | Check excluded items again on the next poll                          |

A spec is `mode:steps`, comma-separated: `pvp-season:analyze`, `pvp-season:poll+push`,
`regular` (all steps) or `all:analyze`. Steps are `poll` (also refreshes the eligible
list), `push` (also refreshes catalog prices) and `analyze` (items with new upstream data).
`reanalyze` recomputes every cached item, e.g. after changing a metric; `all` excludes it.
`MARKET_RUN_ON_START=<spec>` runs a spec as soon as the worker starts. The development-only
[/dev page](../src/app/dev/page.tsx) shows the latest push, analysis runs and biggest movers.

Configuration is in [.sample.env](.sample.env); only `DATABASE_URL` is required. Inside the
container `localhost` is the container itself: for a database on the Docker host use
`host.docker.internal` (mapped in compose.yml). Logs are JSON lines by default;
`MARKET_LOG_FORMAT=pretty` prints one readable line per event, and errors add indented lines
with their underlying cause and hints.

- **One worker per volume**: `/data/worker.lock` makes a second worker on the same volume
  refuse to start (`state-directory-locked`); a restarted container reclaims its own lock.
- **Health**: unhealthy when the heartbeat is stale or every mode has failed for 15 minutes.
  A failing mode is retried every 5 minutes.

## Development

From this directory, with the repository root's dependencies installed:

```bash
npm install
npm test
npm run typecheck
npm run once
```

`npm run once` builds the bundle and runs every step once using `.env` (point
`DATABASE_URL` at a development database).
