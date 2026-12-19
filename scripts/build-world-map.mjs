#!/usr/bin/env node
/**
 * World map tile pipeline — builds the deep-zoom imagery behind /map.
 *
 *   npm run map:build -- upscale [--only=world,bellroot] [--force]
 *   npm run map:build -- tiles   [--only=...] [--dry-run]
 *   npm run map:build -- all     [--only=...]
 *
 * Flags: --force re-runs Gemini even if an HD master exists; --accept keeps an
 * upscale that failed the alignment check; --dry-run builds tiles without uploading.
 *
 * upscale  Sends each source image (world base + 8 regional charts) to Gemini
 *          for a faithful 4K super-resolution pass. Inputs are padded to the
 *          exact model aspect ratio so geometry is preserved, then the padding
 *          is cropped back off. An alignment check rejects any result that
 *          drifted (label coordinates depend on the framing). Accepted masters
 *          are uploaded to `site-assets/Maps/hd/<id>.webp` and cached in
 *          `.cache/world-map/`.
 * tiles    Builds DeepZoom (DZI) WebP pyramids from the HD master (falls back
 *          to the original source), feathering regional charts with an alpha
 *          mask so they blend into the world, and uploads them to
 *          `site-assets/<WORLD_MAP_TILE_PREFIX>/`. Bump WORLD_MAP_TILE_VERSION
 *          in lib/world-map/config.ts when re-tiling.
 *
 * Env (from the shell or .env.local): NEXT_PUBLIC_SUPABASE_URL,
 * SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY (upscale only),
 * WORLD_MAP_UPSCALE_MODEL (optional, default gemini-3-pro-image).
 */
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { createClient } from '@supabase/supabase-js'
import {
  TERRITORY_FEATHER,
  WORLD_MAP_TILE_PREFIX,
  WORLD_REGIONS,
  WORLD_SOURCE,
  regionOverlayRect,
} from '../lib/world-map/config.ts'

sharp.cache(false)
sharp.concurrency(1)

const BUCKET = 'site-assets'
const CACHE_DIR = path.resolve('.cache/world-map')
const TILE_SIZE = 510
const TILE_OVERLAP = 1
const GEMINI_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']

const REGION_PROMPT =
  'Upscale this exact image to 4K resolution. This is a super-resolution task, not a redesign: keep the identical composition, camera angle, framing, horizon, coastlines, rivers, forests, mountains, roads, settlements and every feature in exactly the same position and scale. Do not add, remove, move or restyle anything. Only add fine, faithful photographic detail (tree canopies, rock texture, rooftops, water ripples, surf) consistent with what is already there. Remove the small sparkle watermark icon in the bottom-right corner by continuing the surrounding terrain. No text, no labels, no borders.'

const WORLD_PROMPT =
  'Upscale this exact fantasy world map to 4K resolution. This is a super-resolution task, not a redesign: keep the identical composition, camera angle, framing, planet curvature, coastlines, rivers, mountains, volcanoes, forests, deserts, cities, ships and islands in exactly the same position and scale. Remove ALL text labels and lettering (the region names), the compass rose in the bottom-left corner and the sparkle icon in the bottom-right corner, filling those areas seamlessly with the terrain, ocean or clouds that would naturally be underneath. Otherwise do not add, remove, move or restyle anything; only add fine, faithful painterly detail consistent with what is already there.'

// ─── env / args ────────────────────────────────────────────────

function loadEnv() {
  const env = { ...process.env }
  if (fs.existsSync('.env.local')) {
    for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) env[m[1]] ??= m[2].replace(/^(['"])(.*)\1$/, '$2')
    }
  }
  return env
}

const env = loadEnv()
const args = process.argv.slice(2)
const command = args.find((a) => !a.startsWith('--')) ?? 'all'
const flag = (name) => args.includes(`--${name}`)
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean)

const supabaseUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '')
if (!supabaseUrl || !env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (env or .env.local).')
  process.exit(1)
}
const supabase = createClient(supabaseUrl, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const LAYERS = [
  { id: 'world', kind: 'world', source: WORLD_SOURCE, prompt: WORLD_PROMPT },
  ...WORLD_REGIONS.map((r) => ({
    id: r.id,
    kind: 'region',
    source: r.source,
    prompt: REGION_PROMPT,
    mask: r.mask,
    territory: r.territory,
    rect: regionOverlayRect(r),
  })),
].filter((l) => !only || only.includes(l.id))

const publicUrl = (key) => `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${key.replace(/^\//, '')}`
const hdKey = (id) => `Maps/hd/${id}.webp`

// ─── helpers ───────────────────────────────────────────────────

async function download(key) {
  const res = await fetch(publicUrl(key))
  if (!res.ok) return null
  return Buffer.from(await res.arrayBuffer())
}

async function upload(key, body, contentType, cacheControl = '31536000') {
  for (let attempt = 1; ; attempt++) {
    const { error } = await supabase.storage.from(BUCKET).upload(key, body, { contentType, cacheControl, upsert: true })
    if (!error) return
    if (attempt >= 4) throw new Error(`upload ${key}: ${error.message}`)
    await new Promise((r) => setTimeout(r, 500 * attempt))
  }
}

function closestRatio(aspect) {
  let best = null
  for (const r of GEMINI_RATIOS) {
    const [w, h] = r.split(':').map(Number)
    const diff = Math.abs(Math.log(w / h / aspect))
    if (!best || diff < best.diff) best = { r, value: w / h, diff }
  }
  return best
}

/** Pad (mirror) the image to the exact Gemini aspect ratio so the model never crops. */
async function padToRatio(buf, width, height) {
  const { r, value } = closestRatio(width / height)
  let padW = 0
  let padH = 0
  if (value > width / height) padW = Math.round(height * value) - width
  else padH = Math.round(width / value) - height
  const pad = { left: Math.floor(padW / 2), right: Math.ceil(padW / 2), top: Math.floor(padH / 2), bottom: Math.ceil(padH / 2) }
  const padded = await sharp(buf).flatten({ background: '#000' }).extend({ ...pad, extendWith: 'mirror' }).jpeg({ quality: 92 }).toBuffer()
  return { padded, ratio: r, pad, paddedW: width + padW, paddedH: height + padH }
}

async function geminiUpscale(jpeg, ratio, prompt) {
  const model = env.WORLD_MAP_UPSCALE_MODEL || 'gemini-3-pro-image'
  if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY missing')
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ inlineData: { mimeType: 'image/jpeg', data: jpeg.toString('base64') } }, { text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: ratio, imageSize: '4K' } },
    }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json?.error?.message ?? 'unknown error'}`)
  const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
  if (!part) throw new Error(`Gemini returned no image (finishReason=${json.candidates?.[0]?.finishReason ?? '?'})`)
  return Buffer.from(part.inlineData.data, 'base64')
}

/**
 * Compare the upscale against the original at low resolution and search for
 * the best small offset/scale. A faithful upscale lands on the identity.
 */
async function alignmentReport(original, candidate) {
  const W = 352
  const H = 192
  const grey = (buf) => sharp(buf).flatten({ background: '#000' }).resize(W, H, { fit: 'fill' }).greyscale().raw().toBuffer()
  const a = await grey(original)
  const UW = 704
  const UH = 384
  const b = await sharp(candidate).flatten({ background: '#000' }).resize(UW, UH, { fit: 'fill' }).greyscale().raw().toBuffer()
  const sample = (x, y) => b[Math.min(UH - 1, Math.max(0, y | 0)) * UW + Math.min(UW - 1, Math.max(0, x | 0))]
  const mse = (s, ox, oy) => {
    let err = 0
    let n = 0
    for (let y = 16; y < H - 16; y += 6) {
      for (let x = 16; x < W - 16; x += 6) {
        const u = (x + 0.5) / W
        const v = (y + 0.5) / H
        const d = a[y * W + x] - sample(((u - ox) / s) * UW, ((v - oy) / s) * UH)
        err += d * d
        n++
      }
    }
    return err / n
  }
  const identity = mse(1, 0, 0)
  let best = { err: identity, s: 1, ox: 0, oy: 0 }
  for (let s = 0.96; s <= 1.04; s += 0.01) {
    for (let ox = -0.03; ox <= 0.03; ox += 0.005) {
      for (let oy = -0.03; oy <= 0.03; oy += 0.005) {
        const err = mse(s, ox, oy)
        if (err < best.err) best = { err, s, ox, oy }
      }
    }
  }
  const drift = Math.max(Math.abs(best.ox), Math.abs(best.oy), Math.abs(best.s - 1))
  return { identity, best, drift, ok: drift <= 0.011 && identity <= best.err * 1.25 + 40 }
}

// ─── upscale ───────────────────────────────────────────────────

async function upscaleLayer(layer) {
  const cached = path.join(CACHE_DIR, `${layer.id}.webp`)
  if (!flag('force') && (fs.existsSync(cached) || (await download(hdKey(layer.id))))) {
    console.log(`• ${layer.id}: HD master exists (use --force to redo)`)
    return
  }
  const source = await download(layer.source)
  if (!source) throw new Error(`source missing: ${layer.source}`)
  const { width, height } = await sharp(source).metadata()
  const { padded, ratio, pad, paddedW, paddedH } = await padToRatio(source, width, height)
  fs.mkdirSync(CACHE_DIR, { recursive: true })
  // Raw model output is cached first so a crash during post-processing never re-bills Gemini.
  const rawPath = path.join(CACHE_DIR, `${layer.id}.gemini.bin`)
  const started = Date.now()
  if (flag('force') || !fs.existsSync(rawPath)) {
    console.log(`• ${layer.id}: ${width}×${height} → Gemini 4K @ ${ratio}…`)
    fs.writeFileSync(rawPath, await geminiUpscale(padded, ratio, layer.prompt))
  } else {
    console.log(`• ${layer.id}: reusing cached Gemini output`)
  }
  const meta = await sharp(rawPath).metadata()
  const k = meta.width / paddedW
  // One pipeline (resize → post-resize extract) keeps peak memory low on small machines.
  const result = await sharp(rawPath)
    .resize(Math.round(paddedW * k), Math.round(paddedH * k), { fit: 'fill' })
    .extract({ left: Math.round(pad.left * k), top: Math.round(pad.top * k), width: Math.round(width * k), height: Math.round(height * k) })
    .webp({ quality: 92 })
    .toBuffer()
  const report = await alignmentReport(source, result)
  const secs = ((Date.now() - started) / 1000).toFixed(0)
  console.log(
    `  ${meta.width}×${meta.height} in ${secs}s · scale ×${k.toFixed(2)} · drift ${(report.drift * 100).toFixed(1)}% · mse ${report.identity.toFixed(0)} (best ${report.best.err.toFixed(0)})`,
  )
  if (!report.ok && !flag('accept')) {
    fs.writeFileSync(path.join(CACHE_DIR, `${layer.id}.rejected.webp`), result)
    console.warn(`  ✗ rejected — geometry drifted. Saved .rejected.webp; re-run or pass --accept.`)
    return
  }
  const master = result
  fs.writeFileSync(cached, master)
  await upload(hdKey(layer.id), master, 'image/webp')
  console.log(`  ✓ saved ${hdKey(layer.id)} (${(master.length / 1e6).toFixed(1)} MB)`)
}

// ─── tiles ─────────────────────────────────────────────────────

/** Soft-edged alpha mask: a smoothstep ramp per side, multiplied so corners fade smoothly. */
function featherAlpha(width, height, mask) {
  const smooth = (f) => {
    const c = Math.min(1, Math.max(0, f))
    return c * c * (3 - 2 * c)
  }
  const ramp = (n, start, end) =>
    Float32Array.from({ length: n }, (_, i) => smooth(i / (start * n)) * smooth((n - 1 - i) / (end * n)))
  const fx = ramp(width, mask.left, mask.right)
  const fy = ramp(height, mask.top, mask.bottom)
  const alpha = Buffer.alloc(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) alpha[y * width + x] = Math.round(255 * fx[x] * fy[y])
  }
  return alpha
}

/**
 * Clip a regional chart to its territory polygon (world px → chart px) with a
 * soft edge that extends ~TERRITORY_FEATHER world px past the border, so
 * neighbouring charts meet like a mosaic instead of stacking as rectangles.
 * Rendered at ¼ scale, dilated with a stroke, blurred, then upscaled.
 */
async function territoryAlpha(width, height, layer) {
  const q = 4
  const w = Math.ceil(width / q)
  const h = Math.ceil(height / q)
  const k = w / layer.rect.width
  const feather = TERRITORY_FEATHER * k
  const points = layer.territory
    .map((p) => `${((p.x - layer.rect.x) * k).toFixed(1)},${((p.y - layer.rect.y) * k).toFixed(1)}`)
    .join(' ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#000"/><polygon points="${points}" fill="#fff" stroke="#fff" stroke-width="${feather.toFixed(1)}" stroke-linejoin="round"/></svg>`
  return sharp(Buffer.from(svg))
    .greyscale()
    .blur(Math.max(0.3, feather / 2.5))
    .resize(width, height, { fit: 'fill' })
    .extractChannel(0)
    .raw()
    .toBuffer()
}

async function walk(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(p)))
    else out.push(p)
  }
  return out
}

async function tileLayer(layer) {
  const cached = path.join(CACHE_DIR, `${layer.id}.webp`)
  let master = fs.existsSync(cached) ? fs.readFileSync(cached) : await download(hdKey(layer.id))
  const usingHd = Boolean(master)
  if (!master) master = await download(layer.source)
  if (!master) throw new Error(`no imagery for ${layer.id}`)
  const { width, height } = await sharp(master).metadata()

  let image = sharp(master)
  if (layer.kind === 'region') {
    const rgb = await sharp(master).removeAlpha().raw().toBuffer()
    const alpha = featherAlpha(width, height, layer.mask)
    const clip = await territoryAlpha(width, height, layer)
    for (let i = 0; i < alpha.length; i++) alpha[i] = Math.round((alpha[i] * clip[i]) / 255)
    image = sharp(rgb, { raw: { width, height, channels: 3 } }).joinChannel(alpha, { raw: { width, height, channels: 1 } })
  } else {
    image = image.flatten({ background: '#05080c' })
  }

  const outDir = path.join(CACHE_DIR, 'tiles', layer.kind === 'region' ? 'regions' : '')
  fs.rmSync(path.join(outDir, `${layer.id}_files`), { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })
  await image
    .webp({ quality: layer.kind === 'region' ? 80 : 84, alphaQuality: 70, effort: 4 })
    .tile({ size: TILE_SIZE, overlap: TILE_OVERLAP, layout: 'dz' })
    .toFile(path.join(outDir, layer.id))

  // libvips also writes a vips-properties.xml metadata file per pyramid; it isn't needed.
  const files = (await walk(path.join(outDir, `${layer.id}_files`))).filter((f) => f.endsWith('.webp'))
  files.push(path.join(outDir, `${layer.id}.dzi`))
  const bytes = files.reduce((n, f) => n + fs.statSync(f).size, 0)
  console.log(`• ${layer.id}: ${width}×${height} (${usingHd ? 'HD' : 'native'}) → ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB`)
  if (flag('dry-run')) return

  const root = path.join(CACHE_DIR, 'tiles')
  let done = 0
  const queue = [...files]
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (queue.length) {
        const file = queue.shift()
        const key = `${WORLD_MAP_TILE_PREFIX}/${path.relative(root, file).split(path.sep).join('/')}`
        const type = file.endsWith('.dzi') ? 'application/xml' : 'image/webp'
        await upload(key, fs.readFileSync(file), type)
        if (++done % 50 === 0) process.stdout.write(`  uploaded ${done}/${files.length}\n`)
      }
    }),
  )
  console.log(`  ✓ uploaded to ${BUCKET}/${WORLD_MAP_TILE_PREFIX}/`)
}

// ─── main ──────────────────────────────────────────────────────

if (!['upscale', 'tiles', 'all'].includes(command)) {
  console.error(`Unknown command "${command}". Use upscale | tiles | all.`)
  process.exit(1)
}

let failed = 0
for (const layer of LAYERS) {
  try {
    if (command === 'upscale' || command === 'all') await upscaleLayer(layer)
    if (command === 'tiles' || command === 'all') await tileLayer(layer)
  } catch (err) {
    failed++
    console.error(`✗ ${layer.id}: ${err instanceof Error ? err.message : err}`)
  }
}
process.exit(failed ? 1 : 0)
