# User state

Player data is a protected boundary. Documentation, server-data, and component
refactors must leave persisted keys, fields, store APIs, versions, migrations,
profile isolation, and reset behavior unchanged. Before a feature changes
persistence, inspect the relevant implementation and tests below and explicitly
account for existing users' data.

## Persistent owners

[Quest guide checks](../src/features/quests/workspace/QuestGuide.tsx) are browser notes under `tarkov-guide-v1:`, scoped by mode, season and line. [Raid map access](../src/features/quests/workspace/QuestMapAccess.tsx) stores inaccessible maps separately under `tarkov-raid-access-v1:` by mode and season. Old direct-entry notes cannot establish whether transit is possible. They stay outside character backups and resets. A catalog match can surface a note for review but never grants completion.

The optional [quest log folder](../src/features/quests/import/log-folder-picker.ts) is a device-wide
read handle in IndexedDB `tarkov-quest-logs`, store `folders`, key `logs`. It is excluded from profile
backups and resets. Forgetting it removes the handle without modifying game files or browser permissions.

| Storage key                                     | Owner and scope                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tarkov-hideout-profiles-state`                 | [useUserStore](../src/lib/stores/useUserStore.ts), Zustand persist **v26**; profiles, active profile projection, shared preferences and conversion state                                                                                                                                                |
| `tarkov-hideout-user-state`                     | Previous application's save; read-only fallback through [user-state-storage](../src/lib/stores/user-state-storage.ts), never written or removed by the new user store                                                                                                                                   |
| `tarkov-kappa-checklist-state`                  | [useKappaStore](../src/lib/stores/useKappaStore.ts), Zustand persist **v1**; `completedItemsByMode`, shared `viewMode`, and uploader `ignoreInUploader` (reset with `viewMode`)                                                                                                                         |
| `tarkov-profit-price-overrides-v1:{mode}`       | [useManualPriceOverrides](../src/features/profit-pages/useManualPriceOverrides.ts); independent buy/sell overrides and optional empty-container values                                                                                                                                                  |
| `tarkov-profit-pinned-crafts-v1:{mode}`         | [usePinnedCrafts](../src/features/profit-pages/usePinnedCrafts.ts); independent craft pins                                                                                                                                                                                                              |
| `tarkov-craft-board-v1:{mode}`                  | [StationBoard](../src/features/profit-pages/optimize/StationBoard.tsx); recipe acquisition variants, stable ingredient route choices and custom input costs                                                                                                                                             |
| `tarkov-profit-options-v1:{mode}`               | [useProfitOptions](../src/features/profit-pages/useProfitOptions.ts); options-menu preferences and crafting skill shared by crafts and barters within each mode                                                                                                                                         |
| `tarkov-bitcoin-farm-cards-v1:{mode}`           | [useBitcoinFarmCards](../src/features/hideout/power/useBitcoinFarmCards.ts); installed graphics-card count per profile for the Bitcoin Farm calculator, capped to built slots on read; not in backups or resets                                                                                         |
| `tarkov-market-pinned-items-v1:{mode}`          | [useMarketPins](../src/features/items/market/useMarketPins.ts); pinned item IDs in pin order for the Market page's pinned table; not in backups or resets                                                                                                                                               |
| `tarkov-higher-lower-v1`                        | [useHigherLowerGame](../src/features/games/higher-lower/useHigherLowerGame.ts); `{ bestStreak }` for Higher or Lower, one global value shared by every profile and mode; not in backups or resets                                                                                                       |
| `tarkov-do-i-need-it-v1`                        | [useDoINeedItGame](../src/features/games/do-i-need-it/useDoINeedItGame.ts) via [useBestScore](../src/features/games/useBestScore.ts); `{ best }` streak using your progress, global like Higher or Lower; not in backups or resets                                                                      |
| `tarkov-do-i-need-it-all-v1`                    | [useDoINeedItGame](../src/features/games/do-i-need-it/useDoINeedItGame.ts) via [useBestScore](../src/features/games/useBestScore.ts); `{ best }` streak playing without progress (and before setup); not in backups or resets                                                                           |
| `tarkov-trader-alibi-v1`                        | [useTraderAlibiGame](../src/features/games/trader-alibi/useTraderAlibiGame.ts) via [useBestScore](../src/features/games/useBestScore.ts); `{ best }` score, global; not in backups or resets                                                                                                            |
| `tarkov-fuel-routes-v1:{mode}`                  | [useFuelRouteChoices](../src/features/hideout/power/useFuelRouteChoices.ts); chosen acquisition route key per fuel tank item ID, set in the generator Configure dialog; a stale key leaves the tank unpriced; not in backups or resets                                                                  |
| `tarkov-story-progress-v1:{mode}`               | [useStoryProgress](../src/features/story/useStoryProgress.ts) with [story-progress](../src/features/story/story-progress.ts); target ending, Lightkeeper access answer, decisions by ID and completed steps per chapter; tolerant parsing keeps unknown IDs; not in backups or resets yet               |
| `tarkov-app-preferences-v1`                     | [useAppPreferencesStore](../src/lib/stores/useAppPreferencesStore.ts), Zustand persist **v1**; global `theme`, `hoverCards`, `questSplitView` (defaults to true), `questList` (density, grouping, Essential visibility, sidebar labels, independent quest detail and raid pane sizes, raid layout) and `uploaderIntroSeen`, shared by all profiles; not in backups or any reset; also read by the theme boot script in [app-preferences.ts](../src/lib/cfg/app-preferences.ts) |
| `tarkov-inventory-settings-v1`                 | [Inventory options](../src/features/items/inventory/inventory-options.ts) stores view, sort and display preferences shared across profiles and modes. Excluded from backups and profile resets. |
| `tarkov-battle-pass-ui-preferences-v1`          | [useBattlePassPreferences](../src/features/battle-pass/useBattlePassPreferences.ts); reward-page UI preferences shared across all profiles and modes, including document locations expansion (`showMaps`, default collapsed) and inventory expansion (`documentInventoryExpanded`, default expanded); not in backups or resets |
| `tarkov-battle-pass-route-{seasonId}-v1`       | [useBattlePassPlan](../src/features/battle-pass/useBattlePassPlan.ts) with [saved-route-model](../src/features/battle-pass/lib/saved-route-model.ts); docs-breakdown route settings and the saved plan for one season, shared by every profile and mode; not in backups or resets |
| `tarkov-battle-pass-route-hint-{seasonId}-v1`  | [useBattlePassPlan](../src/features/battle-pass/useBattlePassPlan.ts); signature of the dismissed better-route suggestion for one season's saved plan, device only; not in backups or resets |
| `tarkov-season-picks-{seasonId}-v1`             | [ModifierBuilder](../src/app/season/components/ModifierBuilder.tsx); last selected personal modifier IDs (readable comma-separated IDs, not the compact `?b=` share code) for one season page, restored only when the URL has no `b` or legacy `picks`; never overwritten while viewing a differing shared link unless "Save as mine" is chosen; global, not profile- or mode-scoped; not in backups or resets |
| `tarkov-season-presets-{seasonId}-v1`           | [BuildPresets](../src/app/season/components/BuildPresets.tsx) with [presets](../src/features/seasons/modifiers/presets.ts); `{ version: 1, slots }`, ten named build slots (readable modifier IDs, unknown IDs dropped on read) for one season page; changed only by explicit save, overwrite or delete; loading replaces the saved picks; global, not profile- or mode-scoped; not in backups or resets |
| `tarkov-map-explorer-preferences-v1`            | [useMapExplorerPreferences](../src/features/maps/explorer/useMapExplorerPreferences.ts), Zustand persist **v1**; Maps explorer marker filters, legacy slots, extract labels (default on when absent) and panel/floor/split/art/valuable-loot toggles, shared by every map, profile and mode; not in backups or resets |
| `tarkov-companion-sync-v1` | [useCompanionSyncStore](../src/lib/stores/useCompanionSyncStore.ts), Zustand persist **v2** (v1 `log` dropped); desktop companion pairing (port, token), sync cursor, handled event IDs per profile, queued and review quest events, per-event `feed` (newest first, 300), undo `batches` (50) and unknown-mode count. Latest position, `/v1/status` details and the raw protocol log (last 100 exchanges) are session-only. Account-wide, not in backups, untouched by every reset including Delete ALL data |
| `tarkov-hideout:quest-log-import:seen-files:v1` | [quest-log-import.ts](../src/lib/quests/quest-log-import.ts) and [import controller](../src/features/quests/import/useQuestLogImportController.ts); processed-file metadata, not per-profile storage                                                                                                    |
| `tarkov-active-game-mode` cookie                | [game-mode.ts](../src/lib/game-mode.ts); client preference mirroring the active profile, read only by the [proxy](../src/proxy.ts) to redirect old unprefixed URLs                                                                                                                                       |

Profile key suffixes are `PVP`, `PVE`, `KORD` (Season 1), and `KORD:season-2` (Season 2, UNTAR), not dataset names. Existing Season 1 keys are retained unchanged; later seasonal characters use separate keys. The same scope applies to Kappa completion, story progress, profit options, craft boards, pins, price overrides, fuel routes and installed graphics cards.
Story chapter completion uses the existing mode-scoped progress writer and adds
only active required step IDs after route choices resolve. Its undo receipt is
ephemeral, scoped to the chapter/profile visit, and removes only IDs added by
that action if the chapter's completed steps have not since changed. Stored
choices, unknown IDs, other chapters, keys and the save version are preserved.
The character card's ending selector shares this story progress owner with the
Story Chapters page. Selecting an ending in either place updates both; selecting
it again clears only the target ending for the active mode.
The user/Kappa stores are separate persistent owners; neither owns the profit
keys or import-file metadata. Store definitions are the field inventory; do not
maintain a copied interface in documentation.

## Profiles, hydration, and setup

The battle-pass funding calculator shares the starting TarCoin balance and one-time offer availability across profiles and seasons. Its [settings hook](../src/features/battle-pass/useFundingSettings.ts) merges edits into `tarkov-battle-pass-funding-v1`. The same key stores gathering choices by route profile key (PVP, PVE, or seasonal ID) and document key. It also stores the preferred gathering mode as a route profile key, `"balanced"` to spread gathering across modes, or null for no preference; older saves have none. **Simplest** adds the document types it turns off to every mode's excluded list, keeping each mode's other choices. The maps the player farms are stored as `gatheringMaps`, a list of map names, or null for every map (older saves have none); document types that spawn on none of them are excluded from gathering in every mode, on top of the per-mode choices, without rewriting those choices. Map edits are drafts until applied. Daily headroom is stored as a boolean, off by default. What the plan may buy is stored as `purchases`: `"cash"` (TarCoins with cash and classified with TarCoins), `"tarcoins"` (classified with held or reward TarCoins only) or `"none"`; older saves and unknown values read as `"cash"`. The gathering target is stored as a document count (0 for no gathering); without one, or when it no longer matches a breakpoint, the recommended breakpoint is used. Each edit merges into the latest saved profile settings, including profiles absent from the current route. Older saves and new profiles allow every document by default. A new calculator starts at zero with the offer disabled. Calculating a route spends no inventory and makes no change to the saved balance or offer availability.

The docs-breakdown route settings (destination, rewards mode, all profiles) and the saved plan live in `tarkov-battle-pass-route-{seasonId}-v1`, one key per season shared by every profile, so a new season starts unconfigured. Saving a plan stores its claims (reward ID and claiming profile key, in claim order), the settings and classified preference it was solved with, the gathering target, the document shortfall and the rewards completed at save time. A saved plan never re-solves: each render replays its remaining claims against current progress and inventory, and documents acquired since saving count toward its gathering target. An unknown reward or unavailable claiming profile marks the plan for re-optimizing; it is never cleared automatically. Rewards completed outside the plan and a larger shortfall than at save time are reported as warnings. Reconfiguring edits the settings while the saved plan is kept until it is replaced, cancelled back to, or discarded after confirmation. Funding settings stay in the shared funding key.

The battle-pass UI preference `optimizerEnabled` defaults to false across profiles and seasons, including saves written before it existed. While it is off, the docs-breakdown route optimizer does not run and reward cards show no claiming-profile recommendations. The battle-pass UI preference `showProfileRecommendations` defaults to true and applies only while the optimizer is enabled. It controls the visibility of the route’s claiming-profile labels on reward cards. The battle-pass UI preference `plannedCosts` defaults to false; while it is on and the optimizer has an active route, reward cards show what the route spends on each unclaimed planned reward instead of its configured cost. The battle-pass UI preference `planNeeds` defaults to true and is set to true whenever a plan is saved. While a saved plan replays, it switches the document inventory from the plan-scope needs to what the plan does with each document type for the claiming profile: the documents it gathers, then its need split into owned, owned-classified and bought documents, plus the plan's classified use and purchases; documents the plan does not use read Not planned. The inventory header totals then count the plan's documents on the profiles in view, covered by owned ordinary and classified documents. The selected inventory profile still determines where recording a claim deducts documents.

### Battle pass progress

The [pass selector](../src/features/battle-pass/BattlePassSeason.tsx) stores the last explicit choice in
`tarkov-battle-pass-selected-season-v1` per browser. Opening a shared link does not overwrite that choice or switch characters.

[useBattlePassSave](../src/features/battle-pass/BattlePassSeason.tsx) owns
`tarkov-battle-pass-{seasonId}-v1`, an independent account-wide save for each
season, shared across PVP/PVE/seasonal characters. Season 1 retains the exact
`tarkov-battle-pass-season-1-v1` key. Season 2 uses `tarkov-battle-pass-season-2-v1`. It stores completed tile IDs,
goal tile IDs, retained legacy ordinary-document balances, a classified-document balance,
avoided document types, and document-type swaps (both defaulting to none for older saves).
The inline document inventory edits ordinary counts in the selected PVP/PVE/seasonal
character's existing item inventory without changing the active character. Permanent
profile edits use `addItemCountsForProfile`; seasonal edits use `addItemCountsForSeason`.
The owner keeps the active projection synchronized, preserves other profiles and
does not create missing seasonal characters. Classified balance and collection
choices still live in the shared pass save. UI edits merge changed fields into the
latest save, retaining unknown fields and legacy ordinary balances.
Without a saved plan, individual and bulk claims only record completed reward
IDs; they never change profile item counts or the classified balance. While a
saved plan replays with the optimizer on, claiming opens a confirmation with the
documents each claim should consume
([claim-deduction-model](../src/features/battle-pass/lib/claim-deduction-model.ts)).
Following the game, owned documents of a cost line are consumed and classified
documents fill only what is missing, so entering fewer than the cost sets that
document to zero on the claiming profile. Confirming sets the profile item counts,
then saves the claims, the reduced classified balance and a `claimDeductions`
record per reward (`{ profileKey, documents, classified }`, what was removed) in
one pass-save write. Each write is checked; if any fails, item counts and the pass
save are restored to their prior values and the player is told whether the undo
succeeded. Unchecking a reward with a record adds its documents and classified
documents back the same way and deletes the record; a reward without one is only
unchecked. Claims recorded without deducting drop any older record for that reward.
Records are not exported. The retired `consumeDocs` UI preference stays in saved
preferences but no longer has any effect.
Old balances, document swaps, collection preferences, and unknown IDs remain in their existing saves.
Legacy swaps do not establish a verified reward cost. The viewer uses the existing list-view and
plan-scope preferences. The save synchronizes across tabs and stays independent of progression backups
and Settings resets.

[useBattlePassConfiguration](../src/features/battle-pass/useBattlePassConfiguration.ts)
owns a separate `tarkov-battle-pass-costs-{seasonId}-v1` save with `{ version: 1,
rewards: { [stableRewardId]: [{ key, quantity }] } }`. Rewards with a custom type
count use `{ entries: [{ key, quantity }], typeCount }` instead of the array;
older arrays retain the dataset type count. Counts are whole numbers from 1–10.
Quantities are strings so
partial inputs survive Save. All profiles share each season's configuration;
other seasons, legacy progress and saved type swaps are untouched. Draft edits
stay local until Save, and Cancel confirms before discarding changed drafts.
Use Defaults stores a separate season-scoped `useDefaults` boolean in this save,
defaulting to false. Enabling it confirms only when custom entries or type-count
overrides exist. It selects dataset defaults for display, planning and claims
without changing saved custom records; disabling restores those records exactly.
Setup Costs always edits the custom records; Save selects custom costs, while
Cancel retains the prior source. Other seasons, unknown fields and progress remain untouched.
Save merges edited reward records into the latest value and rejects same-reward
conflicts. Unknown records and fields are preserved. This save uses the existing
cross-tab storage subscription and is outside progression backups and Settings
resets. Validity is derived at read time; only complete, valid scope costs produce
a plan document breakdown. See [Battle Pass document configuration](battle-pass-configuration.md).

### Battle pass export and import

The battle-pass page's utility row exports one season to JSON with
[battle-pass-transfer-model](../src/features/battle-pass/lib/battle-pass-transfer-model.ts):
ordinary document counts for each available profile, completed rewards, goals,
classified balance, avoided documents, cost configuration, route settings and saved plan,
the shared funding settings and the planning toggles (`requestedScope`, `useClassified`,
`optimizerEnabled`, `showProfileRecommendations`). View-only preferences, legacy balances
and document swaps are not exported. Import rejects other kinds, newer versions and other
seasons; it skips unknown rewards and profiles that are not available here (seasonal
characters are never created) and reports them as warnings. Only checked rows are written,
each merged into the latest save with unknown fields kept; rewards this build does not know
stay in completed rewards and custom costs. Document counts use `setOwnedFor`. This is
separate from progression backups and Settings resets.

### Companion sync

[CompanionSyncController](../src/features/sync/CompanionSyncController.tsx) polls the paired Mappinator app (see [sync-model](../src/features/sync/sync-model.ts) and [actions](../src/features/sync/companion-actions.ts)) and writes quest completion only through `applyQuestCompletionChange` on the **active** profile; polling never calls `setGameMode`/`selectSeason` and never touches the user store keys. The one exception is the corner notice for a live raid starting (`loading`): its **Go to map** button, on press only, switches to the raid's profile via `switchToProfile` (never for a KORD season that is not activated) and opens that map unless it is already showing; nothing switches profile or map automatically. The `/sync` connection card shows the same action as a banner while a raid is in progress ([useRaidMapAction](../src/features/sync/useRaidMapAction.ts)). A poll that throws is shown on that card (`syncError`) and retried, never ending polling. The session-only store also keeps a short position trail (newest 20, reset when a raid starts loading) that the Maps explorer draws, plus the latest group member positions (`group`, never persisted). Live completed/failed events whose mode maps (exactly, no PVP fallback) to the active profile apply immediately with an undo record; events for another profile wait in `pending` and apply when that profile becomes active. Events recovered from history go to `review` for explicit Apply/Dismiss on `/sync`. Every quest and raid event becomes one deduped feed entry (accepted and raid events are `info`, never applied); applied entries of one change share a batch, and Undo flips the whole batch. Seasonal events are routed to a season by event time (`getEventSeason` at the event's timestamp). An event stamped in the gap between seasons, or with an unreadable timestamp (judged at poll time), goes to the latest season that had started and always to `review`, never applied live; only an event before any season started counts as unknown mode. Handled event IDs (newest 2000 per profile) make replays idempotent, and the cursor advances only after the batch is stored. Disconnect clears the connection, cursor and queues but keeps handled IDs, the feed and batches (waiting/review entries become dismissed). Undo restores the exact prior completed/failed booleans and is available only while that profile is active.

### Seasonal activation and history

[seasons.ts](../src/lib/cfg/seasons.ts) owns stable IDs, names, colors, season
dates and seasonal crafting rules. Availability begins at the configured start
and ends at the configured end. An unknown start leaves the season unavailable
even when the previous season has ended. Date changes never activate a character
or clear progress.

[User store](../src/lib/stores/useUserStore.ts) keeps additional tasks for
unlisted UNTAR quests in the character's `extraTaskCounts`. Quest reset clears
them and older [backups](../src/features/settings/progress-backup.ts) default
them to zero. [Log fingerprints](../src/lib/quests/quest-log-import.ts) include paired
application log metadata so new session markers trigger another review. Seasonal
fingerprints also include the season ID to isolate characters.

The v26 user-store migration assigns the existing KORD character to `season-1`,
retaining every profile field and the legacy conversion snapshot. Activation
creates a default character only if the available season has no profile, then
selects it. Repeated activation selects the existing character without resetting
it. Selection and all normal progress actions synchronize the active projection
and the matching seasonal profile. Storage failure during activation restores
the previous in-memory state and reports the error.

The primary choices are PVE, PVP and a seasonal character while a season is available.
**View past** replaces them with saved seasonal characters; **View current**
returns to the primary list. Past characters stay editable. A banner on an old
seasonal character offers Activate or Switch while a season is available. Availability
refreshes on focus and periodically while the page remains open.

Season 2 is named **UNTAR** (title "Season 2 UNTAR Control") with a deep blue
identity color distinct from PVE's. Its character
starts with default progress, while shared app preferences remain intact. Profit
filters fall back to existing preferences until edited, but character skill
levels start at zero. No Season 1 character, battlepass or auxiliary key is
removed or copied into Season 2. Uploader receipts remount per seasonal identity.
The storage adapter merges unchanged seasonal fields from newer saved payloads
to preserve characters created in another tab; simultaneous edits to the same
field remain last-writer-wins.

Historical characters retain stable progress IDs, but the server's `pvp-season`
catalog is still the live seasonal dataset. This does not snapshot historical
quest/hideout provider releases. Battlepass/map snapshots are separately owned
by season through [battle-pass-seasons.ts](../src/lib/battle-pass-seasons.ts).

### Character profiles

`PlayerProfileState` and `createDefaultPlayerProfile` in
[useUserStore](../src/lib/stores/useUserStore.ts) define character-scoped progress:
station levels/hidden stations/station goals/completed requirements, inventory, quest state
(including visited objectives and hand-ins), player/prestige level, trader loyalty,
Fence reputation, faction, edition, and setup state. `profiles` stores
PVP/PVE plus a compatibility KORD projection. `seasonalProfiles` stores each
seasonal character under its stable season ID; `selectedSeasonId` determines
which character supplies the KORD projection. The flat active fields are a projection used by
existing consumers; the wrapped setter keeps them synchronized with the active
profile. Shared display and filter preferences live outside the profile shape.
Use existing actions rather than writing one side of that projection directly.

Mode changes save/load the corresponding profile and write the
`tarkov-active-game-mode` cookie. The cookie is only a client preference: the
[proxy](../src/proxy.ts) uses it to send old unprefixed links to the saved mode,
and [ActiveGameModeSync](../src/components/core/ActiveGameModeSync.tsx) repairs it
after hydration from the store's current snapshot. Server rendering never reads it;
mode-scoped pages take their dataset from the URL (see
[architecture](architecture.md#mode-scoped-routes)). Dataset mapping is owned by
[data layer](data-layer.md).

On mode-scoped pages the URL is the source of truth for the rendered dataset, and
[RouteGameModeSync](../src/components/core/RouteGameModeSync.tsx) keeps the active
profile and the URL in step without overwriting progress:

- **The URL's mode changes** (navigation, back button, shared link, first load):
  the active profile follows it through `setGameMode`, the same save/load switch as
  the profile menu. A KORD URL with no seasonal character switches nothing; a banner
  offers to start the current season's character (explicit `activateSeason`) or to
  view the active mode's page instead. In the gap between seasons no season is current,
  so the banner has no activate button and only offers the active mode's page.
- **The active profile changes while the URL stays** (profile menu, setup, quest
  import, another tab's storage event): the page navigates to the same path in the
  new mode. Callers that switch and navigate themselves (the raid notice's map
  button) call `expectCallerModeNavigation` first.

Comparing against the previous route and store values keeps the two directions
from triggering each other. Mode-agnostic pages (Settings, Story, Sync) only use the
active profile; their links target its mode.

The new profile key takes precedence. When it is absent, the storage adapter reads
the old key without changing its bytes. Existing v19–v25 profile saves retain their
profiles, quests, preferences and conversion flags through the existing migration
chain. v24 only drops the removed Kappa/Lightkeeper quest-goal flags from
the top level and each profile. v25 adds empty `stationGoals` to the top level and
each profile (keeping any present) and the shared `itemIgnoreStationGoals` off. Flat saves (including main's v15 schema) become a retained conversion
snapshot with fresh conversion flags, even if a branch-switch test left a newer
version number or stale flags. Mixed saves written by an old build retain their
profile map and offer their flat progress for explicit conversion.

[LegacyProfileConversionDialog](../src/features/profile-conversion/LegacyProfileConversionDialog.tsx)
opens after hydration for an unconverted, undismissed snapshot. Its bounded station
query supplies labels only; loading or missing station metadata does not prevent
copying stable IDs. Conversion copies inventory with separate non-FiR/FiR balances
(including signed balances), station levels, completed hideout requirements,
hidden stations, character levels, traders, faction, edition and setup markers.
It replaces the chosen profile after an overwrite review and leaves other profiles
alone. The destination's "Has data" badge and overwrite review ignore the automatic
level-1 Stash in an otherwise untouched profile. Higher Stash levels, other station
upgrades, saved progress, or an explicitly configured profile still require review.
**Legacy quests are not imported:** completed/failed quests, visited
objectives, hand-ins, pins and history start fresh; ignored quests use
current defaults. Existing new-profile quests are preserved during key relocation.
Save failures restore the prior in-memory profile and show an error without reloading.

Conversion/dismissal flags and the retained snapshot live only in the new key.
Only Skip (or Ignore on the follow-up banner) sets the dismissal flag; outside clicks
do not close the dialog, and Escape/close defers it for the page session while a
banner under the nav offers to reopen it. Settings can reopen conversion after
dismissal or completion. Subsequent changes
made by an old build do not overwrite the new profiles. Global legacy preferences
are not copied from flat saves. The old `v1-` export code remains unsupported because
it contains station levels only, not inventory; use the retained save for migration
and the JSON backup for ongoing backups. See the [storage tests](operations.md#checks).

Check the current `migrate` implementation and
[profile migration tests](../src/lib/stores/useUserStore.profile.test.ts) before
changing defaults or profile fields; adding a field involves more than an interface.

[Setup](../src/features/setup/) edits a local [draft](../src/features/setup/setup-draft.ts)
of mode, edition, station levels and an optional UNTAR hideout modifier.
The modifier is a single choice in the seasonal profile and backup. Older saves default to neither.
Advanced Hideout applies starting levels only on opt-in, so reopening setup preserves subsequent edits. Defective Wall starts at maximum to satisfy dependencies. Stash and Cultist Circle remain edition-controlled. Nothing reaches the store until Save/Complete,
when `completeSetup` writes the chosen profile, marks it set up and makes it active
(including the mode cookie) in one update; closing the dialog discards the draft.
Once any profile has completed setup its edition is inherited, so first-time setup
of another profile opens on Hideout Levels (Back still reaches mode/edition).
Edition bonuses are typed entries in [editionBonuses.ts](../src/lib/cfg/editionBonuses.ts)
(currently station levels: Stash 1/2/3/4/4 for Standard, Left Behind, Prepare for
Escape, Edge of Darkness, and Unheard; Unheard also Cultist Circle 1). Setup and
`initializeDefaults` share one applier, and bonus levels are floors: they raise
lower levels but never lower one, including when switching to a lower edition.
Profiles without an edition get the Standard baseline. The per-profile edition
marker prevents repeated bonus application. Preserve progress-aware handling in
the draft model.

## Player progress backups

Settings uses [PlayerProgressCard](../src/features/settings/PlayerProgressCard.tsx)
and its [controller](../src/features/settings/useProgressBackupController.ts) to
download permanent and all saved seasonal profiles as a versioned JSON file and review imports.
The import dialog starts with a file drop zone, then shows the chosen filename
and profile comparisons; choosing a file also works from the keyboard. The
[backup model](../src/features/settings/progress-backup.ts) validates the complete
file before any write, rejects unknown versions/fields and unsafe values, preserves
signed inventory balances produced by existing consumption actions, and
compares records independently of object key order. Version 2 files may contain any nonempty
selection of PVP/PVE/KORD/KORD:season-2 profiles. KORD always means Season 1
in a backup, regardless of the currently selected character. Version 1 files
remain supported and their KORD entry also targets Season 1. The review lists
season names explicitly, including new archive destinations; IDs stay unchanged.

The explicit [progress allowlist](../src/lib/player-progress.ts) includes inventory,
hideout levels/requirements, completed/failed quests, visited objectives, hand-ins,
history, character levels, traders, Fence reputation, faction, edition and setup
markers. Backups also include mode-specific Kappa completion and Crafting/Hideout
Management skills. They exclude hidden/ignored lists, station goals, pins, filters, display
preferences, craft plans, price overrides, import-file metadata, legacy conversion
archives, active mode and ephemeral UI state. Setup/edition markers travel with
progress to prevent onboarding from applying starting bonuses again.

Imports replace progression only for selected modes, including removing current
records absent from the incoming profile. Default profiles are preselected;
identical profiles are disabled and skipped. Existing progress requires selection
and an overwrite acknowledgment. Expandable comparisons show current/incoming
values and full records with their stable IDs. The
[storage coordinator](../src/features/settings/progress-backup-storage.ts) rejects
stale previews, uses dedicated user/Kappa import actions, preserves active-mode
projection and preferences, merges only skills into profit settings, and restores
previous state if a write fails. The backup envelope is version 2; existing profile storage keys remain in place. The former hideout-only clipboard code is replaced by this
file format; old `v1-` codes are not accepted as full progress backups.

Run `node --test --import jiti/register src/features/settings/progress-backup.test.ts`
for file validation, round trips, defaults, comparisons, mode isolation, reload,
preference preservation and write-failure recovery.

## Reset behavior

The Item Checklist's bottom filter drawer lists active result restrictions with
removable icon chips. **Clear search and filters** in a filtered empty state uses
the existing visibility actions to show all future hideout and quest requirements,
including hidden stations, ignored quests and future FiR needs, without station-goal
caps, source, cheap-price, FiR-only or pinned-only restrictions. Saved hidden/ignored
IDs, station goals, pins, inventory, completion and profile progress remain intact;
threshold/lookahead numbers and display preferences are retained. The existing
`showHidden` and `checklistViewMode` preferences are shared with Hideout, so broadening
them here also changes Hideout visibility. Sort, item size and categorization do not
count as active filters. This adds no persistent field, migration or reset scope.

[StorageResetCard](../src/features/settings/StorageResetCard.tsx) composes store
actions with resets of other owners. Its current behavior is:

| Settings action | Actual scope                                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hideout reset   | Active profile's station levels, hidden stations, station goals, and completed requirements                                                              |
| Item reset      | Active profile's inventory; Kappa completion for **all modes**, retaining Kappa view preference                                                          |
| Quest reset     | Active profile's completed/failed/visited-objective/hand-in/ignored/pinned/history state; removes the shared import seen-files key                       |
| Delete ALL data | Resets the user store, including saved seasonal characters, to defaults, selects PVP and updates its cookie; resets all Kappa completion and its view preference |

Section resets preserve unrelated settings/profiles except the explicitly
all-mode Kappa reset above. Despite its label, Delete ALL data does **not** remove
the separate profit overrides, craft pins, import seen-files key, or app preferences. Do not broaden
that action implicitly. Profit options also remain independent of these resets. The locked craft/barter
route preference defaults to false for older saves, preserves existing options,
and uses the same mode-scoped key without a migration.
The old user-state key remains untouched by every new-app reset, including Delete
ALL data. That action clears the new conversion snapshot/flags along with new
profiles, but the now-present new key prevents silently importing the old key again.
The Crafting and Hideout Management skill options default to zero for older
payloads and are normalized to integers from 0 to 51; existing saved preferences
are retained without changing the storage key.
The Settings usage meter counts the two Zustand payloads,
not every localStorage key.
The top-per-station/trader filter defaults off, its count defaults to 2 and accepts integers
1–5, and ignore-player-level defaults off for older profit-option payloads. They
use the existing mode-scoped profit key and preserve all other saved preferences.
Ignoring player level only changes pricing inputs; it never rewrites profile levels.

## Ephemeral and server state

Site ratings use independent, site-wide cookies `tarkov-feedback-submitted` and
`tarkov-feedback-reshow-at`, with Path=/ and SameSite=Lax (Secure on HTTPS).
They are shared across profiles/modes, outside backups and every progress reset.
The rating action validates `good`/`bad` and ignores repeats while success or a
retry deadline is saved. Success saves `true` and clears the retry date; failure
saves `false` with a timestamp 48 hours ahead. A lost action response writes the
failure cookies in the browser. Cookies last 400 days (subject to browser limits);
return visits renew successful suppression. Closing the result is ephemeral and
does not change these cookies. The widget checks them on focus and schedules the
retry deadline while a page stays open. It never changes player data.
Accepted submissions increment the site-wide PostgreSQL `feedback` singleton's
`good` or `bad` counter before success is saved. No voter identity or per-vote record
is stored. These aggregate totals remain outside player backups and resets; cookies
only suppress browser repeats and cannot guarantee exactly-once voting.

Uploader decisions remain ephemeral. The uploader reads saved item counts to
decide which scanned copies are still needed. Its explicit Kept only/Everything
actions add the scan's FIR/non-FIR quantities through `addItemCounts`. Sends are
tracked per scan in page state, so repeating an action adds nothing and sending
everything after kept items adds only the remainder; a new scan starts fresh.
Unknown FIR quantities block the corresponding send. No schema, storage key,
migration, or reset behavior changes.

[useUIStore](../src/lib/stores/useUIStore.ts) is not persisted. Dialog navigation
and draft inputs are session state. Fetched entities,
prices, and item relations come from route contracts/lazy requests; they do not
belong in the persisted progress store.
The item dialog adds same-URL browser-history entries containing only a session
token and position. Its item summaries stay in memory, are invalidated on mode
changes, and are not restored after a reload. Existing player storage, keys,
migrations and reset actions are unchanged; [items](items.md#item-details) owns
the Back, Forward and dismissal behavior.

Select only the store values needed by a consumer. For grouped selections follow
the existing `useShallow` pattern; put substantial derivation in pure models.
Do not combine a selector cleanup with a persistence redesign.

## Validation

```bash
node --test --import jiti/register src/lib/stores/useUserStore.profile.test.ts src/lib/stores/useKappaStore.test.ts src/lib/stores/quest-workspace-filters.test.ts src/lib/game-mode.test.ts
node --test --import jiti/register src/lib/stores/user-state-storage.test.ts
```

For intentional persistence changes, test representative older payloads, reload,
mode switching, and the exact affected reset action using disposable browser
data. Never clear a contributor's saved progress to make a test pass.

## Craft board persistence

The station board shares the existing array of craft IDs with profit-table pins.
Multiple pins at a station are a routine, not simultaneous jobs. Its separate
mode-scoped board key stores recipe variants, input route keys and custom unit
costs. Existing pins and buy/sell amounts retain their keys, schema and values;
manual sale entries may additionally specify `sellSource` as flea or trader.
Older entries infer flea when accessible, otherwise trader.

Price entries may also carry an optional non-negative `emptyValue` in roubles,
initially consumed only for the two reviewed fuel-can IDs. It is the pre-tax sale price,
shared by all consumers in that profile, and independent of normal buy/sell prices.
The editor saves the entered amount unchanged; calculation consumers estimate and
deduct flea tax. Existing saved numbers are not rewritten.
Older payloads have no deduction or ingredient substitution; zero is an explicit
value. Buy/sell edits and resets preserve it; the fuel card's Empty value reset
removes only that field. Invalid empty values are ignored without dropping valid
buy/sell amounts. The storage key/version, progress backups and section/all-data
reset scopes remain unchanged. Empty values, like other price overrides, are not
part of progression backups or resets.

[useStoredProfitValue](../src/features/profit-pages/useStoredProfitValue.ts)
synchronizes pins and prices between mounted consumers/tabs using external-store
subscriptions. It never writes on mount, avoiding hydration/mode-switch data loss.
Storage failures fall back to memory for the visit. Existing reset scopes are
unchanged; the independent board key is not cleared by profile section resets.
