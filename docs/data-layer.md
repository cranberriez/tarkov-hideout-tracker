# Data layer

## Source, normalization, and storage

Production reads and routine writers use PostgreSQL domain tables through
[Drizzle schema](../src/server/postgres/schema.ts) and a shared
[connection pool](../src/server/postgres/connection.ts). There are no active release pointers, generic
payload tables, historical catalogs, or stored search manifests in PostgreSQL.
The pool logs and discards idle clients the server drops instead of letting the
unhandled `error` event crash the function, and registers with Vercel's
`attachDatabasePool` so idle clients close before an instance is suspended.

Site ratings use the site-wide `feedback` table from
[migration 0007](../db-scripts/migrations/0007_feedback.sql). Its fixed primary key
`id = 1` permits at most one row, seeded with nonnegative bigint `good` and `bad`
counters and aggregate `created_at`/`updated_at` timestamps. The server-only
[recorder](../src/server/site-rating/record-site-rating.ts) atomically upserts the
chosen counter using the shared pool; concurrent submissions cannot lose increments.
Success is returned only after the write completes; database failures use the existing
48-hour cookie retry. No identities, modes, profiles or individual votes are stored.
Cookies provide browser-level suppression, not exactly-once delivery: clearing cookies,
simultaneous requests or a lost response after a committed write can produce repeats.

Season news and preview entries live in `season_news_entries`
([migration 0008](../db-scripts/migrations/0008_season_news_entries.sql)): `feed`
(`season-2-news` or `preview:<slug>`), `status` (`draft | preview | published | hidden`) and a `body`
that the per-feed [schemas](../src/server/season-news/schemas.ts) validate on every write. The schemas
mirror the shapes the existing renderers take, and URLs are allowlisted by host (images
`pbs.twimg.com`, direct video `video.twimg.com`, sources `x.com`, `twitter.com`, `t.me`).
For inline playback, put the direct CDN MP4 URL in the video item's `href` and keep the original
social post in `sources` for attribution. The [news page](../src/app/season/2/news/page.tsx)
omits referrers because the video CDN rejects localhost referrers. The table is not mode-scoped.
[Migration 0010](../db-scripts/migrations/0010_season_news_end_of_the_line.sql) adds the top-level
`endOfTheLine` flag (default false) for Season 2 news. Keeping it outside the strict body schema
lets earlier deployments read the same posts during rollout. Rules:

- Only a local development server (`NODE_ENV=development` and no `VERCEL`,
  [access.ts](../src/server/season-news/access.ts)) can author or show unpublished entries. The
  [routes](../src/app/api/season-news/route.ts) answer 404 anywhere else, then check the bearer token in
  constant time. `NEWS_AGENT_TOKEN` creates and edits `draft`/`preview` entries; only
  `NEWS_ADMIN_TOKEN` (or `pnpm run news:publish`) sets `published` or `hidden`. Equal tokens disable the
  routes.
- The [repository](../src/server/season-news/repository.ts) uses `NEWS_DATABASE_URL` when set, else the shared
  pool; pages merge stored entries into their static ones and never let a stored id replace a static one.
  [read.ts](../src/server/season-news/read.ts) reads `published` only outside development, cached under the
  `season-news` tag, and a failed read or missing table logs and falls back to the static entries.
- After a status or local gallery flag change the [news notifier](../src/server/season-news/revalidate-news.mjs)
  posts `{ "scope": "season-news" }` independently to each configured site using `REVALIDATE_SECRET`.
  The [revalidate route](../src/app/api/internal/revalidate/route.ts) drops the tag and both page paths.
  Sites that miss a notification fall back to hourly revalidation.
- Writes by the agent carry a status predicate (`draft`/`preview`) in the UPDATE itself, so an entry
  published between the check and the write is never edited (409). A new id that matches a static entry is
  refused (409).


`GAME_MODE_CONFIG` in [game-mode.ts](../src/lib/game-mode.ts) is the single
source for per-mode mappings (PVP to regular, PVE to pve, KORD to pvp-season),
quest-log raid tags, labels and mode rules such as `seasonal` and `hasLightkeeper`;
check those flags rather than comparing mode strings. Shared identity tables hold deterministic presentation;
mode membership rows own gameplay fields and complete presentation overrides.
Missing mode membership never inherits another mode's requirements. Entity,
recipe, station-level and requirement IDs remain the upstream stable IDs.

[db:update](../db-scripts/update.mjs) fetches all three modes through existing
[items](../src/server/services/itemsJson.ts), [hideout](../src/server/services/hideoutJson.ts),
[quests](../src/server/services/questsJson.ts), [traders](../src/server/services/tradersJson.ts),
and [recipe](../src/server/services/itemAcquisitionJson.ts) adapters. Required
empty/malformed input aborts before writes. Reviewed
[hideout overrides](../src/lib/utils/hideout-requirement-overrides.ts),
[requirements](../src/lib/data/hideout-data.json), and
[FiR fallbacks](../src/lib/cfg/foundInRaid.ts) remain authoritative; seasonal
requirements remain separate. The recipe adapter skips and logs whole `pvp-season`
barters with zero-count inputs to avoid understating costs. Each refresh reevaluates
the feed, and an empty barter index still aborts publication.

The item adapter also maps provider `types`, each gun's `defaultPreset` and preset `containsItems`
(item ID and count; one malformed entry omits the list) to nullable `item_modes` columns
(migration 0006). They are catalog-only: `stripCatalogDto` keeps them out of item-detail projections
and runtime item reads do not select them; currently only the Higher or Lower query reads them.
Apply migration 0006 before deploying the updated catalog writer, which writes these columns.

The hideout adapter keeps only validated `AdditionalSlots` (with slot item IDs) and
`FuelConsumption` level bonuses in `StationLevel.bonuses`; other bonus types and
malformed entries are dropped with a warning and never block a release. The item
adapter maps resource capacity (`ItemPropertiesResource` units, e.g. fuel tanks)
to `ItemSummary.resourceUnits`. Both are nullable columns (migration 0004), so
rows read as absent until the next `db:update`; consumers report missing bonus
data instead of assuming values. Passive Bitcoin production stays out of the craft
graph, so its base duration is a named constant in
[hideout-power](../src/lib/cfg/hideout-power.ts).

The catalog writer validates and builds item-detail projections before its short
writer transaction. It acquires the catalog advisory lock, checks the content
versions used during preparation, and upserts changed domain rows atomically.
Absent memberships are removed only after complete valid input; discovery never
cascades away. Successful checks update catalog freshness, while content versions
advance only for catalog/DTO changes. Discovery records new first-seen timestamps without a patch. Item reads derive release
labels from the [editable timeline](operations.md#release-timeline), preserving stored
historical provenance and unknown baselines. Catalog ingestion strips monetary offers
and market data and never overwrites existing price rows.

Recipe inputs also have normalized `craft_inputs` and `barter_inputs` rows
(migration 0005), indexed by mode, item ID and recipe ID for reverse lookups.
Composite recipe foreign keys preserve mode isolation and cascade only when their
owning catalog recipe is removed. Positions preserve duplicate input references;
craft input kinds separate ordinary and quest requirements, and nullable `is_tool`
preserves the source flag. The [catalog writer](../db-scripts/lib/postgres-catalog.mjs) and
[recipe reads](../src/server/db/recipe-selection.ts) preserve barter dogtag `minLevel` in
`barter_inputs.min_level` (0012) and craft `functional` in `craft_inputs.functional` (0013).
These apply to individual inputs. Keep explicit false distinct from an absent flag.
Stored acquisition graphs can predate those columns, so hydrate conditions by mode,
recipe, input kind and position before caching the graph. Verify item IDs before attaching them.
Item IDs intentionally have no item-table FK because
synthetic, quest and unresolved references must survive ingestion.
The migration backfills existing JSON arrays. The catalog writer validates inputs,
upserts both representations and prunes stale input positions in the same transaction.
Apply `pnpm run db:migrate` before deploying the updated catalog writer.
Full recipe and station-graph readers reconstruct input arrays from the normalized
rows. Item usage reads select only recipes producing the requested item or using
it through the reverse indexes, including tools and quest inputs. They hydrate
referenced items and source labels, reporting unresolved IDs and label failures.
Usage no longer depends on the stored item-detail usage projection. Relations and
acquisition-tree projections remain stored; JSON recipe columns remain dual-written
for compatibility with older deployments. Deploy migration 0005 and the updated
writer before deploying these readers; an old writer does not maintain input rows.

Current item_details rows retain relations, legacy usage and acquisition JSONB without
prices or embedded monetary offers. The legacy usage projection lists output and input recipes for older deployments.
Current usage reads derive `usedInBarters`/`usedInCrafts` from indexed input rows,
including tools and craft quest items, without waiting for projection regeneration. Runtime detail reads stay bounded and
hydrate current discovery and trader offers from their owning relations; acquisition
reads also attach trader, station and unlock-quest labels for the graph's recipes by
known ID (a label failure is a nonblocking `presentationError`). Flea
hydration remains optional. Source freshness is assembled from catalog_status.
See [operations](operations.md) and the [CLI guide](../db-scripts/README.md).

## Season 1 battle pass snapshot

[season-1-battle-pass.json](../src/lib/data/season-1-battle-pass.json) is a static,
source-attributed Tarkov Market snapshot for the battle pass tracker. It
contains 12 pages, 53 purchasable tiles, and 501 documents across eight types.
The original payload fields retain game item IDs, document keys, tile layout,
image URLs, faction restrictions, and nested rewards. The standalone Battle Pass
route imports it locally without provider services or runtime database queries.

Each page's `req` counts claimed tiles on the immediately previous page, not
cumulative rewards. `unlockRequirement` makes that relationship explicit. Each
tile's `cost` maps document keys to quantities; `totalDocumentCost` is their sum.
For the Season 1 viewer, only the total and number of distinct required types are reliable.
The snapshot's individual types and per-type quantities describe one assignment.
Season 2 requires independent validation. See [configuration requirements](battle-pass-configuration.md).
The final page's six trader offers share one tile and one cost. Trader rewards
unlock offers rather than directly granting items.

Tile `id`, `slot`, `displayName`, and `totalDocumentCost` are locally derived.
There are no upstream tile IDs: local keys use season/page/slot, so future source
reordering must be reconciled before retaining saved selections. Nested game item
IDs are preserved independently. Images remain remote URLs, and unspecified item
quantities remain absent. Source provenance and additional rules are in the JSON.

[Document locations](../src/lib/data/season-1-document-locations.json) maps the eight
source document keys to map names, verified against Tarkov Market's season guide
and EFT Docs Map. Classified documents come from the Expansion Hub and replace
one required document each; the separate five-for-one ordinary-document exchange
is not applied by the planner.

The Locations dropdown defaults to a grid with one map-image tile per map and its
documents overlaid along the bottom as labelled rows, filterable by document type. Its Table toggle shows the map-overlap
matrix. Both views show seven possible spawns of each relevant type by default,
five on Factory, and `?` on Icebreaker for unknown counts. These counts represent
possible spawn locations. Icebreaker Medical document availability comes from
the [Nov 12 game update](https://t.me/escapefromtarkovEN/6990).
Locations alone uses a static [document artwork mapping](../src/features/battle-pass/lib/battle-pass-document-artwork.ts)
verified against tarkov.dev's seasonal item data and English names. All eight
document IDs have transparent `image512pxLink` artwork (512px on the longest side).
Image failures fall back to the snapshot artwork, then a placeholder. No runtime
provider query is added; reward cards and inventory chips retain their existing images.
Reward cards use large source artwork, truncated overlaid
names, and anchored document/action chips whose labels expand on hover or keyboard
focus without moving the layout. Detailed plan costs remain in the Breakdown
disclosure. The redesign does not change planning or saved-state semantics.

[battle-pass-model](../src/features/battle-pass/lib/battle-pass-model.ts) calculates
minimum total document count by retaining wanted rewards and filling each earlier
page with its cheapest remaining tiles, with source slot order breaking ties.
Completed tiles satisfy page counts and incur no further cost. Inventory does not
change which route is cheapest: after selection, owned stock is deducted once
across the aggregate plan, then optional classified documents fill shortages in
document display order. The UI reports required, inventory-covered, classified
and remaining counts per type. Cumulative card previews independently plan the
path to that one reward from saved completion, excluding other goals and inventory.
The Everything plan includes every uncompleted tile. The model is covered by
[focused tests](../src/features/battle-pass/lib/battle-pass-model.test.ts), including
comparison against exhaustive route enumeration.

## Repository and page read contracts

[TarkovDataRepository](../src/types/catalog-repository.ts) is the
explicit-mode interface shared by the [local catalog](#local-catalog-preview)
and server queries.
[query-utils.ts](../src/server/queries/query-utils.ts) lazily selects the
[PostgreSQL implementation](../src/server/repositories/tarkov-data/postgres-repository.ts).
Pages call named queries; they do not import the concrete repository. Queries
must not import provider adapter services. Batch methods deduplicate IDs, return
keyed records, and omit missing IDs; query contracts report those omissions in
`unresolvedItemIds` rather than treating them as satisfied requirements.

| Consumer     | Query owner                                                                     | Required data                                                                 |
| ------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Hideout      | [getHideoutPageData](../src/server/queries/getHideoutPageData.ts)               | Stations and only their referenced item summaries/prices                      |
| Items        | [getItemChecklistPageData](../src/server/queries/getItemChecklistPageData.ts)   | Independently settled stations/quests, demand metadata, demand items/prices   |
| Quests       | [getQuestWorkspaceIndex](../src/server/queries/getQuestWorkspaceIndex.ts) | Quest summaries for lists, progression and filters; full details/items are scoped reads |
| Kappa        | [getKappaChecklistPageData](../src/server/queries/getKappaChecklistPageData.ts) | One mode-specific Collector quest and its hand-in items/prices                |
| Profit pages | [getProfitPageData](../src/server/queries/getProfitPageData.ts)                 | Both recipe graphs, referenced items/prices, full trader catalog, stations    |

[contracts.ts](../src/types/contracts.ts) owns these payloads and their freshness
and error fields. Item summaries can carry `marketPrice`; consumers may build
local indexes from the delivered arrays. Profit calculations need both recipe
graphs, so either recipe-domain failure blocks figures. Other independent domains
can remain usable with explicit errors.

Profit pages resolve recipe and direct-offer `taskUnlockId` references through a
single known-ID quest batch for names, serializing only `id`, `name`, and
`wikiLink` in `taskUnlocksById`. This does not discover requirements by scanning
quests. `unresolvedTaskUnlockIds` and the nonblocking `errors.taskUnlocks` keep
missing/failed presentation distinct from recipe and price availability.

## Lazy API reads and exceptions

In API mode, Hideout, Items, Kappa, and Profit server pages prefetch their named
payload through a request-local QueryClient and hydrate the same mode-keyed query
for the browser. The bounded `/api/page-data/*` routes capture the current database
revision internally and support whole-payload refetches. Both profit lists and
Craft Planner share one `recipes-crafts-barters` cache entry. Complete unpriced
API responses are publicly cached for 300 seconds in browsers and 3600 seconds
on the CDN, with mode isolated in the URL. Catalog-keyed page data (hideout, station,
station recipes, items, kappa, quests, uploader, trader-alibi and unpriced profit) adds one
hour of `stale-while-revalidate`: catalog inputs are version-keyed and trader offers are
the only volatile input, so the first request after the hour gets the cached copy while the
CDN refreshes it. Compatibility profit requests that
include prices use 300 seconds for both. Partial responses and HTTP errors use
`no-store`. Every response's headers come from the [route cache policy](#route-cache-policy). Initial server-page HTML/RSC payloads are separate ISR responses per URL mode
(see [architecture](architecture.md#mode-scoped-routes)); they prefetch the same
unpriced queries directly. Client-data-only shells have no periodic regeneration;
catalog-prefetched routes use explicit one- or two-hour defaults, with shorter
underlying data-cache lifetimes able to trigger earlier revalidation. Explicit unresolved
IDs stay in successful payloads and visible warnings; domain errors produce usable
partial payloads that remain retryable rather than reusable complete cache entries.

The quest workspace loads `/api/page-data/quests?mode=...&format=index-v8` in the
browser instead of repeating its index in every detail page's HTML/RSC.
The endpoint returns the quest index by default. With a rootId, [the quest route](../src/app/api/page-data/quests/route.ts) returns only progression metadata relevant to that quest. [Query keys](../src/lib/query/page-data.ts) separate scoped responses by root, mode, fixture and detail catalog version so a partial graph never populates the workspace index. Index, detail and progress responses carry the version pinned by the [page repository](../src/server/queries/currentPageRepository.ts). Development fixtures bypass persistent caching. Summaries
carry trader IDs only (`traderId`, and `traderId` on trader requirements); readers expand
them through [quest-summary-payload](../src/lib/quests/quest-summary-payload.ts) against the
bundled [trader list](../src/lib/data/traders.ts), never by reading the raw cache entry.
The SQL index projection includes a mapped-location flag, counts, found-in-raid flags and single item IDs so [quest summaries](../src/lib/quests/quest-summary.ts)
can describe exact requirements without item reads. It excludes choice lists, geometry and reward groups.
Only the workspace requests [quest preview items](../src/app/api/page-data/quests/items/route.ts) separately.
The mode-scoped batch reads only exact requirement IDs without prices or offers. Inventory stays client-side.
The format is part of the URL/query key to avoid
reusing earlier full-workspace caches. [Quest contracts](../src/types/quest-workspace.ts)
separate summaries from full detail records.

`/api/quests/details?mode=...&ids=...` accepts 1–50 unique quest IDs and returns only
their full details and referenced item presentations, with missing IDs and partial
errors. Complete single-ID responses use public page caching; batches and partial
responses use `no-store`. Batch combinations are transport only: the browser caches
individual mode/quest entries, and server catalog caching uses mode/content-version/
quest-ID entries. Concurrent cold server misses coalesce into bounded SQL batches.
The maps explorer requests active quests for its map; sustained hover previews
and direct quest routes use the same per-quest cache. No player profile data enters
the endpoint or its cache key.

Station details use `/api/page-data/station?mode=...&stationId=...`, with `view=recipes`
for the separate recipe payload. Metadata contains only the selected station's item
summaries. The small station-definition collection remains complete for cross-station
FiR allocation, dependency hover previews and power bonuses. Upgrade metadata omits
trader offers. Recipe reads use
[getStationRecipePageData](../src/server/queries/getStationRecipePageData.ts) and
[indexed graph traversal](../src/server/db/station-recipes.ts), returning only station
crafts and their recursive input acquisition alternatives, including tools. Power panels
add explicit fuel/GPU/Bitcoin inputs. Recipe responses use `no-store` because they include
mutable trader offers; complete upgrade metadata uses the usual public page cache.
Both queries have independent mode/station browser keys and never populate the full
Hideout or Profit query entries. Prices use explicit graph item IDs, not the recipes scope.

Hideout, Items, Quests, Kappa, Profit, and Craft Planner server pages request
unpriced metadata. Quests does not mount a price consumer: opening the workspace,
changing filters, or navigating quests makes no current-price requests. Opening an
item's details loads the prices needed for that item and its recipes; link previews
only read prices already in the cache.

[useItemPrices](../src/features/items/useItemPrices.ts) owns shared current-price
queries, keyed by mode and individual item ID. [The transport](../src/features/items/deferred-prices.ts)
coalesces concurrently requested missing/stale items into GETs to
[the price endpoint](../src/app/api/items/prices/route.ts). Known subsets accept
1–200 standard IDs per URL; larger arbitrary subsets split at that limit. Items
uses the named **checklist** scope for one GET covering its complete demand set,
including items needed for sorting, filtering, and totals. Profit lists and Craft
Planner use the named **recipes** scope for one GET covering both graphs. Synthetic recipe references, such as generic dog tags, remain in their graphs
but are excluded from market-price requests. Scope ID
selection shares the page's derivation, pins the current revision, and fails as a
whole when a source domain fails; it does not read item presentation records.
Hideout and Kappa request their own referenced IDs and reuse per-item cache entries
populated by other consumers. There is no request per rendered item or per scroll.

Prices stay fresh in TanStack for one hour, with 24-hour inactive retention,
no interval polling, no focus/reconnect refetch, and no automatic retry. A newly
mounted consumer fetches only missing/stale entries. Successful unavailable prices
are cached as explicit null, never zero; failures do not erase previously usable
prices. The existing scope lifecycle cancels/removes the old mode without touching
player storage. Canceling one item does not abort a shared batch still needed by
another; canceling the entire batch aborts its fetch.

Price refresh controls are not currently exposed in the UI. Reloading the page
recreates the in-memory query cache and retries failed price reads; successful
responses can still come from the browser/CDN cache. The existing 300-second
server mutable-price cache may also supply a recent snapshot.
Complete GET responses use browser 300s and CDN 3600s freshness; failed responses
are no-store. The schema and limits live in [price-contract](../src/lib/query/price-contract.ts).

[DeferredPriceBoundary](../src/features/items/DeferredPriceBoundary.tsx) supplies
Hideout/Items/Kappa with per-item pending/error/ready presentation. Profit consumers wait for initial prices before ranking recipes
and preserve usable cached prices after a failed refresh. Item detail queries ask
for **prices=none** and hydrate their combined item index from the same shared cache
after the initial metadata domains settle. Their query keys distinguish unpriced
metadata from older priced payloads. Compatibility API callers can still request
the previous price-hydrated payloads.

Item dialogs and direct item pages initially request relations, usage and the selected item's
price to identify relevant sections. [Relations](../src/server/queries/getItemRelationsData.ts)
include prerequisites and quests contributing to trader-tier completion gates, since a
completed task can unlock a quest without being a direct prerequisite. Acquisition
starts when Traders or Crafting is first shown for the current item, including by default.
Ingredient prices follow when those requested graphs settle. Those queries
stay enabled when switching tabs. The unpriced relations read uses catalog summaries
by ID and leaves mutable trader offers to the usage read. Previously opened items
do not expand the price request. The server item page reads only the item's catalog
identity without mutable trader offers; relations load through the existing client query after profile
hydration. Relations retry transient request failures once before showing an error.
Partial results remain visible with a manual retry. Station recipe graphs also
load through their shared browser query rather than being embedded in station HTML.
Items and Kappa checklist summaries also exclude unused trader purchase offers;
their current sell prices still load separately. Existing per-view,
mode/item/version server caching remains unchanged.

Data GET routes read the mode from the `?mode=` query parameter through
[readModeParam](../src/app/api/_lib/mode-params.ts): a missing mode selects `regular`
(PVP) and an unknown mode returns 400. Browser clients always send it explicitly so
each mode keeps its own CDN cache entry. Item routes also validate standard item IDs.
Except for the compact search manifest protocol below, the browser never sends
or validates database revision IDs. Each API resolves the
current revision internally. Multi-step stored reads pin that revision for their
duration; if a catalog update changes it mid-read, the request fails transiently rather
than mixing datasets or reporting a missing entity.

### Local catalog preview

See the [website cutover checklist](catalog-cutover.md) for remaining database reads and removal order.

[Source selection](../src/lib/catalog/preview.ts) defaults to local snapshots in
development. See [local setup](operations.md#local-setup) for generation and the API
override. Set `NEXT_PUBLIC_CATALOG_ORIGIN` to the HTTPS bucket origin in development
to test [remote snapshots](../src/lib/catalog/remote.ts). The development branch
can also [opt in on Vercel Preview](operations.md#catalog-delivery). Production stays
on the API. The browser pins one validated
`latest.json` release across modes. If a file disappears, it checks the pointer
again and retries once only if the release changed. Already loaded modes stay
in memory until reload. The sitemap reads the same source.
[Direct R2 delivery](operations.md#catalog-delivery) uses bucket CORS for browser
reads from the tracker and local development origins. Only versioned files are
eligible for edge caching so the pointer always selects a completed upload.
Without an origin, [the development endpoint](../src/app/api/dev/catalog/route.ts) reads the
newest completed standalone or worker export. [The browser adapter](../src/lib/catalog/local.ts)
shares one download per mode across search, hideout, station recipes, items, quests,
games, prices, bulk market data, [status](../src/lib/query/status.ts) and
[conversion dialogs](../src/lib/query/conversions.ts). These pages skip database
prefetch in local mode. Failed loads stay visible for retry. Reload to select a newer
release. Item history and per-item analysis are unavailable locally. Other routes
can still use the database. Local mode skips database cache warming. On indexable
hosts the [sitemap](../src/app/sitemap.ts) reads the validated default-mode snapshot so missing files fail the request instead of publishing an incomplete list.

### Server read caching

The catalog content_version changes through the
[market analyzer](../market-analyzer/README.md) or `db:update`.
[postgres-read](../src/server/db/postgres-read.ts) serves the current version from
a 60-second per-instance memo. Development refills it directly from PostgreSQL because
the worker targets a deployed site. Other environments back it with the per-mode
`catalog-version:${mode}` tag ([cache-tags](../src/server/db/cache-tags.ts)). The worker's
revalidate call (below) clears it after a catalog pass, and any read that observes a newer
version clears it too; the 24-hour TTL only covers a lost call. Next rejects
tag revalidation during render and inside cached functions (where closing checks usually
run), so a mismatch seen there marks the mode stale: its version reads bypass the data
cache and read PostgreSQL until a request scope that allows revalidation clears the tag.
`withCatalogVersion` rechecks the memo even after a partial result and retries the entire
operation once if the version changed. [Page reads](../src/server/queries/currentPageRepository.ts)
must reacquire the repository on retry so no result combines versions or populates an old key.
Explicit database arguments (tests, scripts) always read PostgreSQL directly. Version updates
commit atomically with their rows and versions only increase, so
`withStableCatalogRead` with a caller-pinned version needs only its closing check.

[catalog-cache](../src/server/db/catalog-cache.ts) caches item metadata in sorted,
deduplicated ID batches, and whole stations, quests, traders and recipes per (mode, content_version) as
gzip entries in the data cache plus a per-instance memo; repository ID reads filter
those in memory. Values are shared between requests and deep-frozen outside
production; consumers must not mutate them. Repository item lookups issue bounded SQL
reads for their requested IDs rather than loading the catalog. Trader offers are a separate
whole-mode read cached under `offers:${mode}` with a 60-second instance memo (item lookups by ID
filter it in memory instead of keying an entry by their ID list), and are omitted
when the caller requests metadata only. Metadata-only SQL does not select or join price
rows. Existing whole-domain readers remain available for consumers that need them.
Station recipe graphs are compressed and cached by mode, catalog version, station and
canonical extra input IDs. Stored item views are cached per (view, mode, version, item). Prices
are one whole-mode gzip entry of raw rows (only the columns the derivation needs, plus the latest
market references) under `prices:${mode}` and `analytics:${mode}`, with a 60-second per-instance
memo of the parsed rows that the revalidate route evicts for either tag. The entry key never depends
on the requested IDs; each request filters its IDs in memory and derives the effective price and
flea stability at the current time, so a stalled refresh ages out without any invalidation. Reads that fail or
observe a newer version are never stored. The price read uses the strict market-reference read
([readMarketReferencesStrict](../src/server/db/market-analytics.ts)): only a missing analytics schema
yields no references; any other error fails the fill, so Next keeps the previous good entry instead of
caching rows without references for 24 h.

[boundedReadCache](../src/server/db/read-cache.ts) caps entries (512 KB, 1.5 MB for gzip). A fill over
the cap stores a small marker rather than throwing: a thrown refill would leave the previous entry served
(frozen prices) for its whole TTL. Readers that see the marker read PostgreSQL directly and log
`cache-entry-oversized` (key and size); fills above 85% of the cap log `cache-entry-near-limit`. The
warm response lists both so the worker logs them.

Every unversioned Postgres-backed `unstable_cache` entry carries a per-mode tag
(`{prices,offers,catalog,analytics,status}:${mode}`; there is no wildcard tag). Entries whose key
already holds the content version (catalog domains, item views, station graphs, the search manifest)
carry no tag: a new version is a new key, and the worker's catalog pass revalidates every cycle, so a tag
would mark thousands of unwarmed entries stale on passes that changed nothing. Price, offer and version
entries have a 24-hour safety-net TTL, so freshness comes from invalidation, not expiry, but only
when `REVALIDATE_SECRET` is set on the site; unset, [tagDrivenRevalidateSeconds](../src/server/db/cache-tags.ts)
returns the old lifetimes (300 s, and 2 h for the catalog version). The
worker calls [POST /api/internal/revalidate](../src/app/api/internal/revalidate/route.ts) with
`{ mode, domains }` after each successful push, catalog pass and analysis pass. A catalog pass sends `catalog` for a mode only
when that mode's content_version changed (`changedModes` from `applyCatalogUpdate`) and always sends
`status`, because every pass touches `checked_at` and source freshness. The route needs
the `x-revalidate-secret` header to match `REVALIDATE_SECRET` (compared in constant time; 401
on a mismatch, 503 when unset), calls `revalidateTag(tag, "max")` and is idempotent. A catalog
call also expires `catalog-version:${mode}` immediately so a version flip is never served
stale. The worker side ([revalidate](../market-analyzer/src/revalidate.ts)) retries three times
for network errors and 5xx, but never for a 4xx or a 503 `unavailable` (logged once), and never fails or
blocks a push. On a stop it ends pending retries and waits at most 15 s for calls on the wire, then aborts
them, so shutdown stays inside Docker's 60 s grace period and releases the state lock; it is a no-op with one log line unless `SITE_REVALIDATE_URL`
and `REVALIDATE_SECRET` are both set. After a successful revalidate it calls
[POST /api/internal/warm](../src/app/api/internal/warm/route.ts) `{ mode }` (same header and
secret, URL derived from `SITE_REVALIDATE_URL`; one warm at a time, same retries), described below.
The warm is once per mode per cycle, not per revalidate: `notify` only revalidates, and the worker
requests the mode's warm (`warmPending`) after its tick, so catalog, push and analysis revalidations of
one cycle share it (the warm waits for that mode's in-flight revalidates and is skipped when none
succeeded). A 429 from the warm route (it warmed that mode within the brake interval) is not an error and
not retried like one: the worker logs `warm-deferred` and schedules exactly one deferred warm after the
route's `Retry-After` (plus 1 s; 30 s when absent). The `warm-rejected` secret hint is only for 401 and 400.

The market, Higher or Lower, Trader Alibi and data-status reads each cache their existing SQL result
as one entry per mode through [cachedModeRead](../src/server/db/mode-read-cache.ts) (gzip, with a
60-second per-instance memo that the revalidate route evicts for the pushed mode). Tags follow what the
read touches: market `catalog`, `analytics`, `prices`; Higher or Lower `catalog`, `analytics`, `offers`;
Trader Alibi `catalog`, `offers`; status `catalog` and `prices` as two entries. Entries hold only
mode-wide data; anything derived from the clock (the market sparkline's 36-hour age cutoff) is
computed per request from the cached points. A read that throws is never stored, so degraded results
(missing analytics schema, failed price status) are produced outside the cache and retried on each
request. Their keys carry no catalog version, so after a write that skips the revalidate call (see
[operations](operations.md#cache-invalidation-outside-the-worker)) they stay until their TTL (300 s without
`REVALIDATE_SECRET`, 24 h with it). These four routes had no server cache before, so without the secret
they are now cached for 300 s per mode (their CDN lifetime is unchanged).

The revalidate route itself does not warm entries: `revalidateTag(tag, "max")` leaves the stale entry
to be served while the next read refills it in the background, so without the warm call the first
visitor after a push triggers the refill, which wakes the database if no visitor came within its idle
window. [warmModeCaches](../src/server/db/warm-caches.ts) reads that mode's whole-mode entries (catalog
version, price rows, offers, market, Higher or Lower, Trader Alibi, status) inside the warm request. A
stale read returns at once and Next registers the refill on the request's work store
(`pendingRevalidates`, which a route handler hands to `waitUntil`), so the function awaits those
promises itself (45 s cap) and a 200 means the refills finished. A read inside `after()` would
not wait for them. The reads memoize the stale value they see first, so the warm drops the mode's
per-instance memos (including the catalog version's) both before the reads, because the revalidate call
may have landed on another instance and left a warm memo here that would turn the warm into a no-op, and
after the refills. Other instances keep theirs for up to 60 s, as before. The response carries the
refill count; the worker logs `warm-no-refills` when a warm after a revalidate refilled nothing. The warm is
best-effort: a failed read refills on its first visitor, as without it. It imports
`work-async-storage.external` from `next/dist` to reach the pending refills; the import is guarded and
logs `work-store-missing` (and returns `waited: false`) when the store or its API is gone, and
[warm-caches.test.ts](../src/server/db/warm-caches.test.ts) fails on a Next upgrade that moves the export.
The warm route accepts one warm per mode per instance every 30 s (`WARM_MIN_INTERVAL_MS`, 429 otherwise),
a brake on a looping caller, and answers with a `Retry-After` header.

### Item image links

Item `iconLink`, `gridImageLink`, `image512pxLink`, `baseImageLink` and `link`
follow fixed tarkov.dev patterns for all but ~2% of items (placeholders and shared
artwork). The item read boundary drops values equal to the pattern
([compactItemLinks](../src/lib/utils/item-images.ts)) and the search manifest sends
`ic` only for non-standard icons, so payloads carry exceptions only. Client code must
read these through `itemImageUrl` / `itemTarkovDevUrl`, never the raw fields; a
missing field means "standard", not "no image".
Runtime item-view routes read precomputed [item-views.ts](../src/server/db/item-views.ts)
records; the similarly named [relations](../src/server/queries/getItemRelationsData.ts),
[usage](../src/server/queries/getItemUsageData.ts), and
[acquisition](../src/server/queries/getItemAcquisitionTreeData.ts) composers build
those views during generation. Do not replace a one-row runtime view read with
full-domain composition on every item-detail open.

Shared route helpers in [src/app/api/_lib](../src/app/api/_lib/) own mode and item-ID
parameter parsing, database error responses, and the
[route cache policy](#route-cache-policy) behind the cache columns below.

| API / owner                                                                                                                                                      | Result and cache policy                                                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [prices](../src/app/api/items/prices/route.ts)                                                                                                                   | GET with at most one mode and 1–200 IDs or named checklist/recipes scope; browser 300s, CDN 3600s                                                                                 |
| [relations](../src/app/api/items/[itemId]/relations/route.ts)                                                                                                    | Hideout requirements, quest demand/rewards and availability closure; complete: browser 300s, CDN 3600s; partial: no-store                                                         |
| [usage](../src/app/api/items/[itemId]/usage/route.ts)                                                                                                            | Direct trader purchases and recipes producing or using one item, referenced items and source labels; complete: browser 300s, CDN 3600s; partial: no-store                                  |
| [acquisition-tree](../src/app/api/items/[itemId]/acquisition-tree/route.ts)                                                                                      | Cycle-safe graph bounded by depth/item count with `truncated`; complete: browser 300s, CDN 3600s; partial: no-store                                                               |
| [price-history](../src/app/api/items/[itemId]/price-history/route.ts)                                                                                            | On-demand provider history for catalog items only; histories and provider 404s cached 7200s (server and CDN); unknown IDs 404 locally, CDN 1 day                                  |
| [market-analytics](../src/app/api/items/[itemId]/market-analytics/route.ts)                                                                                      | Latest market-analyzer observation for one item; found and not-analyzed (404) answers: browser 300s, CDN 3600s; database errors: no-store                                         |
| [search](../src/app/api/items/search/route.ts)                                                                                                                   | Mode and `q` up to 80 characters, normalized for matching; 10 results by default or 50 with `limit=50`; `private, no-store`                                                       |
| [status](../src/app/api/data/status/route.ts)                                                                                                                    | Mode/release identity, hideout/item/quest/craft/barter release freshness, and independent mutable-price change/check timestamps; browser 30s, CDN 60s                             |
| [legacy-profile conversion](../src/app/api/conversion/legacy-profile/route.ts), [completed-items conversion](../src/app/api/conversion/completed-items/route.ts) | Bounded conversion support through [shared-api-data](../src/server/db/shared-api-data.ts); complete: browser 300s, CDN 3600s; errors: no-store                                    |
| [page data](../src/app/api/page-data/)                                                                                                                           | Mode-specific Hideout, Items, Quests, Kappa, Market, and shared Profit payloads; complete unpriced: browser 300s, CDN 3600s (catalog-keyed page data also `stale-while-revalidate=3600`); priced profit: 300s/300s; partial/error: `no-store` |
| [map APIs](../src/app/api/maps/)                                                                                                                                 | Per-map marker data for the maps explorer; see [maps](maps.md)                                                                                    |

Complete item-view responses use the same browser 300s / CDN 3600s policy as page data, which embeds the same hourly-refreshed trader offers; the item-detail queries expose their
payload through a typed partial-data error rather than entering it as reusable
success data. Relations, usage, and acquisition results are fresh for 60 seconds,
retained inactive for five minutes, share a cap of 60 inactive item-detail queries,
and require explicit retries. Mutable price history uses the same retention group
with a two-hour freshness and retention period.
Search validation is in [searchItems.ts](../src/server/queries/searchItems.ts),
while ranking and bounded mode-specific SQL reads belong to
[item-search.ts](../src/server/db/item-search.ts). Current catalog clients use the compact manifest described below.

The root [QueryProvider](../src/lib/query/QueryProvider.tsx) keeps one browser
QueryClient across navigation. Its default inactive retention is 30 minutes and
its shared retry predicate allows at most two retries for transient failures. It
does not retry aborts, 4xx responses, invalid JSON or validated response shapes,
or partial payloads. Feature queries opt into strict inactive
entry caps; active and fetching entries are not evicted. Game-data keys start with
mode, and the scope lifecycle cancels and removes the old mode without touching
player storage or unrelated queries.

The mode status query is informational and runs on demand when the footer dialog
opens; it does not gate game-data queries or poll in the background. Map metadata
and navigation overlays use separate map-keyed queries with one-hour freshness,
24-hour inactive retention, and no automatic retry. The allow-listed SVG remains
an ordinary browser asset request. Conversion previews also use Query, keyed by
their explicitly requested destination mode rather than the active profile gate.

The development dashboard reads [postgres-dashboard.ts](../src/server/db/postgres-dashboard.ts)
directly, reading only current metadata for the selected mode. These bounded database/service paths are explicit exceptions to page
repository composition, not a reason to import provider adapters into features.

### Route cache policy

[cache-policy.ts](../src/app/api/_lib/cache-policy.ts) is the only place that decides how a response is
cached. Each route is keyed by its own ID (`page-data/station:recipes`, `items/relations`, `og-share`,
`group/auth`) and asks `cacheHeaders(id, outcome)` for its headers; routes and their shared helpers
(`readModeParam`, `readItemRouteParams`, `itemDatabaseErrorResponse`, the internal-auth replies, the
proxy) never hold a header string or pick a preset. An entry lists its policy per outcome (`complete`,
`partial`, `empty`, `notFound`, `invalid`, `conflict`, `unauthorized`, `bulk`, `error`), the data
domains it depends on, and a one-line reason. An outcome an entry leaves out is `no-store`. To change
how a route is cached, edit its entry; the preset strings are the vocabulary at the top of the file.

Write entries against the cache model: catalog reads are keyed by content version and never expire,
while the worker revalidates `prices`, `offers`, `analytics` and `status` tags per mode.
`revalidateTag` does not purge CDN-cached route responses, so an entry's `s-maxage` (plus any
`stale-while-revalidate`) is the upper bound on how stale a response is after a worker update; size it
against the freshest volatile domain the payload embeds. Partial and error responses stay uncached so a
retry can succeed. Player and private routes (`group/auth`, the mode-cookie redirect) and `internal/*`
are never publicly cached.

[cache-policy.test.ts](../src/app/api/_lib/cache-policy.test.ts) (run by `test:architecture`) fails on a
route handler that does not use the registry, a raw `Cache-Control` / `s-maxage` string anywhere else in
`src`, a registry entry nothing uses, an ID that is not registered, a complete answer left uncached without an
`uncachedBecause` reason, and catalog-keyed page data without background revalidation.

## Prices, history, and freshness

During UNTAR, [price reads](../src/server/db/price-data.ts) suppress seasonal flea
observations and history, including cached KORD samples. Only native EUR quotes
can supply [trader values](../src/lib/utils/market-price.ts). A buyback is never
a flea estimate or a purchase cost.

The uploader summary and the inventory page lazily read `/api/page-data/uploader` through
[getUploaderSummaryData](../src/server/queries/getUploaderSummaryData.ts).
It returns mode-prepared station requirements and compact quests with availability
metadata and item-demand objectives (including objective IDs for saved hand-ins).
It does not load item records or prices. Either source failing returns an error,
so incomplete requirements cannot be presented as surplus items.

[price-store.ts](../src/server/prices/price-store.ts) owns PostgreSQL item_prices,
item_price_sync, and price_refresh_state. Pricing refreshes independently of catalog
content and never change catalog content_version. The workflow fetches catalog
reference prices and trader offers once per mode, then conditional flea histories
with bounded concurrency. These inputs have independent acceptance: an unchanged
or failed flea request cannot suppress updated trader offers; a bad catalog input
cannot erase previous references. Omitted/null scalar observations and omitted
offer arrays retain prior values; explicit zero prices and empty offer arrays
remain meaningful. Malformed nonempty offer arrays fail validation instead of
becoming empty offers. Older catalog observations cannot regress stored inputs,
and a timestamp alone cannot mark retained reference values freshly observed.
No pooled connection is held during HTTP work.

Per-mode expiring leases verify ownership before writes and renew during long runs.
Chunks recheck current item membership, skip disappearing items, and batch writes.
Only accepted changed values/samples or required change timestamps rewrite price
content; 304 responses and failures update the narrow sync row. Only the latest
run summary is retained. The ten newest normalized samples live in recent_points
JSONB; unchanged samples preserve observation metadata. Full history is not stored.
Accepted reference/offer changes also advance `last_changed_at`; identical,
missing-only and older catalog inputs leave it unchanged. This keeps the status
API accurate even when flea checks return 304.

The [market-analyzer worker](../market-analyzer/README.md) writes through this same
store and lease, reusing the shared normalization and outcome derivation. It keeps
full upstream histories only in its own disk cache, pushes changed items hourly,
and does not write not-modified checks. Its derived analytics are append-only rows in
market_analysis_runs and item_market_observations (migration 0002), pruned by the worker
after each pass (opt-in: only when `MARKET_OBSERVATION_RETENTION_DAYS` is set, 30 recommended, minimum 14; unset
logs `observations-purge-disabled`; each purge logs its database target first; superseded rows
only, so each item's latest observation survives at any age), read by the
development dashboard and by [market-analytics.ts](../src/server/db/market-analytics.ts)
for the three uses below.

Each current price batch also reads the latest observation per item and attaches an
optional `marketReference` (7-day median and p10–p90 range, with the analysis time)
only when that observation has medium or high confidence. This enrichment is optional:
a missing analytics schema or failed read omits it and never fails or alters prices.
[market-timing.ts](../src/lib/utils/market-timing.ts) compares the current price with
it: at least the range top and 15% above the median is unusually high; at most the range
bottom and 13% below is unusually low. Levels more than 36 hours from the price
observation, stale or unavailable prices, and missing references produce no flag.
Item hover cards and the item dialog's Market section show the flag. The item dialog's
Analytics tab loads one item's full latest observation through its own route on demand.

The `/items/market` page reads the latest observation for every item with
`on_flea_market` true through [market page data](../src/app/api/page-data/market/route.ts)
and [market-page.ts](../src/server/db/market-page.ts), a per-item lateral index lookup
rather than a scan of the append-only history. Each item also carries its stored recent
minimum-listing points (about a day, points older than 36 hours dropped) for a sparkline. Malformed or
out-of-range rows are left out and counted; a missing analytics schema returns an empty
payload with an error. Both are `no-store`; complete payloads use browser 300s / CDN 3600s.
The page is not server-prefetched: the client suspends on this one query behind the route
loader. Pinned rows are per profile; see [user state](user-state.md).

The `/games/higher-lower` game reads one value per playable item through
[its page data](../src/app/api/page-data/games/higher-lower/route.ts) and
[higher-lower.ts](../src/server/db/higher-lower.ts), with the same lateral observation lookup,
error handling and cache policy as the market page. Items take the latest observation's 7-day
median at medium or high confidence, else their cheapest rouble trader purchase price. A gun's flea
price is its default build's, so guns are valued only through the flea and show their default
preset's image; that default preset is then left out. Presets without their own price are estimated
from parts: a gun build starts from the default build price, adds the parts it adds and subtracts the
default parts it removes; other presets sum their parts. A part without a value leaves the preset out.
Values under 1,000 ₽ and placeholder images are excluded; the rest are rounded to the nearest 1,000 ₽
(100 or 10 below that), and the game compares the rounded values. The query reads every item in the mode
because estimates need part values; the payload is about 85 KB gzipped per mode. Pair selection, the
narrowing difficulty bands and the count-up live in the client
[model](../src/features/games/higher-lower/higher-lower-model.ts).

Trader Alibi reads [its page data](../src/app/api/page-data/games/trader-alibi/route.ts) through
[trader-alibi.ts](../src/server/db/trader-alibi.ts): single objectives of non-removed quests (hand-ins,
kills, quest items, locations and stashes; no find-item, requirement or status objectives, no quest
names, trader names in the text replaced), barters (inputs from `barter_inputs`) and cash purchase
offers of the traders in [TRADER_ALIBI_TRADER_IDS](../src/lib/games/trader-alibi.ts) (Ref excluded),
in one payload of about 65 KB gzipped; item names and images come from the search manifest. Database errors return 503; complete payloads
use browser 300s / CDN 3600s. Do I Need It reads no new endpoint: it reuses the uploader requirements
and the search manifest.

Trader sell offers (`sellFor`) carry only `traderId`; names and images come from the
bundled [trader list](../src/lib/data/traders.ts), which needs an entry when a new trader
ships (unknown IDs render as "Unknown trader"). The provider adapter writes this shape,
and [normalizeTraderSellOffers](../src/lib/data/traders.ts) also accepts rows stored in
the earlier inline `vendor` form, for both the website and the market-analyzer worker.

[price-data.ts](../src/server/db/price-data.ts) assembles CurrentPrice from catalog
reference fields and recomputes the existing effective-price/stability model from
recent samples, including age checks. Unknown remains null; explicit zero-depth
history remains unavailable and never revives a reference estimate. Catalog
averages keep their original meanings and timestamps. Trader purchase unlock
metadata remains available with prices=none, overlaid from the 300-second offers
cache so version-keyed catalog caches cannot freeze offers. Price input errors remain explicit.

The [effective-price model](../src/lib/utils/price-history.ts) and
[profit rules](profits.md) are unchanged: conservative minimum estimates, depth,
cluster and age rules distinguish stable, unstable, unavailable and reference
inputs. Unstable estimates remain usable with their existing UI warnings. Latest
aggregate price is not labeled a 24-hour average. Price endpoint, browser and
TanStack cache lifetimes remain unchanged.

The footer status reads catalog source freshness and independent latest price
change/check timestamps. Content versions are stringified under the compatibility
releaseId field; they are cache identities, not selectable releases. The
[development dashboard](../src/app/dev/page.tsx) shows current counts and status.

The History tab still fetches [upstream history](../src/server/prices/live-price-history.ts)
on demand with its two-hour cache, for catalog items only. Its chart shows the upstream aggregate reference by
default, with the minimum listing (the series pricing and analytics use) as a toggle.
1M and All plot 12-hour and daily UTC buckets summarised like Tarkov.dev's own daily
aggregates (mean aggregate, lowest minimum, mean offers), so both history eras match;
hover shows the bucket interval and observation count. Dashed lines bridge periods with
no data recorded by Tarkov.dev (no listings, an upstream outage or a skipped scan: the
history cannot tell which). Insights use raw points and follow the leading series.
Repository stored history returns only the bounded recent window. Player storage, map services, and browser mode keys are
unchanged.

## Catalog changes

The [observation adapter](../src/server/services/catalog-observations.ts) shares
in-flight catalog requests and selects gameplay fields outside the page projections.
Keep flea prices, scan metadata and trader reset clocks out of comparisons.
The [writer](../db-scripts/lib/catalog-changes.mjs) compares stable IDs within each
mode under the catalog lock. The first successful update seeds a compressed
baseline silently. Later updates replace only changed buckets and append field
differences in the same transaction, so retries cannot double-publish history.
Changing the bucket scheme requires migrating the baseline before comparison.
The writer counts a modified barter only when `requiredItems` or
`offeredCount` changes, keeping restocks and unlocks out of history as standalone events.
The writer retains both full `requiredItems` lists on barter ingredient
changes so later edits cannot obscure earlier costs.
Detection times describe successful observations and can include provider corrections.
They cannot establish when a change went live in the game.

## Catalog discovery

[Discovery tooling](../db-scripts/lib/discovery.mjs) exports only first-seen fields
from a consistent read-only SQLite file or a direct Turso SQL-over-HTTP snapshot,
with a checksum and per-mode counts. The optional `--turso` export reads only the
two discovery tables and cross-checks counts before writing a manifest. It uses
source credentials only for that one-time read; runtime remains PostgreSQL-only.
Import is optional. `db:update` validates and imports a project-root `discovery.json`
when present (or an explicit `--discovery` path) in the catalog transaction. Invalid
input or conflicts abort the transaction; identical reimports do nothing. The
standalone importer can update discovery without running a catalog update. Both
commands summarize conflicts with per-mode counts and five examples, saving all
conflicting prior/incoming facts to `db-scripts/.generated/diagnostics/`.
Catalog updates preflight discovery before upstream preparation and recheck it
under the writer lock. Imported
source baselines keep null dates and removed item records survive.
Metadata additions advance the affected mode's content version when its catalog is
already ready; importing metadata alone never makes an empty catalog ready.

PostgreSQL item_discovery has no membership FK. New mode/item pairs receive their
first successful catalog-write timestamp and a null patch after initialization.
Release labels are derived from the timeline at read time.
Without imported history, the first successful update atomically initializes each
mode's current items with null first-seen date, patch and provenance. This unknown
baseline does not claim a release date or a pre-1.1.5 origin. Future new IDs receive
timestamps; returning IDs keep their original facts. A verified late import may
enrich only a wholly unknown record (all three metadata fields null). A known
historical baseline with a null date is not unknown. Different known baselines,
dates, patches or provenance, including later local observations, remain conflicts;
no earliest-date heuristic silently replaces them. Unknown incoming records leave
known target facts untouched. Records absent from the import are preserved.
The optional
firstSeenReleaseId API field retains imported provenance; new discoveries need
no release ID. These dates describe observation by this tracker, not a verified
game introduction. [isNewItem](../src/lib/utils/new-items.ts) retains its 28-day
window and baseline/unknown/future-date behavior.

## Extending data

1. Choose the owning domain type and a current consumer; define its read contract.
2. Normalize and validate source data at the adapter boundary, preserving IDs and mode scope.
3. Extend generation/schema/read models and their validation if stored data changes.
4. Add the repository method and named page query, or extend the existing bounded API owner.
5. Surface missing IDs, freshness, and independent errors in the contract and client.
6. Run adapter, query-contract, and [import-boundary tests](../src/architecture/data-import-boundaries.test.ts), then follow [publication operations](operations.md).

Update this document when contracts, source ownership, or cache behavior changes.

## Compact search manifest

[The search reader](../src/server/db/search-manifest.ts) builds the existing
[compact contract](../src/types/search.ts) directly from PostgreSQL item, quest,
and trader projections through mode membership. Search quest rows carry identity and Lightkeeper eligibility only. Apply custom names and series filtering without running objective or prerequisite corrections on these rows. It reuses the
[manifest builder](../src/lib/search/build-manifest.ts), compression, and bounded
Next data cache. Cache keys include the PostgreSQL namespace, format version,
the quest preparation revision (a hash of the reviewed custom, series, faction,
removed-quest and game-mode data in
[quest-preparation](../src/lib/quests/quest-preparation.ts)), mode and catalog
content_version. No database manifest table is used. Items carry their leaf
category as an index into a shared category ID list; the uploader groups those
leaves for its category filter. A quest-only flag marks flea-banned items with
no other provider type (quest notes, tapes, documents); Do I Need It? skips them.

[/api/search](../src/app/api/search/route.ts) resolves the current content version
and returns the mode's manifest with its `releaseId` in one request. The current
manifest has a 30-second browser lifetime and a 60-second CDN lifetime. Its ETag
includes the mode, format, quest preparation revision, and content version.
Builds verify their observed content version before caching. Pricing updates do
not invalidate search. The `identity=1` and explicit `releaseId` requests remain
available for compatibility. A mismatched explicit release returns 409, and a
matching release response is immutable. Errors stay private, no-store.

[Search loading](../src/lib/search/useSearchManifest.tsx) starts when search opens
or a feature needs the index, after profile hydration. Quick Add waits for a nonempty
query. Ordinary page visits do not download or poll search in the background.
TanStack retains one decoded manifest per active mode across navigation. After
five minutes it serves that manifest immediately and refreshes on the next use
or reconnect, without interval polling. A successful refresh replaces it. The
existing mode lifecycle cancels and removes the previous mode, including in-flight
responses. Failures expose explicit retry and keep the last valid results available.
No player persistence changes are involved.

Items carry `b: 1` when their leaf category is under Barter item (the junk-box
categories in [barter-categories](../src/lib/data/barter-categories.ts)); the screenshot
uploader ranks those first. Adding a field changes the immutable body for an existing
releaseId, so the server cache key and the client's `format` query parameter are bumped
to keep CDN and in-memory entries from serving the old shape.
The compact payload intentionally excludes prices, discovery metadata, objectives,
requirements, and recipes. Images are URLs only, requested when result rows render.
Existing `/api/items/search` remains available for compatibility; current item
search and Quick Add use the shared manifest without requests per keystroke.

Measured against the current dataset on 2026-09-09: 5,320 items per mode and
482/479/435 quests for regular/PVE/KORD, respectively. Minified JSON is about
1.09 MB raw or 220 KB gzip; actual deployment content encoding may differ.
