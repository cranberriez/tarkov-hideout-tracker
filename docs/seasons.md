# Seasons

Owns the unprefixed `/season` pages, the modifier builder and its share links, and
link previews (Open Graph images) for shared builds. The [Battle Pass](battle-pass-configuration.md)
and seasonal [profile activation](user-state.md#seasonal-activation-and-history) are separate.

## Pages and shell

| Route | Entry point |
| --- | --- |
| `/season` | [Overview](../src/app/season/page.tsx): banners, dates, status and detail links |
| `/season/1` | [Season 1](../src/app/season/1/page.tsx) with the [modifier list](../src/features/seasons/modifiers/season-1.ts) |
| `/season/2` | [Season 2](../src/app/season/2/page.tsx) with [previews by source](../src/app/season/2/preview-gallery.ts) and the [modifier list](../src/features/seasons/modifiers/season-2.ts) |
| `/season/2/news` | [Season 2 news](../src/app/season/2/news/page.tsx): official announcements and developer previews with source links, static plus stored entries ([data layer](data-layer.md)) |
| `/season/preview/end-of-the-line` | [End of the Line preview](../src/app/season/preview/end-of-the-line/page.tsx) from [preview data](../src/app/season/preview/end-of-the-line/end-of-the-line-page.json) |

The [End of the Line page](../src/app/season/preview/end-of-the-line/page.tsx) selects Season 2
posts flagged `endOfTheLine`. Both pages share the same publication status. Stored posts link
by ID, while [static articles](../src/app/season/2/news/articles.ts) link to dated archive anchors.

The [season layout](../src/app/season/layout.tsx) supplies its own lightweight navbar, and
[HideOnSeasonPages](../src/components/core/HideOnSeasonPages.tsx) skips tracker navigation,
the seasonal banner, game-mode sync, setup and global modals under `/season`. The mobile menu
reuses the [shared tracker menu](../src/components/core/MobileNavMenu.tsx). Shared components
live in [season/components](../src/app/season/components). Old URLs (`/seasons`, `/season-1`,
`/season-2`, `/preview/end-of-the-line`) are permanent redirects in [next.config](../next.config.ts)
and keep their query string, so old build links still work. Modifier data rules live in
[types.ts](../src/features/seasons/modifiers/types.ts).

## Modifier builder and share links

The [ModifierBuilder](../src/app/season/components/ModifierBuilder.tsx) keeps its selection only
in the URL, so the address bar is the share link. The code is `?b=`, a base64url bitmask over the
season's `shareOrder` ([builder.ts](../src/features/seasons/modifiers/builder.ts)).

- `shareOrder` is append-only. Reordering or removing an entry changes the meaning of every link
  already shared.
- Legacy readable `?picks=<id>,<id>` links still load and are rewritten to `?b=`.
- A per-season `localStorage` copy restores the last build when the URL has neither parameter
  (keys in [user state](user-state.md#persistent-owners)). A `?b=` link that differs from a
  non-empty saved build opens as a shared view: edits stay in the URL and never touch the saved
  copy until the player chooses "Save as mine". Nothing is written to player data.
- The screenshot dialog renders a compact sheet from the same selection.

## Link previews

Build links show the build in chat/social previews while the season pages stay prerendered.
[share-preview.ts](../src/features/seasons/share-preview.ts) owns the shared constants.

- Season pages never read `searchParams`; their static metadata points at the generic per-season card.
- A `beforeFiles` rewrite in [next.config](../next.config.ts) sends only known link-preview crawlers
  (search engines deliberately excluded) requesting `/season/N?b=` to the
  [preview HTML route](../src/app/og-share/[season]/route.ts). People never hit a function. That
  response is `private` because it sits behind a User-Agent rewrite of a public URL.
- The [image route](../src/app/og/[season]/[code]/route.tsx) `/og/<season>/<code>?v=<PREVIEW_VERSION>`
  canonicalizes first: non-canonical, oversized or malformed codes and stale versions 308 to the
  canonical or generic (`_`) URL without rendering. Images are served with immutable
  `Cache-Control`, `CDN-Cache-Control` and `Vercel-CDN-Cache-Control`, so each image and format
  renders once. It renders the PNG fully before responding, because a streamed failure would be
  cached for a year. Bump `PREVIEW_VERSION` whenever the
  [card](../src/features/seasons/BuildPreviewCard.tsx) design changes.
- Discordbot gets the 4:3 `&f=tall` card because Discord keeps aspect ratio; others get 1.91:1.
- Icons are bundled WebP converted to PNG with sharp (satori can't decode WebP); `next.config`
  traces them into the `/og/**` function.
- Kill switch: `SEASON_PREVIEWS_DISABLED=true` plus a redeploy skips the bot rewrite, drops the
  image from page metadata and makes both routes 404.
