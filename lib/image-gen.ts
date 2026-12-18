/**
 * Multi-provider image generation with automatic fallback.
 *
 * Tries providers in order and returns the first successful render.
 * Per-provider errors are collected and surfaced together so the caller
 * knows exactly why each one was skipped (key missing, quota, verification,
 * etc.) instead of a single opaque "Token limit reached" string.
 *
 * Provider order: OpenAI → Gemini (Imagen 3) → Stability AI.
 *
 * Environment variables consulted:
 *  - OPENAI_API_KEY
 *  - GEMINI_API_KEY (or GOOGLE_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY)
 *  - STABILITY_API_KEY
 *
 * Anthropic / Claude is intentionally not in the chain — Claude has no
 * native image-generation endpoint (only vision input).
 */

import { AI_MODELS } from '@/lib/ai/models'
import { openaiClient } from '@/lib/usage/openai'
import { perImageCost } from '@/lib/usage/pricing'
import { recordUsage } from '@/lib/usage/record'

export type ImageProvider = 'openai' | 'gemini' | 'stability'

export interface GenerateImageOptions {
  prompt: string
  /** Only 1024 supported for OpenAI; others ignored. */
  size?: 1024 | 2048
  /** Forced provider order. Defaults to ['openai', 'gemini', 'stability']. */
  providers?: ImageProvider[]
  /** Quality hint passed to providers that honor it. */
  quality?: 'low' | 'medium' | 'high'
  /** Feature label for the Admin → Usage dashboard. */
  feature?: string
}

export interface GenerateImageResult {
  buffer: Buffer
  contentType: 'image/png' | 'image/jpeg'
  provider: ImageProvider
  /** Diagnostic notes from any providers that were skipped or failed. */
  attempts: Array<{ provider: ImageProvider; ok: boolean; error?: string }>
}

const DEFAULT_ORDER: ImageProvider[] = ['openai', 'gemini', 'stability']

function geminiKey(): string | null {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    null
  )
}

/** Try OpenAI gpt-image-1. */
async function tryOpenAI(opts: GenerateImageOptions): Promise<Buffer> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY not set')
  }
  const client = openaiClient(opts.feature ?? 'image')
  // Only allow valid OpenAI sizes. For square, only 1024x1024 is supported.
  const size = '1024x1024' as const
  const response = await client.images.generate({
    model: AI_MODELS.image,
    prompt: opts.prompt,
    n: 1,
    size,
    quality: opts.quality ?? 'medium',
  })
  const b64 = response.data?.[0]?.b64_json
  const url = response.data?.[0]?.url
  if (b64) return Buffer.from(b64, 'base64')
  if (url) {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`download failed (${r.status})`)
    return Buffer.from(await r.arrayBuffer())
  }
  throw new Error('OpenAI returned no image data')
}

/** Try Google Gemini Imagen 3 via the public Generative Language API. */
/**
 * Try Imagen via the :predict endpoint. Imagen requires a paid-tier
 * Generative Language API key — free keys get a 404 on these models.
 */
async function tryGeminiImagen(prompt: string, key: string, model: string, feature: string): Promise<Buffer> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(
    key,
  )}`
  const body = {
    instances: [{ prompt }],
    parameters: { sampleCount: 1, aspectRatio: '1:1', personGeneration: 'allow_adult' },
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let parsed = ''
    try {
      const j = JSON.parse(text) as { error?: { message?: string } }
      parsed = j?.error?.message ?? ''
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${res.status}: ${parsed || text.slice(0, 200)}`)
  }
  const data = (await res.json()) as {
    predictions?: Array<{ bytesBase64Encoded?: string }>
  }
  const b64 = data.predictions?.[0]?.bytesBase64Encoded
  if (!b64) throw new Error('no image bytes')
  recordImage('gemini', feature, model)
  return Buffer.from(b64, 'base64')
}

/**
 * Try gemini *-image-generation / *-image models via :generateContent.
 * Google has shipped this capability under several names; we accept any
 * that the caller's key happens to have access to.
 */
async function tryGeminiFlashImage(prompt: string, key: string, model: string, feature: string): Promise<Buffer> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    key,
  )}`
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let parsed = ''
    try {
      const j = JSON.parse(text) as { error?: { message?: string } }
      parsed = j?.error?.message ?? ''
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${res.status}: ${parsed || text.slice(0, 200)}`)
  }
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> }
    }>
  }
  const parts = data.candidates?.[0]?.content?.parts ?? []
  for (const p of parts) {
    const b64 = p.inlineData?.data
    if (b64) {
      recordImage('gemini', feature, model)
      return Buffer.from(b64, 'base64')
    }
  }
  throw new Error('no image bytes')
}

/**
 * Gemini image generation with multi-model fallback. Model lists live in
 * lib/ai/models.ts (env-overridable) so retired names can be swapped without
 * touching this file. GET /api/admin/gemini-models lists what the key can use.
 */
async function tryGemini(opts: GenerateImageOptions): Promise<Buffer> {
  const key = geminiKey()
  if (!key) throw new Error('GEMINI_API_KEY not set')

  const errors: string[] = []

  for (const model of AI_MODELS.imagen) {
    try {
      return await tryGeminiImagen(opts.prompt, key, model, opts.feature ?? 'image')
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  for (const model of AI_MODELS.geminiImage) {
    try {
      return await tryGeminiFlashImage(opts.prompt, key, model, opts.feature ?? 'image')
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  recordUsage({ provider: 'gemini', feature: opts.feature ?? 'image', ok: false })
  throw new Error(`Gemini image generation failed → ${errors.join(' | ')}`)
}

/** Try Stability AI (Stable Image Core). */
async function tryStability(opts: GenerateImageOptions): Promise<Buffer> {
  const key = process.env.STABILITY_API_KEY
  if (!key) throw new Error('STABILITY_API_KEY not set')

  const form = new FormData()
  form.append('prompt', opts.prompt)
  form.append('output_format', 'png')
  form.append('aspect_ratio', '1:1')

  const res = await fetch('https://api.stability.ai/v2beta/stable-image/generate/core', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: 'image/*',
    },
    body: form,
  })
  if (!res.ok) {
    recordUsage({ provider: 'stability', feature: opts.feature ?? 'image', model: 'stable-image-core', ok: false })
    const text = await res.text().catch(() => '')
    throw new Error(`Stability HTTP ${res.status}: ${text.slice(0, 200)}`)
  }
  recordImage('stability', opts.feature ?? 'image', 'stable-image-core')
  return Buffer.from(await res.arrayBuffer())
}

function recordImage(provider: 'gemini' | 'stability', feature: string, model: string): void {
  recordUsage({ provider, feature, model, units: 1, unitType: 'images', costUsd: perImageCost(model) })
}

const RUNNERS: Record<ImageProvider, (o: GenerateImageOptions) => Promise<Buffer>> = {
  openai: tryOpenAI,
  gemini: tryGemini,
  stability: tryStability,
}

/**
 * Generate an image trying each configured provider in turn.
 *
 * Throws an aggregated Error if every provider fails or is unconfigured.
 */
export async function generateImage(
  opts: GenerateImageOptions,
): Promise<GenerateImageResult> {
  const order = opts.providers ?? DEFAULT_ORDER
  const attempts: GenerateImageResult['attempts'] = []

  for (const provider of order) {
    const runner = RUNNERS[provider]
    if (!runner) continue
    try {
      const buffer = await runner(opts)
      attempts.push({ provider, ok: true })
      return { buffer, contentType: 'image/png', provider, attempts }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      attempts.push({ provider, ok: false, error: message })
      // Only swallow errors that look recoverable via fallback. Auth/quota/
      // verification errors are all worth falling through on — we have no
      // reliable way to distinguish a transient OpenAI 500 from a hard cap,
      // and the user explicitly asked for fallback behavior, so try the next.
    }
  }

  const summary = attempts
    .map(a => `${a.provider}: ${a.ok ? 'ok' : a.error ?? 'unknown'}`)
    .join(' | ')
  throw new Error(`All image providers failed → ${summary || 'no providers configured'}`)
}

/** True if at least one image provider has credentials configured. */
export function hasAnyImageProvider(): boolean {
  return Boolean(process.env.OPENAI_API_KEY || geminiKey() || process.env.STABILITY_API_KEY)
}

/** List of providers that currently have credentials. */
export function configuredImageProviders(): ImageProvider[] {
  const out: ImageProvider[] = []
  if (process.env.OPENAI_API_KEY) out.push('openai')
  if (geminiKey()) out.push('gemini')
  if (process.env.STABILITY_API_KEY) out.push('stability')
  return out
}
