# Heuristics

*Lessons learned and recurring patterns. Timestamp new entries; expire anything older than 90 days.*

---

## TypeScript / Next.js

| Heuristic | Added |
|-----------|-------|
| Next.js 14 `searchParams` in page props is a `Promise` - must `await` before accessing | 2024-12-09 |
| Use HTML entities (`&larr;` not `<-`) in JSX to avoid parse errors | 2024-12-09 |
| Supabase JS v2 `.order()` does not support `nullsLast` option - use `nullsFirst` or omit | 2024-12-09 |
| Add explicit type assertions for Supabase queries that infer `never` | 2024-12-09 |
| Lazy-initialize OpenAI clients (use getter function) to avoid build-time credential errors | 2024-12-30 |
| When querying Supabase columns, ensure they actually exist in schema - e.g., `genre` was in templates but not stories | 2024-12-30 |

---

## Supabase / Database

| Heuristic | Added |
|-----------|-------|
| Do NOT use Postgres ENUM types - use TEXT with CHECK constraints or app-level validation | 2024-12-09 |
| `shards` table uses INTEGER primary keys, not UUID | 2024-12-09 |
| Use Dollar Quoting (`$$text$$`) in SQL seed files to safely handle apostrophes | 2024-12-09 |
| Use `createAdminClient()` (service role) for server-side profile CRUD - RLS with `auth.uid()` fails in API routes | 2024-12-10 |
| "permission denied for table X" = table-level GRANT issue, not RLS policy issue - run `GRANT SELECT ON tablename TO anon, authenticated` | 2024-12-10 |
| Multiple FKs to same table (e.g. `created_by` + `approved_by` → profiles) require explicit FK hint: `profiles!canon_entities_created_by_fkey` | 2024-12-10 |
| Supabase RLS policies alone aren't enough - roles also need table-level GRANT permissions | 2024-12-10 |
| CANON_STORY_STATUSES in code must match database enum values exactly - check with `SELECT unnest(enum_range(NULL::enum_name))` | 2024-12-10 |
| User data persists across deployments - Supabase is external database, code deploys don't affect stored data | 2024-12-30 |
| Entity status workflow: draft → proposed → canonical (RLS enforces users can only edit their own drafts) | 2024-12-30 |

---

## Vercel / Deployment

| Heuristic | Added |
|-----------|-------|
| NO EDGE RUNTIME in Middleware - Supabase SSR uses WebSockets which crash Edge | 2024-12-09 |
| Auth checks belong in Server Components, not Middleware | 2024-12-09 |
| Vercel deployments only update code - database (Supabase) remains unchanged, user data is preserved | 2024-12-30 |
| Run migrations via Supabase Dashboard or CLI, NOT during Vercel deploy | 2024-12-30 |

---

## UI / Styling

| Heuristic | Added |
|-----------|-------|
| Always show skeleton loaders for async content - writing is emotional, UI must feel responsive | 2024-12-09 |
| Use Gold (`#c9a227`) sparingly - reserved for Canon elements | 2024-12-09 |

---

## Data Flow / Actions

| Heuristic | Added |
|-----------|-------|
| Entity form uses `extended_lore` JSONB for tagline, image_url - not separate columns | 2024-12-30 |
| Player Character schema uses many JSONB columns (`spellcasting`, `inventory`, `senses`, `damage_modifiers`, `feats`, `treasure`, `spell_sources`...) — extend by adding optional fields to interfaces & default constructors so old rows hydrate without migration headaches | 2026-04-25 |
| When extending the character form: keep 5 top-level tabs (Identity / Combat / Spells / Features / Gear) and add new cards inside existing tabs — adding tabs breaks mobile horizontal scroll | 2026-04-25 |
| Story scope (tome/tale/scene) determines if chapters table is used | 2024-12-30 |
| Always verify edit button links have corresponding handler code - edit params need to be read | 2024-12-30 |
| Table name is `story_chapters` NOT `chapters` - always verify `.from()` table names against schema | 2025-01 |
| Entity column name is `type` NOT `entity_type` - verify column names against schema.sql | 2025-01 |

---

## External APIs / Integrations

| Heuristic | Added |
|-----------|-------|
| ElevenLabs JS SDK uses camelCase params (`durationSeconds`) not snake_case (`duration_seconds`) | 2025-04 |
| `Buffer` is not a valid `Response` body in Next.js — wrap with `new Uint8Array(buffer)` | 2025-04 |
| Open5E SRD data is static — use `next: { revalidate: 86400 }` (24h cache) on fetch calls | 2025-04 |
| Open5E v2 endpoints use `key` not `slug` for resource identifiers | 2025-04 |
| dnd5eapi.co uses `index` (kebab-case) for resource IDs, e.g., `fire-bolt`, `chain-mail` | 2025-04 |
| **Open5E v2 silently IGNORES unknown query params** and returns the full list (e.g. `search`, `type__key`, `rarity__key`, `challenge_rating_decimal`). Before adding a filter, verify the count changes with a bogus value. Verified filters are listed at the top of `lib/open5e.ts` | 2026-12 |
| Open5E v2 text search is `name__icontains` — but conditions/classes/weapons/armor ignore even that, so `lib/open5e.ts` filters those locally. Environments and rule bodies aren't filterable server-side either | 2026-12 |
| Open5E v2 creatures return `challenge_rating` as a number (0.25) + `ability_scores`/`modifiers` objects + a single `actions[]` split by `action_type`. Use `formatCr()` for display and before `crToXp()` | 2026-12 |
| Open5E v1 `/search/` is gone (404); dnd5eapi `/rule-sections` is gone (folded into `/rules`) | 2026-12 |
| Use `fields=a,b,c` + `limit≤1000` on Open5E to pull whole SRD lists cheaply (e.g. 325 SRD creatures) for local filtering | 2026-12 |
| Curated SRD helpers live under `/api/srd/*` (rules, encounter, treasure, character); `/api/open5e` + `/api/dnd5e` stay raw proxies. Pure math in `lib/dnd-rules/`, fetch+compose in `lib/srd/` | 2026-12 |
| AI SDK v7 tools: `tool({ description, inputSchema: z.object(...), execute })` + `stopWhen: isStepCount(n)` on generateText/streamText (default is 1 step = no answer after a tool call). Reuse `srdTools` from `lib/srd/ai-tools.ts` for rules grounding | 2026-12 |
| Dead/retired vendors (Dec 2026): Ready Player Me, Hume EVI, Inworld Character Studio, Open5E v1 search. Owlbear Rodeo extensions may not use generative AI | 2026-12 |
| `quests.metadata` and `quest_sessions.metadata` are PLAYER-READABLE. Never store DM-only content (scripts, branch text, secrets) there; use DM-only RLS tables (e.g. `quest_ink_*`) or the `get_quest_dm_secrets` pattern | 2026-12 |
| `quest_participants` was dropped in the 2026-05 quest unification (the dead `/api/quests/narrate` route that used it was deleted 2026-12-20). The live AI DM is `lib/actions/ai-dm.ts` | 2026-12 |
| `export const dynamic = 'force-dynamic'` forces EVERY fetch on the page to no-store, silently overriding `next: { revalidate }`. Don't use it just because a page reads searchParams (that's already dynamic) | 2026-12 |
| Public canon reads go through `lib/data/canon.ts` (`unstable_cache`, tag `CANON_TAG`, cookie-less `createPublicClient()`, no `embedding` column). Admin canon writes call `revalidateTag(CANON_TAG, { expire: 0 })`; Next 16 requires the 2-arg form | 2026-12 |
| All ElevenLabs/paid API routes MUST require auth to prevent cost abuse | 2025-04 |
| **Usage tracking:** never construct `new OpenAI(...)` or import `openai` from `@ai-sdk/openai` directly — use `openaiClient(feature)` / `openaiModel(feature, id)` / `trackedOpenAIFetch(feature)` from `lib/usage/openai.ts` so calls appear on `/admin/usage`. Other paid vendors log via `recordUsage()` (`lib/usage/record.ts`); prices live in `lib/usage/pricing.ts` | 2026-12 |
| Chat Completions streams only report token usage with `stream_options: { include_usage: true }`; AI SDK (Responses API) streams include it automatically | 2026-12 |
| Combat tracker is stateless server-side — client passes full `combat_state` each request | 2025-04 |
| `DndCondition` type does NOT include 'exhaustion' — it's tracked via `CharacterStatus.exhaustion_level` | 2025-04 |
| All AI endpoints (analyze, refine, voice) MUST have auth checks to prevent OpenAI cost abuse | 2025-01 |
| Mutation actions need ownership checks: fetch resource → verify author_id/user_id === user.id | 2025-01 |
| `deleteStory` must cascade-delete all related tables (chapters, comments, revisions, collaborators, sessions, reviews) | 2025-01 |
| `useSearchParams()` must be wrapped in a `<Suspense>` boundary (Next.js App Router requirement) | 2025-01 |
| Never send embedding arrays (1536 floats) to the browser - convert to boolean flags | 2025-01 |
| Use `createAdminClient()` when admin pages need to read other users' RLS-protected data | 2025-01 |
| Admin pages that approve/reject must `revalidatePath` on public-facing pages (/stories, /explore) | 2025-01 |
| Hardcoded tokens in scripts must use env vars ($SUPABASE_MANAGEMENT_TOKEN) even if gitignored | 2025-01 |
| `dangerouslySetInnerHTML` must always escape user content before applying formatting | 2025-01 |

---

## Quest System (post-Unification, 2026-05)

| Heuristic | Added |
|-----------|-------|
| The Everloop is **quest-only** at the UI layer. Do NOT add Campaign-named routes or surfaces. | 2026-05 |
| Quest tables are named `quests`, `quest_players`, `quest_scenes`, `quest_sessions`, `quest_messages`, `quest_dice_rolls`, `quest_npcs` (rename applied in `20260522000000_quest_rename.sql`). FK columns were renamed `campaign_id` → `quest_id`. Never use `campaign*` names in queries (TS params named `campaignId` are legacy naming only). | 2026-10 |
| Never name server actions with a `use` prefix (`useIdol`, `useTemplate`) — ESLint treats them as React hooks. Use `spend*`/`apply*`/`expend*` (renamed: `useIdol`→`spendIdol`, `useTemplate`→`applyTemplate`, `useSpellSlot`/`useFeature`/`useAmmo`→`expend*`). | 2026-10 |
| RLS is row-level only — DM-only columns (`dm_notes`, `secrets`, `secret_info`) are readable by any player who can see the row. Put secrets in separate DM-only tables/views. | 2026-10 |
| D&D rules live in `lib/dnd-rules/` (actions, conditions, combat, rest, spellcasting, encounters, scene-templates). Import from `@/lib/dnd-rules` — do not redefine constants in components. | 2026-05 |
| Quest printable HTML: `GET /api/quests/[id]/print` (add `?print=1` to auto-open print dialog). Backed by `lib/quest-print.ts`. | 2026-05 |
| Quest scene map generation: `POST /api/quests/[id]/map` with `{ sceneId, prompt?, style? }`. Only the quest's `dm_id` can call it. | 2026-05 |
| `/campaigns*` redirects to `/quests*` via `next.config.mjs`. Do not relink to `/campaigns` anywhere. | 2026-05 |
| PDF source material for rules assimilation is in `docs/DandDcontext/extracted/` (text dumps via `pdftotext -layout`). Re-run extraction with `pdftotext -layout docs/DandDcontext/*.pdf docs/DandDcontext/extracted/`. | 2026-05 |
| **Live-Play mechanics** (Bell Sequence, Sound Meter, Redirect Die, NPC reset, escalation failures, NPC presentations, scene callbacks, hidden mechanics) live in JSONB — quest-level at `quests.metadata.liveplay` (typed by `LivePlayConfig`) and scene-level at `quest_scenes.metadata.live_play` (typed by `SceneLivePlay`). Do NOT add new columns for these — keep them in metadata so they can evolve per quest. | 2026-06 |
| Scene callbacks reference scenes by their `metadata.slug`, not UUID, so they survive a delete-then-insert reseed. Always set `metadata.slug` on a scene when you intend to reference it from another scene. | 2026-06 |
| When syncing a quest to an updated source PDF, prefer full DELETE + INSERT of `quest_scenes` over UPSERT-by-title — old scenes that no longer match get orphaned otherwise. Only safe if no live sessions reference the quest yet. | 2026-06 |
| `QuestSceneInsert` / `QuestSceneUpdate` accept a `metadata?: Json` field — use this to thread arbitrary scene metadata (e.g. `live_play`) through `createScene` / `updateScene` without changing server actions. | 2026-06 |
| **Session Media** (mic, camera, audio, sound library) lives in `lib/media/` as browser hooks (`useAudioPlayer`, `useMicSoundMeter`, `useCameraCapture`). Scene-level config persists at `quest_scenes.metadata.media` (typed by `SceneMediaConfig`). Soundboard builder UI uses textarea format `Label \| url \| icon` per line — parser builds structured `sfx_buttons[]`. | 2026-06 |
| Session image captures upload through `/api/sessions/captures` (DM-only, service role) into the `session-captures` bucket. Never give the browser direct write access to the bucket; storage policy is public-read only. | 2026-06 |
| Freesound search route returns 503 `{ error, hint }` when `FREESOUND_API_KEY` missing — graceful degradation. Catalog ambience/SFX in `lib/media/sound-libraries.ts` point at `/audio/library/*.mp3` (redirected to the `site-assets` Storage bucket); CC0/Pixabay files are user drop-ins, not committed to the repo. | 2026-06 |
| Camera/mic require a user gesture — never auto-start either on page load. SessionMediaPanel surfaces an "auto-arm" banner when scene wants the sound meter armed but the user hasn't clicked Mic yet. | 2026-06 |
| **Dev container:** never use floating OS tags like `devcontainers/base:ubuntu` — it silently jumped to Ubuntu 26.04 and broke the Codespace build (error 1302 → Alpine recovery container with no Node). Use a pinned Node image (`typescript-node:24-bookworm`). Docker-in-Docker is intentionally omitted; nothing in the repo needs local Docker (migrations use the Supabase Management API). | 2026-10 |
| **Static media is NOT in `public/`.** Maps, 3D terrain (`.glb`), audio, covers, game art and book PDFs live in the public Supabase Storage bucket `site-assets` with the old `public/` paths as keys. Reference them with `assetUrl('/Maps/x.png')` from `lib/assets.ts`; `next.config.mjs` 308-redirects legacy `/Maps/*`-style URLs. Upload new large media to the bucket (service role) instead of committing it. Keys cannot contain emoji. | 2026-10 |
| Supabase Storage on this project rejects objects > 50 MB. Shrink `.glb` files with `npx @gltf-transform/cli meshopt in.glb out.glb` (drei `useGLTF` decodes meshopt by default). | 2026-10 |
| Gemini image model IDs live in `lib/ai/models.ts` (`GEMINI_IMAGE_MODELS` / `GEMINI_IMAGEN_MODELS` env overrides). Check what the key can reach with `GET /api/admin/gemini-models` before changing defaults. | 2026-10 |
| Large component convention: keep the original file as a thin entry/orchestrator with unchanged exports and put pieces in a sibling `<name>-parts/` folder (see `character-forge-parts/`, `everloop-map-parts/`, `monster-quest-wizard-parts/`). | 2026-10 |
| **Supabase connection:** `.env.local` is generated by `npm run env:sync` (scripts/sync-env.mjs) from the Vercel `everloop-live` production env using the `VERCEL_TOKEN` Codespaces secret; it runs on every Codespace start (`postStartCommand`). Never hand-edit or commit it. `SUPABASE_ACCESS_TOKEN` (Management API — migrations, raw SQL, type gen) is stored in Vercel's **development** target only (never production runtime) and as a repo Codespaces secret; env:sync restores it. The service-role key cannot run DDL — use `npm run db:migrate -- <file.sql>`. | 2026-10 |
| **Missions saves hold the puzzle seed** — `mission_saves` has no user RLS policies or grants; read/write only through `lib/missions/saves.ts` (service role) after an auth check. Never send `MissionSave` to the browser; send `buildView(save)`. | 2026-12 |
| Missions content must pass `npx vitest run tests/unit/missions-content.test.ts` (static validation + autoplay of every playable arc). Keyed puzzles need clues with `keyFor`/`part` + `{{hint}}`, granted earlier and listed in the mission's `requires`. | 2026-12 |
| Missions media routes (`/api/missions/*`) build prompts from content keys only — never accept prompt or TTS text from the client. Assets are cached for all players in `mission_media` + the `mission-media` bucket. | 2026-12 |
| Open5E SRD stat blocks are tuned for parties and `damage_bonus` is often null; Missions combat must go through `scaleCreature()` (engine) after `loadCreature()`. | 2026-12 |
| WebGL textures from `site-assets`: load via same-origin `/_next/image?url=<assetUrl>&w=2048&q=75` (lighter WebP, no canvas tainting); `w`/`q` must be in Next's default `deviceSizes`/`qualities` (only `75` allowed). Always keep a static `next/image` fallback for no-WebGL2 / `prefers-reduced-motion` (see `components/drift-vista.tsx`). | 2026-12 |
| **World map (`/map`)** is an OpenSeadragon deep-zoom viewer. Imagery = DZI WebP pyramids in `site-assets/map-tiles/<WORLD_MAP_TILE_VERSION>/` built by `npm run map:build` (Gemini 4K upscale → territory-clipped tiles). Re-tile after changing territories/masks and bump the version in `lib/world-map/config.ts` | 2026-12 |
| World-map region charts are clipped to their `territory` polygons — every charted label must sit inside its region's territory (`tests/unit/world-map-places.test.ts` enforces it). Regional label x/z % map to world px via `regionPercentToWorld` | 2026-12 |
| World-map LOD: every `PLACE_TIER_MIN_ZOOM` threshold must be ≤ the region focus zoom (`regionFocusZoom`, floored at `REGION_FOCUS_MIN_ZOOM`) so focusing a region shows ALL its places; a unit test checks phone/laptop/desktop/ultra-wide. Earlier thresholds (4.6×/6.5×) hid ~70% of places at region view | 2026-12 |
| OSD's WebGL drawer renders semi-transparent tile edges as blocky white steps — the world map pins `drawer: 'canvas'` + `subPixelRoundingForTransparency: ALWAYS` (fixes tile hairlines) | 2026-12 |
| Gemini image models upscale faithfully only if the input is padded to an exact supported aspect ratio (`imageConfig.aspectRatio`) — otherwise they crop/stretch. The map pipeline checks alignment and rejects drift > 1.1% | 2026-12 |
| Every regional-directory location (`WORLD_LOCATIONS`) must have a static label in `lib/data/map-labels.ts` (unit test enforces it). Only canon entities of type `location` are pinned (`MAP_ENTITY_TYPES` in `lib/world-map/entity-pins.ts`) — never characters, monsters, factions, artifacts or concepts. 11 locations were auto-placed on 2026-12-19 (`metadata.map_placement = "auto-balanced"`). Unplaced ones still get hashed fake coords on regional pages and stay uncharted on the world map until placed in Map Maker | 2026-12 |
| Missions (`lib/missions/geo.ts`) reads `REGION_MAP_LABELS` but prefers its own `EXTRA_PLACES` positions — its puzzles reveal the *nearest* places, so moving map labels can make a Shard arc unwinnable. Run `npx vitest run tests/unit/missions-content.test.ts` after editing `map-labels.ts` | 2026-12 |
| This Codespace SIGTERMs heavy processes (full `tsc`, long Node jobs, dev server + Chromium). Run long jobs one layer at a time with retries; `setsid` dev servers outlive `stop_bash` — kill them by PID | 2026-12 |
