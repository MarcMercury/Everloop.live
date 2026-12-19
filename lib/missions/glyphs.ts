import { createRng } from './rng'

// The Everloop rune set: 40 glyphs drawn as strokes between points of a 3×3
// grid (0–2 on each axis). Generated once from a fixed seed so every client and
// server draws identical runes.
export type Stroke = [number, number, number, number]

function buildGlyphs(count: number): Stroke[][] {
  const rng = createRng('everloop-runes-v1')
  const points: Array<[number, number]> = []
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) points.push([x, y])
  const seen = new Set<string>()
  const glyphs: Stroke[][] = []
  while (glyphs.length < count) {
    const strokes: Stroke[] = []
    const n = rng.int(2, 4)
    let [cx, cy] = rng.pick(points)
    for (let i = 0; i < n; i++) {
      const options = points.filter(([x, y]) => (x !== cx || y !== cy) && Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 2)
      const [nx, ny] = rng.pick(options)
      strokes.push([cx, cy, nx, ny])
      ;[cx, cy] = rng.chance(0.3) ? rng.pick(points) : [nx, ny]
    }
    const key = strokes
      .map(([a, b, c, d]) => (a + b * 3 < c + d * 3 ? `${a}${b}${c}${d}` : `${c}${d}${a}${b}`))
      .sort()
      .join('-')
    if (seen.has(key)) continue
    seen.add(key)
    glyphs.push(strokes)
  }
  return glyphs
}

export const GLYPHS: Stroke[][] = buildGlyphs(40)
