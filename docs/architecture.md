# Architecture

The app tracks Escape from Tarkov hideout upgrades, inventory, quest progress,
and item requirements across independent PVP, PVE, and KORD profiles. It uses
Next.js App Router, React, TypeScript, Tailwind, Radix UI, Zustand, TanStack Query
and PostgreSQL; [package.json](../package.json) owns installed versions and commands.
Feature behaviour lives in the docs the [route map](#route-map) points to; this file
holds only the cross-cutting structure.

## Routes and composition

### Mode-scoped routes

Data pages live under a game-mode segment, `/<mode>/...` with slugs `pvp`, `pve`
and `untar` (`slug` in [GAME_MODE_CONFIG](../src/lib/game-mode.ts)); every mode is
prefixed, PVP included. [Legacy redirects](../next.config.ts) keep `/kord` links working.
The seasonal slug changes independently of the stable KORD profile key and `pvp-season` dataset. The scoped roots (Hideout, Items, Quests, Maps, Games and
the Loot Scanner) sit under [`(data)/[mode]`](<../src/app/(data)/[mode]/layout.tsx>).
Settings, Story, Sync, News, Seasons, Battle Pass and Dev stay unprefixed.

- **Server:** pages read the mode from `params` through
  [readRouteGameMode](../src/server/route-game-mode.ts) (unknown slugs 404) and never
  read cookies or headers, so each mode × page is cached separately. Mode isolation
  depends on this: a cookie read would make one cached page serve another mode's data.
- **Revalidation:** catalog-prefetched pages export `revalidate`: 7200 for the Hideout
  overview, Items, Kappa, and station, item and quest detail pages; 3600 for the
  profit lists and Craft Planner. Client-data-only shells have no periodic
  revalidation. A shorter data-cache lifetime underneath (for example five-minute
  trader offers) can revalidate sooner; see [server read caching](data-layer.md#server-read-caching).
- **Query strings** on mode-scoped and season pages are read only in the browser
  (`?preset=`, `?view=` through [SearchParamListener](../src/components/core/SearchParamListener.tsx),
  `?recipe=`, `?b=`). Reading `searchParams` in a page makes it dynamic and loses the
  static cache. `/battle-pass` is the deliberate exception: it reads `?page`/`?season` on
  the server and renders per request.
- **Links:** build hrefs with [entity-routes](../src/lib/entity-routes.ts)
  (`stationHref(mode, id)`, `modeHref(mode, path)`, mode-less `stationPath(id)` etc.).
  Client code takes the mode from [useModeRoute](../src/lib/useModeRoute.ts) (the URL's
  mode, else the active profile's); server components use
  [ModeLink](../src/components/core/ModeLink.tsx). Do not hand-build data paths.
- **Old URLs:** [proxy.ts](../src/proxy.ts) matches only unprefixed data paths, `/`
  and `/quests?quest=<id>`. It redirects to the saved mode cookie's page (307) or,
  without a cookie, to PVP (308); both are `private, no-store` because the target
  depends on the cookie. Its matcher is static and must stay in sync with the scoped
  roots; prefixed pages and assets never run it, so they stay CDN-cacheable.
- **Mode switching:** see [user state](user-state.md#character-profiles).

### Route map

Paths omit the mode prefix where one applies.

| Route | Entry point | Behaviour |
| --- | --- | --- |
| `/` | [page](../src/app/page.tsx) (PVP fallback; the proxy redirects first) | — |
| `/hideout`, `/hideout/stations/[stationId]` | [Hideout](<../src/app/(data)/[mode]/hideout/page.tsx>), [station](<../src/app/(data)/[mode]/hideout/stations/[stationId]/page.tsx>) | [items](items.md#hideout-and-item-demand) |
| `/hideout/craft-planner` | [Craft Planner](<../src/app/(data)/[mode]/hideout/craft-planner/page.tsx>) | [profits](profits.md#craft-planner) |
| `/items`, `/items/[itemId]` | [Items checklist](<../src/app/(data)/[mode]/items/page.tsx>), [item page](<../src/app/(data)/[mode]/items/[itemId]/page.tsx>) | [items](items.md) |
| `/items/inventory` | [Inventory](<../src/app/(data)/[mode]/items/inventory/page.tsx>) | [items](items.md#inventory) |
| `/items/kappa-checklist` | [Collector checklist](<../src/app/(data)/[mode]/items/kappa-checklist/page.tsx>) | [quests](quests.md#kappa-checklist) |
| `/items/market` | [Market analysis](<../src/app/(data)/[mode]/items/market/page.tsx>) | [data layer](data-layer.md#prices-history-and-freshness) |
| `/items/barter-profits`, `/items/crafting-profits` | [ProfitPage](../src/features/profit-pages/ProfitPage.tsx) | [profits](profits.md) |
| `/uploader` | [Loot Scanner](<../src/app/(data)/[mode]/uploader/page.tsx>) (beta) | [loot scanner](loot-scanner.md) |
| `/games`, `/games/*` | [Games hub](<../src/app/(data)/[mode]/games/page.tsx>) | [items](items.md#games) |
| `/quests`, `/quests/{maps,events,questlines,board}`, `/quests/[questId]` | [Quests layout](<../src/app/(data)/[mode]/quests/layout.tsx>) | [quests](quests.md#workspace-and-client-ownership) |
| `/maps`, `/maps/[mapKey]` | [Maps index](<../src/app/(data)/[mode]/maps/page.tsx>), [explorer](<../src/app/(data)/[mode]/maps/[mapKey]/page.tsx>) | [maps](maps.md#maps-explorer) |
| `/story`, `/story/[chapterId]` | [Story index](<../src/app/(data)/story/page.tsx>) | [quests](quests.md#story-chapters) |
| `/season/*` | [Seasons overview](../src/app/season/page.tsx) | [seasons](seasons.md) |
| `/battle-pass` | [Battle Pass](../src/app/battle-pass/page.tsx) | [battle pass](battle-pass-configuration.md#battle-pass-page) |
| `/settings` | [Settings](<../src/app/(data)/settings/page.tsx>) | [user state](user-state.md#player-progress-backups) |
| `/sync` | [Companion sync](<../src/app/(data)/sync/page.tsx>) | [user state](user-state.md#companion-sync) |
| `/news` | [News](../src/app/news/page.tsx) | — |
| `/api/dev/catalog` | [Local catalog preview](../src/app/api/dev/catalog/route.ts) (development only) | [data layer](data-layer.md#local-catalog-preview) |
| `/dev` | [Dataset status](../src/app/dev/page.tsx) (development only) | [operations](operations.md#current-dataset-dashboard) |
| `/api/page-data/quests/items` | [Quest preview items](../src/app/api/page-data/quests/items/route.ts) | [data layer](data-layer.md) |

Keys and Station Goals routes are placeholders; check their
[route implementations](<../src/app/(data)/>) before extending them. Sync (page,
nav entry, status indicator and `/api/group/auth`) exists only in development or
with `syncEnabled=true`, otherwise it 404s.

### Layouts and shell

- The root layout mounts one browser [QueryProvider](../src/lib/query/QueryProvider.tsx),
  the [GlobalItemDetailModal](../src/features/items/item-detail/GlobalItemDetailModal.tsx),
  the [HoverPreviewProvider](../src/components/ui/hover-preview-provider.tsx) and
  [SiteRating](../src/features/site-rating/SiteRating.tsx). A validated server action
  updates [PostgreSQL vote totals](../src/server/site-rating/record-site-rating.ts).
  The [(data) layout](<../src/app/(data)/layout.tsx>) adds the footer and profile UI.
  Shared layouts never load metadata or entity arrays for descendants.
- [Navbar](../src/components/core/Navbar.tsx) owns navigation; nav entries live in
  [nav-config](../src/components/core/nav-config.ts). Links prefetch only on hover or
  focus intent, and station and quest links never prefetch (each station payload is
  large and Hideout lists them all). The Hideout dropdown reads the bundled
  [station list](../src/lib/data/static-stations.ts), so the layout fetches no station data.
  The [season layout](../src/app/season/layout.tsx) replaces the tracker shell; see [seasons](seasons.md).
- **Query ownership:** TanStack Query owns reusable mode-keyed reads. In
  [local catalog mode](data-layer.md#local-catalog-preview), supported pages skip
  server prefetch and derive results from a shared browser snapshot. API-backed
  pages can prefetch into a request-local client and hydrate the same query. Partial
  payloads stay usable but retry instead of entering the success cache. The provider
  waits for profile hydration and drops the prior mode's game-data scope after a mode
  change. Player progress stays in Zustand stores ([user state](user-state.md)).
- **Hydration:** prefetched pages render public identity from server data. Player progress hydrates
  afterwards. Client components that read saved state during server rendering (the
  navbar included) wait for `useUserStoreHydrated` and show placeholders until then.
- **Detail routes** in API mode use bounded reads
  ([getItemDetailPageData](../src/server/queries/getItemDetailPageData.ts),
  [getQuestDetailPageData](../src/server/queries/getQuestDetailPageData.ts), mode/station-keyed
  station queries). Missing IDs render not-found; failed reads report errors, not 404s.
- **Loading and errors:** [RouteLoader](../src/components/core/RouteLoader.tsx) is the
  one loading card for every route boundary (`page` picks the motif, `title` the label).
  Route error boundaries share [RouteErrorRecovery](../src/components/core/RouteErrorRecovery.tsx),
  which reloads once for stale-deployment asset errors and retries once otherwise, guarded
  per path; [global-error](../src/app/global-error.tsx) covers the root layout. Unmatched
  URLs use the root [404 page](../src/app/not-found.tsx), which needs no entity reads.

### Search metadata

The canonical origin is `https://tarkovhideout.com` and titles use the root
`%s · Tarkov Hideout Tracker` template. Root metadata is `noindex` unless `VERCEL_ENV`
is production, so the layout never reads request headers; settings are always
`noindex`. Mode-scoped pages are self-canonical and PVE/KORD are `noindex, follow`
(set by the `[mode]` layout), so only PVP is offered to search engines. Only production
advertises the sitemap, which lists `/pvp/...` overview pages, Story, and prepared
quests and stations; a read failure fails the sitemap rather than publishing a partial one.
Items are not in the sitemap, and no artificial modification dates are emitted.

## Theme and color roles

[globals.css](../src/app/globals.css) owns the palette and Tailwind color utilities.
Use `brand` for navigation, selection and primary actions, and the independent
`success` role for completed/satisfied requirements and positive results. They share a
pigment today, but changing `--brand` must not recolor success states.

Use the neutral surface/text hierarchy and the `warning`, `danger`, `info` and `special`
roles instead of named Tailwind palettes or color literals. Found-in-raid uses the
dedicated `fir` orange, not `warning`; classified Battle Pass documents and costs use
`classified` purple. Opacity, `color-mix`, `transparent` and `currentColor` are allowed
variations. Charts and objective groups use the chart palette; map navigation has
extract/transit aliases. [Profile colors](../src/lib/cfg/profile-colors.ts) own the
PVE/PVP/seasonal identity pigments. External item images and map artwork keep their pixels. The [season share-image palette](../src/features/seasons/share-image-palette.json) supplies literal colors only for the image renderer, which cannot resolve CSS variables.

Appearance themes (Default, Dim, Light, High contrast) are `[data-theme]` blocks that
override base roles only; derived roles resolve on `<html>`. Light flips `highlight` to
black and `shadow` to light grey, so build overlays and wells from those roles rather
than assuming a dark canvas. The theme list lives in
[app-preferences.ts](../src/lib/cfg/app-preferences.ts), whose boot script sets
`data-theme` before first paint; [AppThemeSync](../src/components/core/AppThemeSync.tsx)
applies later changes. Nested theme previews must reset through `data-theme="default"`
and use base roles.

`pnpm run test:theme` checks source for palette drift. A new color role goes into
globals with a stated purpose before a component uses it.

## Dependency direction

```text
offline source adapters -> current PostgreSQL domain tables
catalog generator -> one JSON file per mode -> development endpoint -> browser repository
server page -> named query -> repository -> targeted PostgreSQL reads
            -> request-local Query prefetch -> hydrated client feature
client Query/controller -> bounded API -> named query, stored item view/search, or explicit service
```

[Data layer](data-layer.md) owns the read matrix and its exceptions. Canonical
domain types live in [src/types](../src/types/); payloads crossing server/client
boundaries live in [contracts.ts](../src/types/contracts.ts). Domain types must
remain independent of UI, stores, and server implementations. Server modules do
not belong in client imports.

Substantial deterministic calculations belong in pure models with focused tests.
Controllers own requests and workflow effects; views own rendering and direct
interaction. Keep temporary selection/open state local to its consumer unless
multiple consumers need it. Reuse existing feature controllers and utilities
before introducing a new abstraction. [User state](user-state.md) owns the
separate browser-persistence boundary.

## Shared UI vocabulary and entity links

Primitives in [components/ui](../src/components/ui/) own presentation and accessibility;
features own state, labels and meaning. Reach for these before writing local UI:

| Part | Use for |
| --- | --- |
| [Button](../src/components/ui/button.tsx) (`buttonClassName` for links) | Size, tone, soft/solid/ghost, selected and focus variants |
| [Badge](../src/components/ui/badge.tsx) | FiR, locked, completed, active and milestone states on their palette roles |
| [RequirementRow/RequirementChip](../src/components/ui/requirement.tsx) | Satisfied/unmet/untracked state that domain code decides |
| [DetailSection/SectionLabel](../src/components/ui/detail-section.tsx) | Bordered and open detail layouts |
| [DataNotice](../src/components/ui/data-notice.tsx), `DataLoadError` | Compact partial/empty notices and load errors |
| [Filter kit](../src/components/ui/filter-bar.tsx), [FilterCheckbox](../src/components/ui/FilterCheckbox.tsx), [FilterNumberInput](../src/components/ui/FilterNumberInput.tsx) | Filter bars, panels, drawers, multi-selects, radio groups, toggles and option/switch rows; controlled, consumers own state |
| [describeFleaPrice](../src/lib/utils/market-price.ts) | Loading/failed/unavailable/estimate price states; never merges purchase cost, gross sale, net sale and profit |
| [floating-preview.tsx](../src/components/ui/floating-preview.tsx) `Tooltip` | Short text tooltips |

[Entity components](../src/components/entities/) share identity presentation and links:

- [ItemImage](../src/components/entities/item-image.tsx) is the square item icon for new
  code and for replacing local raw images. Variants (`size`, `foundInRaid`, `tool`,
  `completed`, `quantity`, `selected`, `framed`) and noninteractive `children` overlays
  cover the standard cases. Callers keep their own links, buttons, prices and formatting
  and drop a display-only `ItemImage` inside. `opensModal` (needs an item ID) reuses
  ItemLink's dialog and preview; with `onClick`, `preventDefault()` cancels opening.
  `ItemThumbnail` falls back icon → 512px → grid → base image → placeholder. The
  development [/dev gallery](../src/app/dev/ItemImageGallery.tsx) shows every variant.
- [QuestLink](../src/components/entities/quest-link.tsx) and
  [StationLink](../src/components/entities/station-link.tsx) are real links to canonical
  routes, so middle-click and new tabs work. [ItemLink](../src/components/entities/item-link.tsx)
  is a button that opens the [item dialog](items.md#item-details). Quest-only pickups pass
  `linked={false}` and stay display-only.
- [EntityPreview](../src/components/entities/entity-preview.tsx) hover cards run through the
  single [HoverPreviewProvider](../src/components/ui/hover-preview-provider.tsx). Touch input
  never opens a card, and the global **Hover cards** preference suppresses every card and
  floating preview on hover or focus. Card content rules are in
  [items](items.md#entity-hover-previews).
- Recipe cost recommendations key on item ID plus tool status, so consumed and reusable
  entries stay distinct.

For changes here, run the [page query tests](../src/server/queries/page-data-queries.test.ts)
and the owning feature's tests ([operations](operations.md) lists commands), then verify
the interaction in the browser, including a mode switch and partial/missing-data states.
