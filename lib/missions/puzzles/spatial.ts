import type { BearingView, Landmark, MirrorView, PuzzleGenerator, TideView } from './types'
import { isIntArray } from './types'

/** Compass bearing in map-percentage space: 0° = north (up), clockwise. */
export function bearing(from: { x: number; z: number }, to: { x: number; z: number }): number {
  const deg = (Math.atan2(to.x - from.x, -(to.z - from.z)) * 180) / Math.PI
  return (deg + 360) % 360
}

function angleGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 180
  return Math.min(d, 180 - d)
}

export const mapBearing: PuzzleGenerator<BearingView, { x: number; z: number }> = {
  type: 'map-bearing',
  generate(rng, difficulty, spec, ctx) {
    const named = (spec.landmarks ?? [])
      .map((name) => ctx.landmarks.find((l) => l.name === name))
      .filter((l): l is Landmark => Boolean(l))
    const pool = named.length >= 2 ? named : ctx.landmarks
    if (pool.length < 2) throw new Error('map-bearing needs at least two positioned landmarks')
    const count = Math.min(pool.length, difficulty >= 4 ? 3 : 2)
    // Authored landmarks keep their order so hint part i always belongs to landmarks[i].
    const chosen = named.length >= 2 ? named.slice(0, count) : rng.shuffle(pool).slice(0, count)
    let point = { x: 50, z: 50 }
    for (let attempt = 0; attempt < 400; attempt++) {
      const p = { x: rng.int(14, 86), z: rng.int(14, 86) }
      const far = chosen.every((l) => Math.hypot(l.x - p.x, l.z - p.z) >= 12)
      const bearings = chosen.map((l) => bearing(l, p))
      const spread = bearings.every((a, i) => bearings.every((b, j) => i >= j || angleGap(a, b) >= 30))
      if (far && spread) {
        point = p
        break
      }
    }
    const tolerance = Math.max(2.5, 7 - difficulty * 0.6)
    const hints = chosen.map((l) => {
      const deg = Math.round(bearing(l, point))
      return {
        text: `From ${l.name}, the pull lies at ${deg}° (0° is north, turning east).`,
        visual: { kind: 'bearing' as const, from: l.name, deg },
      }
    })
    return { view: { landmarks: chosen, tolerance }, solution: point, hints }
  },
  check(view, solution, answer) {
    const a = answer as { x?: unknown; z?: unknown } | null
    if (!a || typeof a.x !== 'number' || typeof a.z !== 'number') return false
    return Math.hypot(a.x - solution.x, a.z - solution.z) <= view.tolerance
  },
  solve: (_view, solution) => solution,
}

// "/" turns east→north, north→east, west→south, south→west.
// "\" turns east→south, south→east, west→north, north→west.
const SLASH: Record<number, number> = { 0: 1, 1: 0, 2: 3, 3: 2 }
const BACKSLASH: Record<number, number> = { 0: 3, 3: 0, 2: 1, 1: 2 }
const STEP = [
  { dx: 1, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
]

export function traceBeam(view: MirrorView, orientations: number[]): { path: number[]; solved: boolean } {
  const { size } = view
  const mirrorAt = new Map(view.mirrors.map((m, i) => [m.cell, orientations[i] ?? m.o]))
  const walls = new Set(view.walls)
  let x = -1
  let y = view.sourceRow
  let dir = 0
  const path: number[] = []
  for (let steps = 0; steps < size * size * 4; steps++) {
    x += STEP[dir].dx
    y += STEP[dir].dy
    if (x < 0 || y < 0 || x >= size || y >= size) return { path, solved: x === size && y === view.targetRow }
    const cell = y * size + x
    path.push(cell)
    if (walls.has(cell)) return { path, solved: false }
    const o = mirrorAt.get(cell)
    if (o !== undefined) dir = o === 0 ? SLASH[dir] : BACKSLASH[dir]
  }
  return { path, solved: false }
}

export const lightMirrors: PuzzleGenerator<MirrorView, number[]> = {
  type: 'light-mirrors',
  generate(rng, difficulty) {
    const size = Math.min(5 + Math.floor(difficulty / 2), 9)
    const sourceRow = rng.int(0, size - 1)
    const pathCells = new Set<number>()
    const mirrors: Array<{ cell: number; o: number }> = []
    let row = sourceRow
    for (let x = 0; x < size; x++) {
      const turn = rng.chance(0.4 + 0.05 * difficulty)
      const next = turn ? rng.pick(Array.from({ length: size }, (_, i) => i).filter((r) => r !== row)) : row
      if (next === row) {
        pathCells.add(row * size + x)
      } else {
        const o = next < row ? 0 : 1
        mirrors.push({ cell: row * size + x, o })
        const stepY = next < row ? -1 : 1
        for (let y = row; y !== next; y += stepY) pathCells.add(y * size + x)
        pathCells.add(next * size + x)
        mirrors.push({ cell: next * size + x, o })
        row = next
      }
    }
    const targetRow = row
    const free = Array.from({ length: size * size }, (_, i) => i).filter((c) => !pathCells.has(c))
    const extras = rng.shuffle(free)
    const decoys = Math.min(extras.length, 1 + difficulty)
    for (let i = 0; i < decoys; i++) mirrors.push({ cell: extras[i], o: rng.int(0, 1) })
    const wallCount = difficulty >= 3 ? Math.min(extras.length - decoys, Math.floor(difficulty / 2) + 1) : 0
    const walls = extras.slice(decoys, decoys + wallCount)
    const solution = mirrors.map((m) => m.o)
    const ordered = rng.shuffle(mirrors.map((m, i) => ({ ...m, i })))
    const scrambled = ordered.map((m) => ({ cell: m.cell, o: rng.int(0, 1) }))
    const view: MirrorView = { size, sourceRow, targetRow, walls, mirrors: scrambled }
    if (traceBeam(view, scrambled.map((m) => m.o)).solved && scrambled.length) scrambled[0].o ^= 1
    return { view, solution: ordered.map((m) => solution[m.i]), hints: [] }
  },
  check(view, _solution, answer) {
    if (!isIntArray(answer, 200) || answer.length !== view.mirrors.length) return false
    if (!answer.every((o) => o === 0 || o === 1)) return false
    return traceBeam(view, answer).solved
  },
  solve: (_view, solution) => solution,
}

export const MOON = ['New', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent']
export const TIDE = ['Low Slack', 'Rising', 'High Flood', 'High Slack', 'Falling', 'Ebb']
export const BELL = Array.from({ length: 12 }, (_, i) => `Bell ${i + 1}`)
export const WIND = ['North', 'East', 'South', 'West']

export const tideDials: PuzzleGenerator<TideView, number[]> = {
  type: 'tide-dials',
  generate(rng, difficulty) {
    const m = rng.int(0, 7)
    const t = rng.int(0, 5)
    const b = rng.int(0, 11)
    const dials = [
      { name: 'Moon', labels: MOON },
      { name: 'Tide', labels: TIDE },
      { name: 'Bell', labels: BELL },
    ]
    const solution = [m, t, b]
    const moonLine = difficulty < 3 ? `The moon stood ${MOON[m]}.` : `The night before, the moon had been ${MOON[(m + 7) % 8]}.`
    const tideLine = difficulty < 3 ? `The water was at ${TIDE[t]}.` : `The tide had turned twice since ${TIDE[(t + 4) % 6]}.`
    const c = (((b - m - t) % 12) + 12) % 12
    const bellLine =
      difficulty < 2
        ? `It happened at ${BELL[b]}.`
        : `Count the moon's phases from New (New is 0), add the tide's turns from Low Slack (Low Slack is 0), then add ${c}. Wrap past twelve. That bell is the hour.`
    const lines = [moonLine, tideLine, bellLine]
    if (difficulty >= 5) {
      const w = rng.int(0, 3)
      dials.push({ name: 'Wind', labels: WIND })
      solution.push(w)
      lines.push(`The wind blew from the side opposite ${WIND[(w + 2) % 4]}.`)
    }
    const hints =
      difficulty >= 3
        ? [
            { text: lines.slice(0, 2).join(' '), visual: { kind: 'lines' as const, lines: lines.slice(0, 2) } },
            { text: lines.slice(2).join(' '), visual: { kind: 'lines' as const, lines: lines.slice(2) } },
          ]
        : [{ text: lines.join(' '), visual: { kind: 'lines' as const, lines } }]
    return { view: { dials }, solution, hints }
  },
  check(_view, solution, answer) {
    return isIntArray(answer, 8) && answer.length === solution.length && answer.every((n, i) => n === solution[i])
  },
  solve: (_view, solution) => solution,
}
