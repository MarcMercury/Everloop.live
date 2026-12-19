import type { WorldPoint } from './config'

/** Even-odd ray cast. Points are in any shared coordinate space. */
export function pointInPolygon(p: WorldPoint, poly: WorldPoint[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/**
 * Return `p` if it lies inside `poly`; otherwise the nearest boundary point,
 * pushed `inset` units further inside (falls back toward the centroid on
 * awkward concave corners).
 */
export function clampIntoPolygon(p: WorldPoint, poly: WorldPoint[], inset = 12): WorldPoint {
  if (pointInPolygon(p, poly)) return p
  let best = poly[0]
  let bestD = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j]
    const b = poly[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    const q = { x: a.x + t * dx, y: a.y + t * dy }
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d < bestD) {
      bestD = d
      best = q
    }
  }
  const len = bestD || 1
  const pushed = { x: best.x + ((best.x - p.x) / len) * inset, y: best.y + ((best.y - p.y) / len) * inset }
  if (pointInPolygon(pushed, poly)) return pushed
  const c = poly.reduce((acc, v) => ({ x: acc.x + v.x / poly.length, y: acc.y + v.y / poly.length }), { x: 0, y: 0 })
  for (let k = 1; k <= 20; k++) {
    const s = { x: best.x + ((c.x - best.x) * k) / 20, y: best.y + ((c.y - best.y) * k) / 20 }
    if (pointInPolygon(s, poly) && Math.hypot(s.x - best.x, s.y - best.y) >= inset) return s
  }
  return c
}
