import { GLYPHS } from '../glyphs'
import type { CipherView, MazeView, MosaicView, PuzzleGenerator, WeaveView } from './types'
import { DIRS, isIntArray } from './types'

export const LORE_PHRASES = [
  'WHAT IS BROKEN STILL PULLS',
  'THE BELL REMEMBERS THE RIVER',
  'EVERY ANCHOR HELD A NAME',
  'THE PATTERN FORGETS SLOWLY',
  'THE DRIFT HAS NO SHAPE OF ITS OWN',
  'WE WERE WOVEN BEFORE WE WERE BORN',
  'FOLLOW THE QUIET THREAD',
  'THE FRAY IS A DOOR LEFT OPEN',
  'SHARDS DREAM OF EACH OTHER',
  'NO MAP HOLDS THE FIRST ROAD',
  'THE FERRY WAITS FOR NINE',
  'LIGHT BENDS WHERE THE WORLD IS THIN',
]

export function normalizePhrase(s: string): string {
  return s.toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim()
}

export const glyphCipher: PuzzleGenerator<CipherView, string> = {
  type: 'glyph-cipher',
  generate(rng, difficulty, spec) {
    const phrase = normalizePhrase(spec.phrase || rng.pick(LORE_PHRASES))
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
    const glyphIds = rng.shuffle(GLYPHS.map((_, i) => i)).slice(0, 26)
    const key = new Map(letters.map((l, i) => [l, glyphIds[i]]))
    const cipher = phrase.split('').map((ch) => (ch === ' ' ? -1 : key.get(ch)!))
    const unique = [...new Set(phrase.replace(/ /g, '').split(''))]
    const reveal = Math.max(2, Math.min(unique.length - 1, Math.round(unique.length * (0.85 - 0.08 * difficulty))))
    const known = rng.shuffle(unique).slice(0, reveal)
    const pairs: Array<[number, string]> = known.map((l) => [key.get(l)!, l])
    const parts = difficulty >= 2 ? 2 : 1
    const split = Math.ceil(pairs.length / parts)
    const hints = Array.from({ length: parts }, (_, p) => {
      const slice = pairs.slice(p * split, (p + 1) * split)
      return {
        text: `A partial key: ${slice.length} runes with their letters.`,
        visual: { kind: 'cipher' as const, pairs: slice },
      }
    })
    return { view: { cipher }, solution: phrase, hints }
  },
  check(_view, solution, answer) {
    return typeof answer === 'string' && answer.length <= 200 && normalizePhrase(answer) === solution
  },
  solve: (_view, solution) => solution,
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

export const starWeave: PuzzleGenerator<WeaveView, Array<[number, number]>> = {
  type: 'star-weave',
  generate(rng, difficulty) {
    const size = difficulty < 3 ? 3 : difficulty < 6 ? 4 : 5
    const target = Math.min(3 + difficulty, size * size + 2)
    const edges = new Map<string, [number, number]>()
    let at = rng.int(0, size * size - 1)
    for (let guard = 0; edges.size < target && guard < 500; guard++) {
      const x = at % size
      const y = Math.floor(at / size)
      const options: number[] = []
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < size && ny < size) options.push(ny * size + nx)
        }
      const next = rng.pick(options)
      edges.set(edgeKey(at, next), at < next ? [at, next] : [next, at])
      at = rng.chance(0.2) ? rng.pick([...edges.values()].flat()) : next
    }
    const list = [...edges.values()]
    const parts = difficulty >= 5 ? 3 : difficulty >= 2 ? 2 : 1
    const mirrorPart = difficulty >= 4 ? rng.int(0, parts - 1) : -1
    const mirror = (n: number) => Math.floor(n / size) * size + (size - 1 - (n % size))
    const hints = Array.from({ length: parts }, (_, p) => {
      const own = list.filter((_, i) => i % parts === p)
      const mirrored = p === mirrorPart
      const shown = mirrored ? own.map(([a, b]) => [mirror(a), mirror(b)] as [number, number]) : own
      return {
        text: mirrored
          ? `A fragment of the weave, seen reflected in still water (${own.length} threads).`
          : `A fragment of the weave (${own.length} threads).`,
        visual: { kind: 'pattern' as const, size, edges: shown, mirrored },
      }
    })
    return { view: { size }, solution: list, hints }
  },
  check(view, solution, answer) {
    if (!Array.isArray(answer) || answer.length > 100) return false
    const got = new Set<string>()
    for (const e of answer) {
      if (!isIntArray(e, 2) || e.length !== 2) return false
      const [a, b] = e
      if (a < 0 || b < 0 || a >= view.size ** 2 || b >= view.size ** 2 || a === b) return false
      got.add(edgeKey(a, b))
    }
    return got.size === solution.length && solution.every(([a, b]) => got.has(edgeKey(a, b)))
  },
  solve: (_view, solution) => solution,
}

export function rotateMask(mask: number, turns: number): number {
  let m = mask
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15
  return m
}

function carve(rng: Parameters<PuzzleGenerator<unknown, unknown>['generate']>[0], size: number): number[] {
  const open = new Array(size * size).fill(0)
  const seen = new Set([0])
  const stack = [0]
  while (stack.length) {
    const cell = stack[stack.length - 1]
    const x = cell % size
    const y = Math.floor(cell / size)
    const options = DIRS.filter((d) => {
      const nx = x + d.dx
      const ny = y + d.dy
      return nx >= 0 && ny >= 0 && nx < size && ny < size && !seen.has(ny * size + nx)
    })
    if (!options.length) {
      stack.pop()
      continue
    }
    const d = rng.pick(options)
    const next = (y + d.dy) * size + x + d.dx
    open[cell] |= d.bit
    open[next] |= d.opposite
    seen.add(next)
    stack.push(next)
  }
  return open
}

export function mosaicSolved(size: number, tiles: number[]): boolean {
  for (let cell = 0; cell < tiles.length; cell++) {
    const x = cell % size
    const y = Math.floor(cell / size)
    for (const d of DIRS) {
      if (!(tiles[cell] & d.bit)) continue
      const nx = x + d.dx
      const ny = y + d.dy
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) return false
      if (!(tiles[ny * size + nx] & d.opposite)) return false
    }
  }
  const seen = new Set([0])
  const queue = [0]
  while (queue.length) {
    const cell = queue.shift()!
    const x = cell % size
    const y = Math.floor(cell / size)
    for (const d of DIRS) {
      if (!(tiles[cell] & d.bit)) continue
      const next = (y + d.dy) * size + x + d.dx
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen.size === tiles.length
}

export const shardMosaic: PuzzleGenerator<MosaicView, number[]> = {
  type: 'shard-mosaic',
  generate(rng, difficulty) {
    const size = Math.min(3 + Math.floor(difficulty / 2), 7)
    const solved = carve(rng, size)
    const turns = solved.map(() => rng.int(0, 3))
    if (mosaicSolved(size, solved.map((m, i) => rotateMask(m, turns[i])))) turns[0] = (turns[0] + 1) % 4
    const tiles = solved.map((m, i) => rotateMask(m, turns[i]))
    return { view: { size, tiles }, solution: turns.map((k) => (4 - k) % 4), hints: [] }
  },
  check(view, _solution, answer) {
    if (!isIntArray(answer, 100) || answer.length !== view.tiles.length) return false
    return mosaicSolved(view.size, view.tiles.map((m, i) => rotateMask(m, answer[i])))
  },
  solve: (_view, solution) => solution,
}

const INPUT = ['N', 'E', 'S', 'W'] as const

/** Replays maze inputs under the Fray's twisting compass. Shared by client and server. */
export function walkMaze(view: MazeView, inputs: string): { cell: number; trail: number[]; solved: boolean } {
  const { size } = view
  const exit = size * size - 1
  let cell = 0
  const trail = [0]
  for (let i = 0; i < inputs.length; i++) {
    const pressed = INPUT.indexOf(inputs[i] as (typeof INPUT)[number])
    if (pressed < 0) continue
    const twist = view.twists[Math.floor(i / view.every) % view.twists.length]
    const d = DIRS[(pressed + twist) % 4]
    if (view.open[cell] & d.bit) {
      cell += d.dy * size + d.dx
      trail.push(cell)
      if (cell === exit) return { cell, trail, solved: true }
    }
  }
  return { cell, trail, solved: false }
}

function mazeRoute(view: MazeView): number[] {
  const { size } = view
  const exit = size * size - 1
  const prev = new Map<number, [number, number]>([[0, [-1, -1]]])
  const queue = [0]
  while (queue.length) {
    const cell = queue.shift()!
    if (cell === exit) break
    DIRS.forEach((d, i) => {
      if (!(view.open[cell] & d.bit)) return
      const next = cell + d.dy * size + d.dx
      if (!prev.has(next)) {
        prev.set(next, [cell, i])
        queue.push(next)
      }
    })
  }
  const dirs: number[] = []
  for (let at = exit; at !== 0; at = prev.get(at)![0]) dirs.unshift(prev.get(at)![1])
  return dirs
}

export const frayMaze: PuzzleGenerator<MazeView, null> = {
  type: 'fray-maze',
  generate(rng, difficulty) {
    const size = Math.min(5 + difficulty, 15)
    const open = carve(rng, size)
    const every = Math.max(3, 8 - difficulty)
    const twists = Array.from({ length: 32 }, (_, i) => (i === 0 ? 0 : rng.chance(0.35 + difficulty * 0.06) ? rng.int(1, 3) : 0))
    const sight = difficulty >= 4 ? Math.max(2, 5 - Math.floor((difficulty - 4) / 2)) : null
    return { view: { size, open, every, twists, sight }, solution: null, hints: [] }
  },
  check(view, _solution, answer) {
    return typeof answer === 'string' && answer.length <= 6000 && walkMaze(view, answer).solved
  },
  solve(view) {
    return mazeRoute(view)
      .map((dir, i) => INPUT[(dir - view.twists[Math.floor(i / view.every) % view.twists.length] + 4) % 4])
      .join('')
  },
}
