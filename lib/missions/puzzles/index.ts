import { createRng } from '../rng'
import type { PuzzleSpec, PuzzleType } from '../types'
import { bellSequence, sigilDial } from './dials'
import { lightMirrors, mapBearing, tideDials } from './spatial'
import type { PuzzleContext, PuzzleGenerator, PuzzleHint, PuzzleView } from './types'
import { frayMaze, glyphCipher, shardMosaic, starWeave } from './weaves'

const GENERATORS: Record<PuzzleType, PuzzleGenerator<unknown, unknown>> = {
  'sigil-dial': sigilDial as PuzzleGenerator<unknown, unknown>,
  'bell-sequence': bellSequence as PuzzleGenerator<unknown, unknown>,
  'map-bearing': mapBearing as PuzzleGenerator<unknown, unknown>,
  'light-mirrors': lightMirrors as PuzzleGenerator<unknown, unknown>,
  'tide-dials': tideDials as PuzzleGenerator<unknown, unknown>,
  'glyph-cipher': glyphCipher as PuzzleGenerator<unknown, unknown>,
  'star-weave': starWeave as PuzzleGenerator<unknown, unknown>,
  'shard-mosaic': shardMosaic as PuzzleGenerator<unknown, unknown>,
  'fray-maze': frayMaze as PuzzleGenerator<unknown, unknown>,
}

export const PUZZLE_TYPES = Object.keys(GENERATORS) as PuzzleType[]

/** Puzzles that cannot be solved without the hint carried by a clue. */
export const KEYED_PUZZLES: PuzzleType[] = ['sigil-dial', 'bell-sequence', 'map-bearing', 'tide-dials', 'glyph-cipher', 'star-weave']

export interface PuzzleInstance {
  view: PuzzleView
  solution: unknown
  hints: PuzzleHint[]
}

/**
 * Same (seed, id, difficulty) → same puzzle, forever. `id` is a mission id or
 * `resonance:<arc>:<layer>` for endless layers.
 */
export function buildPuzzle(seed: string, id: string, spec: Pick<PuzzleSpec, 'type' | 'difficulty' | 'landmarks' | 'phrase'>, ctx: PuzzleContext): PuzzleInstance {
  const gen = GENERATORS[spec.type]
  const rng = createRng(seed, id, spec.type, spec.difficulty)
  const { view, solution, hints } = gen.generate(rng, spec.difficulty, spec, ctx)
  return { view: { type: spec.type, data: view } as PuzzleView, solution, hints }
}

export function checkPuzzle(instance: PuzzleInstance, answer: unknown): boolean {
  try {
    return GENERATORS[instance.view.type].check(instance.view.data, instance.solution, answer)
  } catch {
    return false
  }
}

export function solvePuzzle(instance: PuzzleInstance): unknown {
  return GENERATORS[instance.view.type].solve(instance.view.data, instance.solution)
}

export type { PuzzleContext, PuzzleHint, PuzzleView } from './types'
