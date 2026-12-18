/**
 * List-price estimates for every paid API the app calls. Used to stamp
 * `api_cost_events.cost_usd` at write time, so updating a price here only
 * affects future rows. These are estimates for budgeting — the vendor's
 * billing page is the source of truth. Last checked 2026-12.
 */

export type UsageProvider = 'openai' | 'gemini' | 'stability' | 'meshy' | 'elevenlabs' | 'resend'

/** USD per 1M tokens. Matched by longest model-id prefix (handles dated snapshots). */
const OPENAI_TEXT: Record<string, { input: number; output: number }> = {
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4.1-nano': { input: 0.1, output: 0.4 },
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-4.1': { input: 2, output: 8 },
  'gpt-5-nano': { input: 0.05, output: 0.4 },
  'gpt-5-mini': { input: 0.25, output: 2 },
  'gpt-5': { input: 1.25, output: 10 },
  'o4-mini': { input: 1.1, output: 4.4 },
  'text-embedding-3-small': { input: 0.02, output: 0 },
  'text-embedding-3-large': { input: 0.13, output: 0 },
  'text-embedding-ada-002': { input: 0.1, output: 0 },
}

/** gpt-image-* token prices per 1M (text input / image input / image output). */
const OPENAI_IMAGE_TOKENS: Record<string, { text: number; image: number; output: number }> = {
  'gpt-image-1-mini': { text: 2, image: 2.5, output: 8 },
  'gpt-image-1': { text: 5, image: 10, output: 40 },
}

/** Flat per-image prices for models that don't report token usage. */
const PER_IMAGE: Record<string, number> = {
  'dall-e-3': 0.04,
  'dall-e-2': 0.02,
  'gemini-2.5-flash-image': 0.039,
  'gemini-3.1-flash-image': 0.067,
  'gemini-3-pro-image': 0.134,
  'imagen-4.0-fast': 0.02,
  'imagen-4.0-ultra': 0.06,
  'imagen-4.0': 0.04,
  'imagen-3.0': 0.03,
  'stable-image-core': 0.03,
}

/** USD per Meshy credit (Pro plan: $20 / 1,000 credits). */
export const MESHY_USD_PER_CREDIT = 0.02

/** USD per ElevenLabs credit (API list price: $0.10 per 1,000 multilingual characters). */
export const ELEVENLABS_USD_PER_CREDIT = 0.0001

function longestPrefix<T>(table: Record<string, T>, model: string): T | null {
  let best: string | null = null
  for (const key of Object.keys(table)) {
    if (model.startsWith(key) && (!best || key.length > best.length)) best = key
  }
  return best ? table[best] : null
}

export interface OpenAIUsage {
  inputTokens: number
  outputTokens: number
  /** Image-input tokens (gpt-image edits); billed at a different rate. */
  imageInputTokens?: number
  /** Number of images returned (for per-image models). */
  images?: number
}

/** Estimated USD for one OpenAI call. Unknown models cost 0 (still counted). */
export function openaiCost(model: string, usage: OpenAIUsage): number {
  const m = model.toLowerCase()
  const imageTokens = longestPrefix(OPENAI_IMAGE_TOKENS, m)
  if (imageTokens) {
    const imageIn = usage.imageInputTokens ?? 0
    const textIn = Math.max(0, usage.inputTokens - imageIn)
    return (textIn * imageTokens.text + imageIn * imageTokens.image + usage.outputTokens * imageTokens.output) / 1e6
  }
  const perImage = longestPrefix(PER_IMAGE, m)
  if (perImage !== null) return perImage * (usage.images ?? 1)
  const text = longestPrefix(OPENAI_TEXT, m)
  if (!text) return 0
  return (usage.inputTokens * text.input + usage.outputTokens * text.output) / 1e6
}

/** Estimated USD for N images from a flat-priced model (Gemini, Imagen, Stability). */
export function perImageCost(model: string, images = 1): number {
  return (longestPrefix(PER_IMAGE, model.toLowerCase()) ?? 0) * images
}

/** ElevenLabs TTS credits: Flash/Turbo bill 0.5 credit per character, others 1. */
export function elevenLabsTtsCredits(modelId: string, characters: number): number {
  return /flash|turbo/.test(modelId) ? characters * 0.5 : characters
}

/** ElevenLabs sound effects: 40 credits/second with a set duration, else ~100 per generation. */
export function elevenLabsSfxCredits(durationSeconds?: number): number {
  return durationSeconds ? Math.ceil(durationSeconds * 40) : 100
}

export type MeshyTaskKind = 'text-to-3d-preview' | 'text-to-3d-refine' | 'image-to-3d' | 'multi-image-to-3d' | 'retexture'

/** Meshy credits charged when a task is created (see Meshy pricing table). */
export function meshyCredits(
  kind: MeshyTaskKind,
  opts: { ai_model?: string; model_type?: string; should_texture?: boolean } = {},
): number {
  const isMeshy6 = !opts.ai_model || opts.ai_model === 'meshy-6' || opts.ai_model === 'latest'
  switch (kind) {
    case 'text-to-3d-preview':
      return isMeshy6 || opts.model_type === 'lowpoly' ? 20 : 5
    case 'text-to-3d-refine':
    case 'retexture':
      return 10
    case 'image-to-3d':
    case 'multi-image-to-3d': {
      const textured = opts.should_texture !== false
      if (isMeshy6) return textured ? 30 : 20
      return textured ? 15 : 5
    }
  }
}
