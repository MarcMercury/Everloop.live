# Caching pass + Library art (2026-12-20)

## Why
Production check (2026-12-20): 5 users, 0 quest sessions / 0 paid AI calls in 30 days. Real load was public reads.
`canon_entities` PostgREST queries were the top app workload (~100k calls; `select *` + creator join, 15k × 8.7 ms), and every Library view hit Open5E live.

## Changes
- **Library pages:** removed `force-dynamic`. In Next 16 it forces every fetch to `no-store`, which silently overrode the 24h `revalidate` on Open5E/dnd5eapi fetches. List pages stay dynamic (they read searchParams) but their fetches are now cached. Detail pages use `revalidate = 86400`. In dev, a repeat list view went from 3–5 s to ~0.2 s.
- **Archive (`/explore`):** `lib/data/canon.ts` now uses `unstable_cache` (tag `CANON_TAG`, 10 min TTL) with a cookie-less `createPublicClient()` and an explicit column list without `embedding`. `getCanonEntityBySlug` falls back to the session client when the public cache misses (creators' own drafts). Admin canon actions call `revalidateTag(CANON_TAG, { expire: 0 })` next to `revalidatePath('/explore')`. `lib/library-cross-links.ts` (CanonRefs on every SRD detail page) is cached the same way.
- **Dead code:** deleted `app/api/quests/narrate` (it queried the dropped `quest_participants` table).
- **Library art:** 6 generated photoreal images (hero + one per section), stored as WebP in Storage at `site-assets/library/v1/*.webp`. Paths live in `LIBRARY_ART` (`components/library/library-banner.tsx`).
  - Hub: full-bleed hero with a slow Ken Burns drift (`@keyframes library-drift`, motion-safe only) and full-card image tiles.
  - Section pages use `<LibraryBanner>`.
  - Detail pages: 22 more images, one per SRD spell school (`schools/<school>.webp`) and one per creature type (`creatures/<type>.webp`). `spellSchoolArt()` / `creatureTypeArt()` fall back to the section art for unknown third-party keys.

## Pitfalls
- Image cards: an image strip with a fixed aspect leaves gaps when cards in a row differ in height. Fill the whole card with the image (`fill`, `-z-20`) and overlay the text.
- `.next/types` can hold stale validators for deleted routes and break `tsc`. Delete `.next/types` and `.next/dev/types`.
- To screenshot auth-gated pages locally, temporarily add the route to `publicRoutes` in `proxy.ts` and revert it afterwards.

- **Cost tracking:** migration `20261218_002_api_cost_events.sql` was applied on 2026-12-20. A service-role insert and `admin_api_cost_summary` were verified (the test row was removed); anon access is denied. `npm run env:sync` now flags the migration if it's pending.

## Not done
- Replacing art: upload to `library/v2/` and bump `LIBRARY_ART` (files are served with a 1-year cache).
