# World Map — Google-Maps-style Deep Zoom

*Created: 2026-12-18*

## Goal

Rebuild `/map` into a much more detailed, zoomable world map: zoom from the whole world into each region, show the areas from the individual region maps, and reveal more places as you zoom in.

## What Was Built

### Imagery pipeline — `scripts/build-world-map.mjs` (`npm run map:build -- upscale|tiles|all`)
- **Gemini 4K super-resolution** (`gemini-3-pro-image`) of the world base and all 8 regional charts. Each input is mirror-padded to an exact Gemini aspect ratio and cropped back afterwards. An alignment check then rejects results that drift by more than 1.1%; all 9 layers came back at 0.0–1.0%. The world pass also removes the painted region names, compass and sparkle watermark, since names are now live overlays.
- HD masters live at `site-assets/Maps/hd/<id>.webp` (about 2 MB each).
- **DZI WebP pyramids** at `site-assets/map-tiles/v2/` (about 940 tiles, about 11 MB in total, versus about 70 MB of source PNGs).
- Regional charts are **clipped to their territory polygon** with a soft about 22 world-px edge. They are also faded at the image edges (22% at the top, to hide the oblique horizon/sky), so the charts tile the world like a mosaic.
- The raw Gemini output is cached in `.cache/world-map/` before post-processing, so a crash never re-bills.

### Viewer — `components/world-map/` (OpenSeadragon 6)
- `world-map.tsx` is the orchestrator. The parts are `use-world-viewer` (OSD lifecycle, tiled layers, per-frame fades, click hit-test, fly-to), `osd-overlay` (React portal pinned to world coordinates), `place-marker`, `region-layers` (names and territory outlines), `map-search`, `map-controls` (zoom, home, layers, legend) and `place-card`.
- **Level of detail:** the world view shows region names and hoverable territories. From zoom 1.7–2.7 the regional charts crossfade in. Cities and key landmarks appear from 2.1, towns and canon locations from 3.2, villages, outposts, ruins and other canon entries from 4.6, and taverns from 6.5.
- Visibility is driven by CSS classes toggled on the root each frame, so zooming causes no React re-renders. A label-collision pass runs when the view settles.
- **Search** covers regions and every known place, including uncharted directory names, with keyboard navigation, fly-to and accent/apostrophe-insensitive ranking.
- **Deep links:** `/map?place=<region:slug>` and `/map?region=<id>`. The URL updates as you select places, and the Share button copies it. Regional pages' "Back to World Map" goes to `/map?region=<id>`.
- The place card shows the description, region, entity art, "Canon entry", "Regional chart" and "Zoom here". The region card shows the Fray, Stability and Shards pulse (when available) and the notable places. On mobile, the card is a bottom sheet and fly-to raises the target above it.
- A minimap navigator appears on desktop.

### Data — `lib/world-map/`
- `config.ts`: world size, per-region overlay placement, territory polygons, LOD thresholds and tile version. It is pure, so the Node pipeline can import it.
- `places.ts`: merges static chart labels, admin Map Maker overrides, canon entities and the regional directory into one `WorldPlace[]`. Unit-tested in `tests/unit/world-map-places.test.ts`.
- `entity-pins.ts`: shared region-assignment and coordinate rules. The regional locations API now uses it too, with behaviour unchanged.
- `server.ts`: three parallel Supabase reads (label overrides, canonical entities, regional state). Each degrades to empty on error.

## Decisions
- **OpenSeadragon + DZI**, not a slippy-map library: the source is one painted world, not geo tiles, so DZI is the simplest fit. Tiles are served straight from the public Storage bucket.
- **Gemini** for detail. The Stability key had 1 credit, and the user chose Gemini.
- **Clip charts to territories** rather than stacking rectangles. Stacked oblique renders (with skies) looked like a patchwork.
- **Canvas drawer** rather than WebGL. WebGL drew blocky white steps on semi-transparent edges, and `subPixelRoundingForTransparency: ALWAYS` removes the tile hairlines.
- Canon entities **without** coordinates are uncharted on the world map: searchable, but not pinned. Phase 2 placed all existing ones. Non-location canon (characters, monsters…) waits for tier 3.

## Pitfalls
- `scripts/` was gitignored wholesale (the other scripts were force-added). This is now `scripts/*` with `!scripts/build-world-map.mjs`.
- The viewer API is published only after the world layer opens. Otherwise OSD's initial home fit undoes deep-link fly-tos.
- The Codespace SIGTERMs heavy processes: full `tsc`, long Node runs and dev server + Chromium. Upscale and tile one layer at a time with retries, and typecheck with a scoped temporary tsconfig.
- `site-assets` serves `cache-control: private, no-cache` for every object (a project-wide Storage setting). Tiles are small, but a CDN cache header would help.

## Phase 2 — Every location placed (2026-12-19)
- **Replicated:** 89 directory locations already positioned via canon entries on the regional maps are now typed static labels in `lib/data/map-labels.ts`, using the directory heading for city, town, village and so on. There are 152 labels across all 8 regions (previously 55, with Deyune, Ashen, Virelay and Glass at 0).
- **Placed:** 7 directory locations with no position, using balanced placement. This greedy farthest-point search on land (blue-dominant water/sky cells rejected via the HD chart) stays inside the territory and below the faded horizon.
- **Canon entries:** 35 canon entries with no position were placed next to the first place their description names (for example, Halrick Vann at Drelmere and Father's Shard at the Bell Tree). Otherwise they were balanced. Anchors are places only; region names are stripped before matching, and region-level entries such as "The Deyune Steppe" are ignored. Coordinates are written to `metadata.map_x/map_z` along with `map_placement: "auto-balanced"`, the same keys Map Maker writes.
- **World map** nudges a label that falls just outside its region's territory back inside with `placeOnWorld` (`clampIntoPolygon`). Six labels on chart edges were affected, because neighbouring charts disagree at borders. Regional pages keep the raw position.
- `pointInPolygon` moved to `lib/world-map/geometry.ts`, as pure geometry shared by the data layer and tests.
- Tests now require that every directory location is charted.
- **Missions coupling:** `lib/missions/geo.ts` merged `REGION_MAP_LABELS` ahead of its hand-placed `EXTRA_PLACES` (96 names, exactly the ones that previously had no label). The new labels moved those places and broke a Deyune arc ("Broken Teeth Site can never be discovered"). The merge order now prefers `EXTRA_PLACES`, restoring Missions' previous geometry. As a result, `/map` uses the Map Maker positions while Missions uses its own for those 96 places.

## Phase 3 — Locations only (2026-12-20)
- User: no characters on the maps, only places. `entityMapRegion` now rejects every non-`location` type, which covers the world map, regional pages and Map Maker. The 31 non-location auto-placements (16 characters, 6 monsters, 4 factions, 4 concepts, 1 artifact) had `map_x/map_z/map_placement` removed from the database. The 11 auto-placed locations stay.

## Phase 4 — Every place visible (2026-12-20)
- Audit: all 159 places are charted. That covers the 151 directory names, 96 Missions places, all canon locations and all but one location description. The exceptions are The Well Site, hidden on purpose since `e219c9b`, and the 8 region entries, shown as region names.
- Cause of "missing" places: the LOD thresholds. Villages appeared at 4.6× and taverns at 6.5×, but region view is about 2.5×, so only 2–7 of 15–26 places per region showed.
- Fix: tiers now appear at 1.5×, 1.75×, 2.0× and 2.2×, and charts fade in between 1.5× and 2.2×. Region focus frames the territory with 6% padding and never goes below 2.3×. Browser check: 159/159 places shown at region view in all 8 regions, and 0 hidden after zooming in.

## Follow-ups
- Canon entities created **from now on** have no coordinates until someone places them in Map Maker. Consider auto-placing on approval with the same rule.
- **`regional_state` table is missing in production.** `supabase/migrations/20250404_world_state.sql` was never applied, so the Fray/Stability pulse on region cards is empty. The regional pages, `/api/world-state` and lore-chat log the same error.
- Optional: Stability 4× Fast Upscale on top of the Gemini masters for even deeper zoom (needs credits).
