# 2026-12-18 — Admin AI & API Usage dashboard

## Goal
New Admin section that tracks AI/API usage and estimated cost — organized, easy to read, not overly complex.

## What shipped
- **`/admin/usage`** (`app/admin/usage/`) — range toggle (7/30/90 days), 4 headline cards (spend + monthly pace, requests, tokens, failures), daily spend bars, By service, Connections (live status + balances), By feature, Most active users. "Usage" link added to the admin sub-nav.
- **Ledger:** `api_cost_events` table + `admin_api_cost_summary(p_since)` daily rollup + `admin_api_usage_by_user(p_since, p_limit)` (migration `20261218_002_api_cost_events.sql`, applied). Admin-only RLS; RPCs executable by service role only.
- **`lib/usage/`**
  - `pricing.ts` — list prices (OpenAI per-1M tokens by longest model prefix, gpt-image token rates, per-image Gemini/Imagen/Stability, Meshy credits, ElevenLabs credits).
  - `openai.ts` — `trackedOpenAIFetch(feature)`, `openaiClient(feature)`, `openaiModel(feature, modelId)`. Reads `usage` from JSON responses and from SSE streams (tee'd copy) — covers the `openai` SDK, `@ai-sdk/openai` (Responses API), and raw fetch.
  - `record.ts` — `recordUsage()` inserts via service role inside `after()`; never throws.
  - `parse.ts` / `summary.ts` — pure, unit-tested.
  - `report.ts` — dashboard loader + connection checks (Meshy `/v1/balance`, Stability `/v1/user/balance`, ElevenLabs subscription).
- Instrumented every paid call site: all OpenAI clients, `lib/image-gen.ts` (Gemini/Stability, new `feature` option), `lib/meshy.ts` (`createTask`), `lib/elevenlabs.ts` (TTS + SFX), `lib/email.ts` (Resend count).

## Decisions
- Kept `api_usage_events` (rate-limit log) as-is for per-user counts; cost lives in a separate ledger because rate-limit rows are written *before* the call and have no tokens.
- Cost is stamped at write time, so changing `pricing.ts` only affects new rows.
- Feature names reuse the rate-limit feature strings where they exist.
- No chart library — CSS bars are enough.

## Pitfalls
- Chat Completions streams only include usage with `stream_options: { include_usage: true }` (added to `/api/lore-chat`). AI SDK / Responses API streams include it automatically.
- Image responses have no `model` field — the tracked fetch falls back to the request body's model.
- The ElevenLabs key lacks the `user_read` scope → shown as Connected with a hint instead of an error.
- PostgREST bulk inserts with mixed keys null out missing columns (defaults aren't applied) — always send every column.
- Full `tsc --noEmit` gets SIGTERM'd in the Codespace under memory pressure; a temp tsconfig scoped to changed files works.
