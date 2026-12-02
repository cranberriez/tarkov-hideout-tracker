# AGENTS.md

Start with the files the task names and their direct imports. Source is
authoritative. No document is required reading: open a doc only when the change
reaches its concern, and then read only the matching section (search its headings
first; don't read a doc end to end).

## Project constraints

- Preserve player data. Before changing persistence, store actions, migrations,
  profile scope or reset behavior, read [user state](docs/user-state.md) and the
  owning store/hook. Never clear saved data as a workaround.
- Preserve stable Tarkov entity and requirement IDs. Keep PVP, PVE and KORD data
  and caches isolated through `GAME_MODE_CONFIG`.
- Validate and normalize provider records at the adapter boundary. Invalid or
  empty required input must not publish a ready release or replace good prices.
- Keep server code out of client imports. Shared layouts do not preload entity
  arrays; pages use named queries and prefer known-ID/batch reads. Queries do not
  import provider services.
- Report missing IDs and partial errors explicitly. Missing data cannot satisfy
  a requirement; profit figures require both recipe graphs.
- `plans/` is ignored by Git, disposable and non-authoritative: don't link it
  from docs or use it as a source.

## Where to look

| Concern | Doc |
| --- | --- |
| Route map, mode-scoped routing, dependency direction, theme roles, shared UI kit | [Architecture](docs/architecture.md) |
| Hideout/station pages, item demand, Items, search, Quick Add, Inventory, item details, hover cards, Games | [Items](docs/items.md) |
| Loot Scanner (`/uploader`) recognition, review and writes | [Loot scanner](docs/loot-scanner.md) |
| Season pages, modifier builder, `?b=` share links, link previews | [Seasons](docs/seasons.md) |
| Providers, domain types, queries/APIs, search, prices, caching | [Data layer](docs/data-layer.md) |
| Saved progress/preferences, profiles, setup, migrations, resets | [User state](docs/user-state.md) |
| Quest availability, demand, workspace, imports, Kappa, story | [Quests](docs/quests.md) |
| Maps, objective markers, projection, overlays | [Maps](docs/maps.md) |
| Recipe costs, acquisition optimization, profits, craft planner | [Profits](docs/profits.md) |
| Battle Pass season data and the document-purchase optimizer | [Configuration](docs/battle-pass-configuration.md), [optimizer](docs/battle-pass-optimizer.md) |
| Setup, env vars, checks, catalog/price operations, diagnostics | [Operations](docs/operations.md) |
| Ingestion CLI details | [db-scripts](db-scripts/README.md) |

## Implementation and validation

Keep deterministic derivation in pure models, workflow/network effects in
controllers, and views focused on rendering and interaction. Reuse existing
utilities and store actions; keep local state local.

Run the checks for the behavior you changed: adjacent tests for logic,
`test:architecture`/`test:contracts` for boundary changes, `test:theme` for
styling, lint/build when relevant. For UI, verify in `pnpm run dev`, including
loading/error states and mode switches. Docs-only changes need
`pnpm run docs:check`. The full list is in [operations](docs/operations.md#checks).
Report failures without resetting data or changing unrelated code to hide them.

## Updating docs

Docs describe contracts and invariants, not features. Update a doc only when a
change alters something a future change could break: a boundary, persistence
rule, data flow, cache/route contract, ID scheme or operational step.

- Put it in the doc that owns the concern (table above). `architecture.md` takes
  only cross-cutting structure: a new route gets one line in the route map, and
  its behavior goes in the owning feature doc.
- Write the rule, its owning file link and a short why. Don't restate what the
  code shows: no UI copy, layouts, timings, styling, button-by-button flows or
  change history (Git has it).
- Prefer editing or replacing an existing sentence to appending a paragraph;
  delete what your change made obsolete.
- A UI-only change usually needs no doc change.

## Commits

- Start every commit subject with `feat:`, `fix:`, `docs:` or `chore:` (tooling,
  refactors, cleanup). Example: `feat: Show picked modifiers as full cards in the
  build screenshot`.
- Never add an AI agent as author or co-author: no `Co-Authored-By` trailers or
  similar attribution lines in commit messages or PR descriptions.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
