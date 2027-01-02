# Removing Postgres from the website

Keep Postgres for ingestion, the market worker and catalog generation. The immediate goal is to serve catalog data without database access. Season news and ratings stay on Postgres for now. [Snapshot mode](../src/lib/catalog/preview.ts) currently runs in development only. Production still uses server queries and APIs.

## Convert first

- [ ] Serve completed snapshots in production. Replace the development file endpoint, preserve mode and version checks, and make direct item, station and quest links work without server queries. Generate titles from exported data and switch the [sitemap](../src/app/sitemap.ts) from its development file reader to the published PVP snapshot. Localhost skips sitemap reads.
- [ ] Keep the [database dashboard](../src/app/dev/page.tsx) in operator tooling only. The [catalog status panel](../src/lib/catalog/CatalogStatus.tsx) already reports browser loads.

## Deferred

- [ ] Publish the public [season news and preview feeds](../src/server/season-news/read.ts) as static content. Keep drafts and editing private. Move [rating submissions](../src/server/site-rating/record-site-rating.ts) to a separate service or retire voting. A read-only catalog cannot accept votes.

## Remove after verification

- [ ] Stop [worker cache warming and invalidation](../market-analyzer/src/revalidate.ts) and ingestion notifications before retiring the internal warm and revalidate routes. API mode warming can query Postgres without a visitor.
- [ ] Retire unused [API routes](../src/app/api) for page data, item reads, prices, quest details, search, conversion and data status after checking external callers. Local item history and individual analysis are hidden. Decide whether to keep bulk analysis only before deleting those endpoints.
- [ ] Remove website database prefetch, repository wrappers, cache tags and catalog-only secrets. Preserve [shared projections](../src/lib/catalog), player saves, and database code still imported by the generator or worker.

[Map Explorer](../src/server/services/map-explorer-data.ts) fetches Tarkov JSON directly from the provider through a server route. Export maps separately if the goal also includes removing that route. The uploader already reads local demand data.

Verify a clean production build and cold visits without catalog database access. Test news and ratings separately while they still use Postgres. Check deep links, mode switches, games, news and the sitemap on an indexable host. A missing snapshot must show a retryable error without falling back to Postgres.
