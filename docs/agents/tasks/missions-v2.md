# Missions v2 — The Eight Fares (solo Shard-hunt RPG)

**Status:** Engine, persistence, AI media and UI shipped. First Shard arc of every region playable; arcs 2–N of each region exist as sealed skeletons (title, hook, pattern, prerequisites) awaiting authored missions.

## Why

The ChatGPT-authored v1 (`app/missions/engine.ts`, Dec 2026) was a 5-node state machine with fixed text, two Shards per region, risk-free combat (Guard blocked 100% of damage) and localStorage saves. The goal: a deep, linear-but-branching fantasy RPG (Elder Scrolls / Baldur's Gate / Elden Ring feel, plus Catan-style resource choices and Avowed-style regional companions) set in the Everloop, where each Shard takes about a day of play.

## Shape of the game

- **8 regions × 1 traveler each.** Canon protagonist per region; the player may swap in a Player Deck character per region (stats mapped from `player_characters`). Travelers are switched only at towns, villages or inns.
- **88 Shards** (`SHARD_COUNTS` in `lib/missions/content/index.ts`: bellroot 12, luminous 10, ashen 11, drowned 12, glass 9, virelay 11, varnhalt 12, deyune 11). Each arc ≈ one in-world day (clock with dawn/day/dusk/night; some missions only happen at certain phases).
- **Arc = mission graph.** Mission kinds: talk (topics gated on clues), search, puzzle, fray (disorienting maze), encounter (combat or parley), journey, claim. Missions `require` other missions, clues, items, flags, phases, other regions' arcs (`{arc}`) or clues from other regions (`{foreignClues}`).
- **Callbacks.** Puzzle keys are carried by clues earned earlier (`clue.keyFor` + `part`); `mission.callback` narrates payoffs of earlier clues. The journal (ledger) is shared by all eight travelers.
- **Enter the map.** Region map image with pan/zoom, fog of war around discovered places, time-of-day tint, traveler token, travel times by distance (night travel slower and dangerous). 3D region flyover from the existing `.glb` terrain models.
- **Nine visual puzzle generators** (`lib/missions/puzzles`): sigil-dial, bell-sequence, map-bearing (triangulate on the real map), light-mirrors, tide-dials, glyph-cipher (Everloop runes), star-weave, shard-mosaic, fray-maze. Deterministic from `(save.seed, missionId, difficulty)`; each has `check` and an oracle `solve`.
- **Combat.** Open5E stat blocks (`lib/missions/creatures.ts`) scaled for a solo traveler (`scaleCreature`), telegraphed intents, guard (halves + advantage), class ability with cooldown, weakness exploits unlocked by clues, parley for people, consumables, flee. Defeat = wake in the start town, keep clues.
- **Endless Resonance.** Every claimed Shard offers an infinite chain of harder layers (`resonancePuzzle`), each paying out an Echo (lore fragment) and small permanent HP.

## Architecture

| Piece | Where |
|---|---|
| Content schema | `lib/missions/types.ts` |
| Content (per region) | `lib/missions/content/<region>.ts` (+ `places.ts` map positions, `echoes.ts`) |
| Engine (pure) | `lib/missions/engine.ts` — `apply(save, action, deps)`, `buildView(save)` |
| Client-safe view types | `lib/missions/view.ts` |
| Validation + autoplay | `lib/missions/validate.ts`, `lib/missions/autoplay.ts` (used by tests) |
| Persistence | `mission_saves` (service-role only — the save holds the puzzle seed) via `lib/missions/saves.ts` |
| Server actions | `lib/actions/missions.ts` (`getMissionState`, `missionAct`, `restartMissions`) |
| AI media (cached globally in `mission_media` + `mission-media` bucket) | `/api/missions/art` (Gemini/OpenAI/Stability), `/voice` (ElevenLabs), `/ask` (OpenAI, NPC free talk), `/ambience` (Freesound CC0 → ElevenLabs fallback), `/sfx` (ElevenLabs), `/shard-model` (Meshy) |
| UI | `app/missions/missions-game.tsx` + `app/missions/parts/*` |

## Decisions

- **Server-authoritative.** The browser never sees the seed or a solution; every mutation goes through `missionAct` and is re-validated by the engine. Saves use optimistic concurrency (`version`).
- **Prompts are built from content keys only** (`artPrompt`, `resolveLine`); clients cannot send prompt text, so the media routes cannot be abused as free generators. All are auth-gated and rate-limited.
- **Content quality is enforced by tests:** `tests/unit/missions-content.test.ts` validates every id/location/requirement/key-clue and *plays every playable arc to the claim* on several seeds.
- **Old v1 localStorage saves are ignored** (different shape, no migration).

## Pitfalls

- Open5E `damage_bonus` is usually null and SRD damage is tuned for parties — always go through `scaleCreature`.
- `map-bearing` hint part *i* belongs to `puzzle.landmarks[i]`; keep landmark order meaningful.
- `getPlaces()` only returns directory locations that have a map position; new locations need coordinates in `lib/data/map-labels.ts` or `content/places.ts`.
- This Codespace kills processes over ~2 GB RAM: type-check with a scoped tsconfig; rely on CI for the full `tsc`/`next build`.

## Next

Author arcs 2+ per region (start with arcs that other regions depend on: `luminous-1` is already required by several), then the Convergence finale once a region's last arc exists.
