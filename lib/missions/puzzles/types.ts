import type { Rng } from '../rng'
import type { PuzzleSpec, PuzzleType } from '../types'

export interface Landmark {
  name: string
  x: number
  z: number
}

export interface PuzzleContext {
  landmarks: Landmark[]
}

export type HintVisual =
  | { kind: 'glyphs'; glyphs: number[] }
  | { kind: 'bells'; notes: number[] }
  | { kind: 'bearing'; from: string; deg: number }
  | { kind: 'pattern'; size: number; edges: Array<[number, number]>; mirrored?: boolean }
  | { kind: 'cipher'; pairs: Array<[number, string]> }
  | { kind: 'lines'; lines: string[] }

export interface PuzzleHint {
  text: string
  visual?: HintVisual
}

// ─── Client-safe views ─────────────────────────────────────────

export interface SigilView {
  rings: number[][]
  start: number[]
  /** Pressing ring i also turns ring i+1 by links[i] steps. */
  links: number[]
}
export interface BellView {
  length: number
  transform: 'none' | 'reverse' | 'shift'
  shift: number
}
export interface BearingView {
  landmarks: Landmark[]
  tolerance: number
}
export interface MirrorView {
  size: number
  sourceRow: number
  targetRow: number
  walls: number[]
  /** Cell index + starting orientation (0 = "/", 1 = "\"). */
  mirrors: Array<{ cell: number; o: number }>
}
export interface TideView {
  dials: Array<{ name: string; labels: string[] }>
}
export interface CipherView {
  /** Glyph ids; -1 is a word break. */
  cipher: number[]
}
export interface WeaveView {
  size: number
}
export interface MosaicView {
  size: number
  /** Connection bitmask per tile (1 N, 2 E, 4 S, 8 W), already scrambled. */
  tiles: number[]
}
export interface MazeView {
  size: number
  /** Open sides per cell (1 N, 2 E, 4 S, 8 W). */
  open: number[]
  /** Every `every` inputs the Fray twists your sense of direction. */
  every: number
  /** Quarter-turns applied to inputs for each segment. */
  twists: number[]
  /** Cells visible around the traveler; null = whole maze. */
  sight: number | null
}

export type PuzzleView =
  | { type: 'sigil-dial'; data: SigilView }
  | { type: 'bell-sequence'; data: BellView }
  | { type: 'map-bearing'; data: BearingView }
  | { type: 'light-mirrors'; data: MirrorView }
  | { type: 'tide-dials'; data: TideView }
  | { type: 'glyph-cipher'; data: CipherView }
  | { type: 'star-weave'; data: WeaveView }
  | { type: 'shard-mosaic'; data: MosaicView }
  | { type: 'fray-maze'; data: MazeView }

export interface Generated<V, S> {
  view: V
  solution: S
  hints: PuzzleHint[]
}

export interface PuzzleGenerator<V, S> {
  type: PuzzleType
  generate(rng: Rng, difficulty: number, spec: Pick<PuzzleSpec, 'landmarks' | 'phrase'>, ctx: PuzzleContext): Generated<V, S>
  check(view: V, solution: S, answer: unknown): boolean
  /** Produces a valid answer. Used by tests and the autoplay content checker. */
  solve(view: V, solution: S): unknown
}

export const DIRS = [
  { bit: 1, dx: 0, dy: -1, opposite: 4 },
  { bit: 2, dx: 1, dy: 0, opposite: 8 },
  { bit: 4, dx: 0, dy: 1, opposite: 1 },
  { bit: 8, dx: -1, dy: 0, opposite: 2 },
] as const

export function isIntArray(value: unknown, max = 10_000): value is number[] {
  return Array.isArray(value) && value.length <= max && value.every((n) => Number.isInteger(n))
}
