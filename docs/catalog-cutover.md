# Removing Postgres from the website

Keep Postgres for ingestion, the market worker and catalog generation. The goal is to build and serve the website without database credentials. [Snapshot mode](../src/lib/catalog/preview.ts) currently runs in development only. Production still uses server queries and APIs.

## Convert first

- [ ] Move the two [game queries](../src/lib/query/page-data.ts) to the snapshot. [Higher or Lower](../src/server/db/higher-lower.ts) needs preset parts, market medians and trader prices. [Trader Alibi](../src/server/db/trader-alibi.ts) needs quests, barters and offers. Compare the results in all three modes.
- [ ] Serve completed snapshots in production. Replace the development file endpoint, preserve mode and version checks, and make direct item, station and quest links work without server queries. Generate titles and the [public sitemap](../src/app/sitemap.ts) from exported data. Localhost skips the sitemap database read.
- [ ] Publish the public [season news and preview feeds](../src/server/season-news/read.ts) as static content. Keep drafts and editing private. Move [rating submissions](../src/server/site-rating/record-site-rating.ts) to a separate service or retire voting. A read-only catalog cannot accept votes.
- [ ] Keep the [database dashboard](../src/app/dev/page.tsx) in operator tooling only. The [catalog status panel](../src/lib/catalog/CatalogStatus.tsx) already reports browser loads.

## Remove after verification

- [ ] Stop [worker cache warming and invalidation](../market-analyzer/src/revalidate.ts) and ingestion notifications before retiring the internal warm and revalidate routes. Warming can query Postgres without a visitor.
- [ ] Retire unused [API routes](../src/app/api) for page data, item reads, prices, quest details, search, conversion and data status after checking external callers. Local item history and individual analysis are hidden. Decide whether to keep bulk analysis only before deleting those endpoints.
- [ ] Remove website database prefetch, repository wrappers, cache tags and database secrets. Preserve [shared projections](../src/lib/catalog), player saves, and database code still imported by the generator or worker.

[Map Explorer](../src/server/services/map-explorer-data.ts) fetches Tarkov JSON directly from the provider through a server route. Export maps separately if the goal also includes removing that route. The uploader already reads local demand data.

Verify a clean production build and cold visits without `DATABASE_URL` or `NEWS_DATABASE_URL`. Check deep links, mode switches, games, news and the sitemap on an indexable host. A missing snapshot must show a retryable error without falling back to Postgres.
