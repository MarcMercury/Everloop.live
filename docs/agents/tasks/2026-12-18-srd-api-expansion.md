# SRD API Expansion — Rules, Quest Building, Character Design

*Created: 2026-12-18*

## Goal

Review [dnd5eapi.co](https://www.dnd5eapi.co/) and [Open5E](https://open5e.com/) and establish APIs that help with rules lookups, quest/encounter building, gameplay, and character design.

## Review Findings (pre-existing bugs)

The 2025-04 integration (`api-integrations-2025-04.md`) had drifted from the live APIs:

- **Open5E v2 ignores unknown params silently.** `search`, `challenge_rating_decimal`, `type__key`, `rarity__key`, `category__key` were all no-ops. The library monster/spell/magic-item search did nothing, and the quest **encounter builder search always returned the same first 20 creatures**.
- **Stale response types.** Creatures now expose `challenge_rating`, `ability_scores`, `modifiers`, `traits`, and one `actions[]` with `action_type`. Spells expose `desc`, `concentration`, `range_text`, `verbal/somatic/material`. As a result, monster pages showed blank CR and ability scores, and the encounter builder showed CR "?" with a DEX mod of 0.
- Open5E v1 `/search/` returns 404, and dnd5eapi `/rule-sections` returns 404.

## What Was Built

### Fixed / extended clients
- `lib/open5e.ts` was rewritten against verified v2 filters and shapes. It adds a `scope` option (`srd`, `srd-2014`, `srd-2024`, `all`, or doc keys), rules, rulesets, environments, projected summary lists, and a v2 fan-out `globalSearch`.
- `lib/dnd5e-api.ts` adds races, subraces, backgrounds, feats, ability scores, languages, alignments, multiclassing, starting equipment, spell/monster filters, and `Dnd5eNotFoundError`.
- `/api/open5e` and `/api/dnd5e` expose the new types and filters. `/api/dnd5e` is now a handler table with kebab-case index validation.

### New curated endpoints (`/api/srd/*`, public, free upstreams)
| Route | Purpose |
|-------|---------|
| `GET /api/srd/rules?q=…` / `?key=…` | Full-text search over SRD 5.1 + 5.2 rules **and** conditions, with stemming and excerpts |
| `GET /api/srd/encounter?levels=3,3,4,5&difficulty=hard&environment=swamp&type=undead` | Generates solo, pair, leader+minions, and horde encounters that land in the XP band. Tags each monster with an Everloop origin archetype and returns the Core Monster Principle lore prompts |
| `GET /api/srd/treasure?level=5&count=3` | Level-tiered magic item picks (common→legendary) from Open5E |
| `GET /api/srd/character` / `?class=&level=&race=&subrace=&background=` | Catalog, or a normalized build bundle: hit dice, saves, skill choices, starting gear, multiclass prerequisites, per-level progression with spell slots, racial traits, and the background feature and personality tables |

### Pure logic (unit-tested in `tests/unit/srd-tools.test.ts`)
- `lib/dnd-rules/encounter-generator.ts`, `treasure.ts`, `rules-search.ts`
- `lib/srd/choices.ts` flattens dnd5eapi "Choice" objects
- `formatCr()` was added to `lib/dnd-rules/encounters.ts`. `crToXp()` now accepts numeric CRs.

## Decisions
- Encounter and treasure default to `scope=srd-2014` to match the dnd5eapi 2014 data and `lib/data`. Pass `scope=all` to include third-party OGL bestiaries.
- Everloop origin mapping (`pure_drift` / `corrupted_reality` / `echo_construct`) is a DM guide per domain.md. Humanoids map to `null` because they are mortal foes, not Monsters.
- Treasure tier weights and gp bands are Everloop pacing guidance, not a DMG table. Neither API ships the rarity/value table.
- Rules search uses soft matching (coverage-weighted). Strict AND broke natural questions like "how does grappling work".

## Pitfalls
- Always confirm an Open5E filter by checking that the result `count` changes for a bogus value.
- Library pages are behind auth (307 in dev), so field correctness was verified by calling the client directly.

## Phase 2 — Follow-ups (done)
- **AI rules grounding:** `lib/srd/ai-tools.ts` exports `srdTools` (`lookup_rule`, `lookup_spell`) + `SRD_TOOLS_PROMPT`. These are wired into the Celestial Advisor (`streamText`, `stopWhen: isStepCount(3)`). *Correction:* `/api/quests/narrate` is dead legacy (it queries the dropped `quest_participants` table and has no UI caller), so those edits were reverted. The live AI DM is `lib/actions/ai-dm.ts`. A live test showed the model calling both tools and answering correctly ("grappled + Misty Step").
- **Suggest encounter:** `components/quests/encounter-suggester.tsx` in the quest Encounter Builder. It offers difficulty, terrain, and a "Drift-spawn only" toggle (defaults on when `fray_intensity > 0.6`). "Use this" loads the suggestion into the builder. It also shows the Core Monster Principle prompts.
- **Player Deck SRD panel:** `components/player-deck/srd-reference-panel.tsx` is a collapsible, lazy-loaded panel on the forge's class and race steps. It shows multiclass prerequisites, starting gear, the progression/slot table, and full trait text. Canon-only races/subraces show "Everloop canon only". The panel never writes to the character.
- **Licence attribution:** `components/library/content-attribution.tsx` carries the official SRD 5.1/5.2 CC-BY-4.0 notices. It shows per-entry source on monster and spell detail pages, a general notice on the monster/spell/magic-item lists, and flags third-party Open5E documents as non-canon OGC.
- **2024 SRD:** `/api/dnd5e?edition=2024&type=<resource>[&index=]` is an allowlisted passthrough (`DND_2024_RESOURCES`): species, subspecies, weapon mastery, poisons, and others.

## External API Landscape Review (verified 2026-12-18)
| Area | Use / keep | Avoid / blocked |
|------|-----------|-----------------|
| Tabletop data | Open5E v2 + dnd5eapi (both free; 2024 SRD is CC-BY-4.0, needs attribution). Kanka API for optional campaign import | World Anvil (commercial use needs authorization; dev access gated). donjon / Fantasy Name Generators have no API (no scraping) |
| Quest/progression backend | Supabase (already the source of truth). Talo/LootLocker only if cross-platform game clients appear | PlayFab/Beamable/AccelByte duplicate existing infrastructure |
| VTT | Foundry as an opt-in export target (module API or the third-party REST relay) | Owlbear Rodeo's extension policy bans generative-AI content. Roll20 Mods can't make outbound HTTP |
| AI NPCs | Existing OpenAI + ElevenLabs. Convai or the Inworld Runtime only if latency/voice needs outgrow it | **Hume EVI retired Nov 2026**, Inworld Character Studio retired, Character.AI has no public API |
| Portraits/avatars | Existing Gemini/OpenAI images + Meshy. D-ID/Hedra for talking-portrait clips if wanted | **Ready Player Me shut down Jan 2026** |
| Story engines | **inkjs** (MIT, active) for deterministic authored branches, with state persisted in Supabase. LLM structured output (Zod schemas) for generated beats | NovelAI (human-initiated only), Sudowrite/Plottr (no API) |

## Phase 3 — Ink story threads (inkjs 2.4, MIT)
- **Pitfall found:** `quests.metadata` / `quest_sessions.metadata` are player-readable, so ink scripts (every branch + variables = spoilers) must not live there. Migration `20261218_001_quest_ink.sql` adds the DM-only tables `quest_ink_scripts` (source + compiled JSON, ≤100 KB) and `quest_ink_runs` (per-session state + last passage), both under RLS on `quests.dm_id`. **Applied to the linked project on 2026-12-18.** RLS was verified in a forced-rollback transaction: the DM can read/write; another user reads 0 rows and writes are denied; anon is denied. `npm run env:sync` reports the migration if it's pending elsewhere, and the actions return a "run the migration" error until it's applied.
- `lib/quests/ink-runtime.ts`: pure `compileInk` (collects errors/warnings/TODOs via an errorHandler, because `Compile()` throws only a generic message), `stepInk` (load state → choose → continue, with a 200-line runaway-loop guard), and `moodFromTags`. `lib/quests/ink-starter.ts` holds the starter script, kept separate so the client bundle doesn't include the compiler.
- `lib/actions/quest-ink.ts`: `getQuestInk`, `validateQuestInk`, `saveQuestInk` (drafts are saved, compiled JSON only when valid), `getSessionInk`, `advanceSessionInk`, `resetSessionInk`. Each advance posts to `quest_messages` (chosen path → passage → "Paths ahead", optional) and applies `# mood:<SceneMood>` to the active scene. Editing the script marks in-flight runs stale (restart required).
- UI: a DM panel "Story Thread" tab (`components/quests/ink-story-panel.tsx`) with a full-screen script editor, Check/Save, choices, restart, and a "show choices to players" toggle.
- AI Co-DM: `generateAINarration` appends the current beat via `lib/quests/ink-context.ts`, so improvisation stays on the authored thread without resolving open choices.
- Tests: `tests/unit/ink-runtime.test.ts` (8) and `tests/unit/quest-ink-actions.test.ts` (5). The latter runs the server actions against an in-memory Supabase fake: DM guard, drafts, start → choose → end messages, mood, hidden choices, stale + reset.
- Env note: the shared Codespace ran out of RAM during this session (other sessions + VS Code servers), and the environment SIGTERMed `tsc`/`eslint` (exit 143). Use a smaller-heap subset `tsconfig` or wait for free memory.

## Follow-ups (not done)
- Ink: let players vote on choices from the player view; add ink EXTERNAL functions for dice checks; co-DM access to the ink tables.
- Delete or rebuild the dead `/api/quests/narrate` route.
