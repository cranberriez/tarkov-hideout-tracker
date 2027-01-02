# Items, Hideout demand and item details

Owns the Hideout and station pages, item demand pooling, the Items checklist, global
search, Quick Add, Inventory, the item-detail dialog and page, entity hover-card
content, and the Games pages. The [Loot Scanner](loot-scanner.md) reuses the demand
model; quest demand rules live in [quests](quests.md); prices in
[data layer](data-layer.md#prices-history-and-freshness).

## Hideout and item demand

[HideoutList](../src/features/hideout/components/HideoutList.tsx) derives the next
upgrade from the active profile's station levels. Display order lives in
[stationOrder.ts](../src/lib/cfg/stationOrder.ts). Rules code references stations
through `STATION_IDS` in [static-stations.ts](../src/lib/data/static-stations.ts),
never inlined IDs or slug matching. Edition starting levels are applied through
setup/store actions ([user state](user-state.md)).

[station-model](../src/features/hideout/station-model.ts) owns the pure upgrade status
(`ready`/`missing`/`illegal`), default viewed level and reverse dependencies, shared by
[StationCard](../src/features/hideout/components/StationCard.tsx) and the
[station page](../src/features/hideout/details/StationDetailsPage.tsx). Both change saved
levels only through [useStationLevelChange](../src/features/hideout/useStationLevelChange.ts),
whose `adjustItems` flag (default on) moves the level's items out of or back into
inventory. The station page's viewed level is local: browsing never changes the saved
level. [station-details-model](../src/features/hideout/details/station-details-model.ts)
derives per-level state and remaining cost (missing units × cheaper of flea and trader).
Station crafts and power panels share the route mode and station through
[StationDetailsContext](../src/features/hideout/details/StationDetailsContext.tsx)
so they use the same station-scoped [recipe graph](profits.md).

[item-pooling.ts](../src/lib/utils/item-pooling.ts) aggregates stable requirement IDs and
item IDs across remaining levels or just the next level. Hidden stations and individually
completed requirements affect demand. [station-goals.ts](../src/lib/utils/station-goals.ts)
caps each station's counted levels (unset means max, 0 means ignore) and raises a goal to
cover unbuilt prerequisites of other goal levels. Goals cap the Hideout FiR pool, the Items
checklist and stats (unless Ignore Station Goals is on) and Inventory/Loot Scanner demand;
item and station detail pages are not capped. [item-needs.ts](../src/lib/utils/item-needs.ts)
computes outstanding counts against inventory.

Invariants:

- A missing item record stays an explicit unresolved requirement. It cannot enable an
  upgrade or discard an ID-based refund.
- [ItemsList](../src/features/items/components/ItemsList.tsx) combines hideout requirements
  with [quest demand](quests.md), keeping each source's total and FiR counts before filtering.
  Any-of groups never double-count their alternatives as individual requirements.
- Quest-only pickup items are display-only: they never enter inventory, search, Quick Add,
  pricing or generic item details. Quest rewards are informational, not demand.
- The shared [item demand model](../src/features/items/demand/item-demand-model.ts) is the one
  source for "what is still needed" in Inventory, the Loot Scanner and Do I Need It.

## Items checklist

[ItemsControls](../src/features/items/components/ItemsControls.tsx) wires the
[filter kit](architecture.md#shared-ui-vocabulary-and-entity-links) to existing preferences.
Sorting is page-local and defaults to descending Individual Value: the higher of the usable
flea price and best trader sell value (flea-banned items use trader value; items with neither
sort last both ways). Quantity sorts on outstanding demand after inventory, with FiR demand as
a secondary key; Total Value multiplies individual value by all outstanding units. Default
restores the legacy quest-priority order. Any-of groups never get an invented value.
Categories are the broad [item groups](../src/lib/data/item-groups.ts) shared with the Loot
Scanner, with Jewelry split out as Valuables.

[Checklist references](../src/server/queries/checklist-references.ts) keep eligible IDs beyond
the preview for inventory counts without expanding item or price reads.
Grouped quests use the [global drawer](../src/features/quests/GlobalQuestDrawer.tsx) so opening a single quest preserves filters and scroll without requesting the workspace index.

[Checklist search](../src/features/items/checklist-search.ts) is local and not persisted. It
matches all terms against name, short name and normalized name, and also searches every
referenced standard item in the selected source regardless of other filters; those hits
appear under **Outside current filters** as links without adding demand. It uses the route's
item index, never a catalog request.

## Global search and Quick Add

[SearchPalette](../src/features/search/SearchPalette.tsx) (nav button or Ctrl/Cmd+K) searches
items and quests in the [compact manifest](data-layer.md#compact-search-manifest) plus the
bundled station list, with no network requests while typing. The
[search model](../src/features/search/search-model.ts) ranks exact name/short-name matches
before prefixes, ties alphabetical. A leading `i:`, `q:` or `h:` becomes a single kind chip.
Items open the item dialog; quests navigate to `/quests/[questId]`. Search state is
nav-owned, resets on mode change and is never persisted.

Quick Add uses [useItemSearchController](../src/features/items/useItemSearchController.ts) on
the same manifest. [QuickAddModal](../src/features/quick-add/QuickAddModal.tsx) keeps draft
rows locally and commits only through inventory store actions;
[useUIStore](../src/lib/stores/useUIStore.ts) holds its open state and pending items.

## Inventory

[Inventory](../src/features/items/inventory/InventoryClientPage.tsx) is client-only. It lists
every nonzero `itemCounts` balance (negatives marked) with names from the search manifest;
IDs missing from the manifest render as explicit unknown rows. Each row shows its hideout,
quest and Kappa uses from the item demand model, with saved counts as the pool. The
[inventory model](../src/features/items/inventory/inventory-model.ts) keeps FiR and non-FiR
allocations separate. Mode-scoped prices rank accepted alternatives and the
[scanner decision model](../src/features/uploader/decision-model.ts) times sales of surplus only. Requirement
metadata comes from the same `/api/page-data/uploader` query as the Loot Scanner; until it
loads rows show no uses, and a failure shows a retry notice, never "not needed". Edits apply
immediately as `addItemCounts` deltas and stop at zero. Zero rows stay visible for the visit. Count
and Unit value sorts use page-local snapshots so edits and price refreshes do not reorder stacks.
[Removal and undo](../src/features/items/inventory/inventory-removal.ts) require the same
profile scope and inventory snapshot. Clearing includes filtered balances, while removing
a stack only subtracts its positive copies. A later inventory edit invalidates undo.
[Stash grid](../src/features/items/inventory/InventoryGrid.tsx) derives footprints from the same
[grid image scale](../src/lib/utils/grid-image.ts) as the scanner. Missing tiles come from the
[filtered checklist](../src/features/items/useChecklistItems.ts). Their totals and per-use counts
share the [same requirements](../src/features/items/checklist-requirements.ts). The specific-item
index already excludes grouped alternatives, so subtracting them would erase unrelated hand-ins.
They never enter saved counts or the supply pool.

## Item details

The item dialog is the destination for every item click.
[GlobalItemDetailModal](../src/features/items/item-detail/GlobalItemDetailModal.tsx) is mounted
once in the root layout; callers open it through `openItemDetail` in
[useUIStore](../src/lib/stores/useUIStore.ts).
[LazyItemDetailModal](../src/features/items/item-detail/LazyItemDetailModal.tsx) downloads the
UI only when opened.

- **History:** the [navigation controller](../src/features/items/item-detail/useItemDetailNavigationController.ts)
  owns same-URL browser history before the lazy UI loads. Each opened item pushes one entry;
  Back visits earlier items, then closes. Close, Escape and overlay dismissal unwind the whole
  sequence. History stores only a session token and position, preserves the framework's state,
  never stores progress or payloads, and stale tokens never reopen items. Route links dismiss
  the dialog without cancelling navigation; mode changes close it and invalidate its in-memory
  summaries. [item-detail-navigation](../src/features/items/item-detail/item-detail-navigation.ts)
  is the tested model.
- **Inventory:** [InventoryEditSession](../src/features/items/item-detail/InventoryEditSession.tsx)
  applies edits immediately through the active profile's inventory action. Reset points belong
  to one item and profile for the open dialog, including Back navigation. A later write to the
  same stack invalidates its reset point so it cannot overwrite newer counts.
- **Recipe breakdowns:** recipe rows call `openRecipeBreakdown`. The
  [breakdown](../src/features/items/item-detail/RecipeBreakdownModal.tsx) is its own history
  entry that swaps the dialog content (dialogs never stack) and evaluates the recipe with the
  [profit engine](profits.md).
- **Data:** the [details controller](../src/features/items/item-detail/useItemDetailsController.ts)
  derives values for both the dialog and the [item page](../src/features/items/item-detail/ItemDetailsPage.tsx);
  the [request controller](../src/features/items/item-detail/useItemDetailRequestController.ts)
  owns mode-aware relations, usage and acquisition queries. Relations and usage load together
  so the [layout model](../src/features/items/item-detail/item-detail-layout.ts) can omit empty
  sections while keeping failed sections accessible. Acquisition and ingredient prices wait
  until a trader or crafting section is shown, including when it opens by default.
  Only complete responses enter the reusable cache; partial payloads show their errors and stay
  retryable. Hideout and Quests tabs report their own errors. Current prices share one
  mode/item cache across lists, profits and details.
- **Item page** `/items/[itemId]` reads identity without mutable trader offers.
  [Local mode](../src/features/items/item-detail/CatalogItemPage.tsx) resolves the ID
  from the browser snapshot. API mode renders identity on the server.
  Profile-dependent status renders after the saved profile
  loads; until then the controller uses the store's initial state so server HTML and hydration agree.
- Item details opt into filtered uses in the [quest index](../src/lib/quests/quest-item-index.ts).
  Count displayed quest rows separately from active demand so checklist filters and completion
  cannot hide an item's quest references. Only active specific-item requirements add demand.
  Any-of groups appear as uses but neither add
  FiR demand to every eligible item nor subtract from that item's own requirements.
  [Quest rows](../src/features/items/item-detail/ItemDetailQuestRequirements.tsx) reuse
  the mode-scoped quest detail cache only when an expanded group exceeds the relation
  preview. Match the objective by ID so other hand-ins and rewards stay out of the group.

## Entity hover previews

[Entity previews](../src/components/entities/entity-preview.tsx) are informational and pass
pointer input through to the page. The [provider](../src/components/ui/hover-preview-provider.tsx)
waits for sustained hover before mounting data observers. Image or data requests must never
block rendering supplied identity information.

- **Items** use supplied data, saved progress and already-cached prices, then load the item's
  unpriced relations through the dialog's relations cache (never recipes or price history).
  Keep for Quests and Keep for Hideout show outstanding totals with each source's FiR, using
  the dialog's demand rules, without subtracting inventory. A flea-banned item shows its best
  trader sell value instead; missing offers, stale prices and level locks never fall back to a
  trader. The [market timing banner](../src/components/entities/market-timing-banner.tsx) flags
  unusual prices. Items checklist rows do not open item cards.
- **Quests** use the manifest for the trader portrait, then after sustained hover fetch the full
  quest through the shared per-quest cache. Keep interactive recovery in the quest details.
- **Stations** show the immediate next upgrade's missing requirements, reusing the station
  detail shortage calculation with FiR reserved only within that upgrade, so later levels and
  checklist filters can't inflate it. Negative balances count as zero owned. Currency and skills
  are untracked; missing records stay unresolved.
- Profit recipe items use the same provider with their recipe-specific card.

## Games

Game routes (`/games/*`) hide the footer and refuse the navbar search. The hub lists each game
with its saved best score. In local mode [game projections](../src/lib/catalog/games.ts)
share the active snapshot with search. Higher or Lower uses the recorded rouble
equivalent of euro offers in trader-only seasons.

- [Higher or Lower](<../src/app/(data)/[mode]/games/higher-lower/page.tsx>) guesses item value
  from one suspended page-data read.
- [Do I Need It?](<../src/app/(data)/[mode]/games/do-i-need-it/page.tsx>) asks about items the
  active profile still needs (the item demand model minus owned inventory) among same-category
  decoys. After setup each visit asks whether to use that progress; it reads no new endpoint.
- [Trader Alibi](<../src/app/(data)/[mode]/games/trader-alibi/page.tsx>) uses
  [clue data](../src/lib/games/trader-alibi-clues.ts) for the core traders and manifest item names.

## Validation

Run the [page query tests](../src/server/queries/page-data-queries.test.ts),
[item detail tests](../src/features/items/item-detail/) and
[quest-item demand tests](../src/lib/quests/quest-item-index.test.ts) as applicable;
[operations](operations.md) gives commands. Verify interactions in the browser, including a
mode switch and partial/missing-data states.
