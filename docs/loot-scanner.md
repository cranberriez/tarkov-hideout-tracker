# Loot Scanner

Owns the `/uploader` Loot Scanner (beta): screenshot recognition, review, and keep/sell
decisions. Entry point: [UploaderClientPage](../src/features/uploader/UploaderClientPage.tsx).
It is linked from the Items menu (`badge` in [nav-config](../src/components/core/nav-config.ts))
and the [Inventory](items.md#inventory) page.

## Boundaries

- Screenshots and results are ephemeral and screenshot pixels are never uploaded. Saved
  inventory changes only through the explicit send actions in the sort step; nothing else
  is written. Leaving the page, replacing the image or switching profiles discards the review
  and cancels recognition.
- It reuses the active mode's [search manifest](data-layer.md#compact-search-manifest); no
  catalog API or shared-layout preload. Completed scans are not rerun on background catalog
  refreshes, so a refresh can't discard review edits.
- The first-run [tutorial](../src/features/uploader/UploaderIntro.tsx) shows until a scan first
  reaches Sort, which sets the global `uploaderIntroSeen` preference ([user state](user-state.md)).
- Accepts one PNG, JPEG or WebP (20 MB, 24 megapixels) by picker, drop or paste.

## Recognition pipeline

The [controller](../src/features/uploader/useUploaderController.ts) owns decoding, the
recognition lifecycle, cancellation, retries and timeouts.
[image-recognition](../src/features/uploader/image-recognition.ts) lazily loads Tesseract.js
(worker and language data come from the library's CDNs) and feeds the DOM-free
[scan pipeline](../src/features/uploader/scan-pipeline.ts):

1. Sparse-text OCR on an upscaled, inverted screenshot with a blank margin (OCR drops labels
   touching the edge).
2. When enough labels establish regular rows, [label preprocessing](../src/features/uploader/label-preprocessing.ts)
   builds contrast masks and re-reads isolated labels. The row pitch is fitted across
   confident rows, weighted by label count, so a tooltip caption can't halve the lattice.
3. The [matching model](../src/features/uploader/recognition-model.ts) matches short names
   exactly after case, punctuation, accent and Cyrillic look-alike normalization; conflicting
   exact identifications stay ambiguous.
4. The [review model](../src/features/uploader/review-model.ts) builds boxes on a square cell
   lattice; [footprint detection](../src/features/uploader/item-footprints.ts) expands labels to
   multi-cell rectangles from uniform border strokes. Frame-inferred footprints at a cropped edge
   are marked as such; missing interior borders are never invented.
5. [Label suggestions](../src/features/uploader/label-suggestions.ts) score near-miss reads with a
   glyph-aware edit distance and in-game truncation.
6. [Icon matching](../src/features/uploader/icon-matching.ts) compares catalog grid art with the
   screenshot through the same-origin `/item-assets` rewrite in [next.config](../next.config.ts)
   (the asset host sends no CORS headers). Unresolved boxes, and uncovered non-empty cells, are
   compared against every loot item; a read that only spells non-loot names (weapons, parts)
   skips this, because modded weapons don't match catalog art.
7. [Dogtag checks](../src/features/uploader/dogtag.ts) turn player-name labels on dogtag art into
   the generic BEAR/USEC tag. [Found-in-raid detection](../src/features/uploader/found-in-raid.ts)
   matches the FiR badge in footprint corners.

Policy and invariants:

- Reducing manual input is the priority: a box starts assigned whenever evidence favours one
  identity. Junk-box screenshots are the main use, so barter items (manifest `b` flag) rank
  first among same-name candidates.
- Thresholds are calibrated relative scores on stash screenshots, not probabilities; recalibrate
  against fixtures before changing them.
- FiR is set only on strong badge matches. Weak, missing or low-resolution evidence stays
  unknown, never automatically non-FiR.
- Money is excluded from results. Each box starts at quantity one, regardless of stack text.
- [uploader-catalog](../src/features/uploader/uploader-catalog.ts) drops retired items that share
  art and labels with a live one.
- [Scan quality](../src/features/uploader/scan-quality.ts) explains poor scans from existing
  pipeline signals; with no grid and no catalog match it blocks review and offers to clear.
- Not detected: items with no label whose art matches no loot item, and hidden container
  contents. Catalog slot sizes are not stored; sizes come from borders or matched icons.

## Review

[UploaderReview](../src/features/uploader/UploaderReview.tsx) is a full-viewport workspace
(no footer) with three steps sharing one canvas and sidebar
([header](../src/features/uploader/UploaderSidebarHeader.tsx)): classify unknown boxes, add
missed items by catalog search, then sort. Assignment and FiR edits apply to the selection and
are undoable. Unknowns can be skipped or ignored and stay available. A Set found in raid mode
resolves unknown FiR. With any edits or sends, New scan and image replacement ask first.

## Keep/sell decisions

- The [summary model](../src/features/uploader/summary-model.ts) feeds scanned and manual entries
  into the shared [item demand model](../src/features/items/demand/item-demand-model.ts) against
  all remaining hideout/quest demand (future levels and eligible quests; completed, failed,
  ignored or faction-ineligible quests excluded). Saved inventory covers demand first; scanned
  copies are kept only up to what's still missing. Non-FiR copies never satisfy FiR demand;
  unknown-FiR copies are flagged, not sold. Any-of hand-ins restore full accepted-item lists
  (the quest index trims them for display). Kappa demand comes from the
  [Kappa checklist](quests.md#kappa-checklist).
- Requirement metadata comes from [getUploaderSummaryData](../src/server/queries/getUploaderSummaryData.ts);
  both sources must succeed before recommendations appear. Prices come from the mode-scoped
  [batch price hook](../src/features/items/useItemPrices.ts).
- The [decision model](../src/features/uploader/decision-model.ts) sells surplus unless a stable,
  non-stale (≤ 72 h) flea price sits below the market analyzer's 7-day p10 range, in which case it
  holds. Missing or unreliable prices still sell, with the reason stated.
  [useUploaderDecisions](../src/features/uploader/useUploaderDecisions.ts) hands kept units to
  boxes in reading order, then manual additions.
- The [decision view](../src/features/uploader/UploaderDecisionView.tsx) sends Kept only or
  Everything as `addItemCounts` deltas on top of saved counts. Sends are tracked per scan (the
  summary subtracts them so kept copies stay kept); Undo reverses every send from the scan,
  including Kappa items it checked off. Unknown FiR blocks sending.

## Validation

Run the model tests under [src/features/uploader](../src/features/uploader/) (screenshot-corner
fixtures cover FiR badges, artwork and the transfer symbol); [operations](operations.md) lists
commands. Icon matching and dogtag checks have no unit tests, so verify a real screenshot in the
dev server.
