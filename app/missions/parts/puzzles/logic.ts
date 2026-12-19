// Pure, DOM-free helpers shared by the puzzle components (and unit tests).
import type { MirrorView, SigilView } from '@/lib/missions/puzzles/types'
import { DIRS } from '@/lib/missions/puzzles/types'

export const RING_SIZE = 8

/** Cumulative (un-wrapped) turns per ring after replaying presses, so CSS rotation never spins backwards. */
export function sigilTurns(view: SigilView, presses: number[]): number[] {
  const turns = [...view.start]
  for (const r of presses) {
    turns[r] += 1
    if (view.links[r] && r + 1 < turns.length) turns[r + 1] += view.links[r]
  }
  return turns
}

export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

export function isAdjacent(size: number, a: number, b: number): boolean {
  if (a === b) return false
  return Math.abs((a % size) - (b % size)) <= 1 && Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1
}

/** Adds or removes the thread a–b; stored normalised as [low, high]. */
export function toggleEdge(edges: Array<[number, number]>, a: number, b: number): Array<[number, number]> {
  const key = edgeKey(a, b)
  const without = edges.filter(([x, y]) => edgeKey(x, y) !== key)
  return without.length !== edges.length ? without : [...edges, a < b ? [a, b] : [b, a]]
}

/** Tiles joined to tile 0 through mutually-matching connections. */
export function litTiles(size: number, masks: number[]): Set<number> {
  const seen = new Set([0])
  const queue = [0]
  while (queue.length) {
    const cell = queue.shift()!
    const x = cell % size
    const y = Math.floor(cell / size)
    for (const d of DIRS) {
      const nx = x + d.dx
      const ny = y + d.dy
      if (!(masks[cell] & d.bit) || nx < 0 || ny < 0 || nx >= size || ny >= size) continue
      const next = ny * size + nx
      if (masks[next] & d.opposite && !seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen
}

/** Beam polyline points (cell units of 10, x offset so the grid starts at 0) for a traced path. */
export function beamPoints(view: MirrorView, orientations: number[], path: number[], unit = 10): Array<[number, number]> {
  const { size, walls } = view
  const c = (cell: number): [number, number] => [(cell % size) * unit + unit / 2, Math.floor(cell / size) * unit + unit / 2]
  const pts: Array<[number, number]> = [[-unit, view.sourceRow * unit + unit / 2]]
  if (!path.length) return pts
  const mirrorAt = new Map(view.mirrors.map((m, i) => [m.cell, orientations[i] ?? m.o]))
  let prev = pts[0]
  let dir: [number, number] = [1, 0]
  for (const cell of path) {
    const p = c(cell)
    dir = [Math.sign(p[0] - prev[0]), Math.sign(p[1] - prev[1])]
    if (walls.includes(cell)) {
      pts.push([p[0] - (dir[0] * unit) / 2, p[1] - (dir[1] * unit) / 2])
      return pts
    }
    pts.push(p)
    const o = mirrorAt.get(cell)
    if (o === 0) dir = [-dir[1], -dir[0]]
    else if (o === 1) dir = [dir[1], dir[0]]
    prev = p
  }
  const last = pts[pts.length - 1]
  pts.push([last[0] + dir[0] * unit, last[1] + dir[1] * unit])
  return pts
}

/** Cipher → decoded string with '?' for unknown letters and single spaces between words. */
export function decodeCipher(cipher: number[], letterOf: (glyph: number) => string): string {
  return cipher
    .map((g) => (g === -1 ? ' ' : letterOf(g) || '?'))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}
