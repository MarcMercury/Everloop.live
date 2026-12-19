import { describe, expect, test } from 'vitest'
import { buildPuzzle, checkPuzzle, PUZZLE_TYPES, solvePuzzle } from '@/lib/missions/puzzles'
import type { PuzzleContext } from '@/lib/missions/puzzles'
import { walkMaze } from '@/lib/missions/puzzles/weaves'
import type { MazeView } from '@/lib/missions/puzzles/types'

const ctx: PuzzleContext = {
  landmarks: [
    { name: 'Drelmere', x: 48, z: 48 },
    { name: 'Root Watch', x: 15, z: 48 },
    { name: 'Tallpine', x: 40, z: 70 },
    { name: 'Rootfall', x: 35, z: 40 },
  ],
}

describe('puzzle generators', () => {
  for (const type of PUZZLE_TYPES) {
    test(`${type}: every difficulty is solvable and rejects wrong answers`, () => {
      for (let difficulty = 0; difficulty <= 10; difficulty++) {
        for (let s = 0; s < 6; s++) {
          const spec = { type, difficulty, landmarks: ['Drelmere', 'Root Watch', 'Tallpine'], phrase: undefined }
          const puzzle = buildPuzzle(`seed-${s}`, `m-${type}`, spec, ctx)
          expect(checkPuzzle(puzzle, solvePuzzle(puzzle)), `${type} d${difficulty} s${s}`).toBe(true)
          expect(checkPuzzle(puzzle, null)).toBe(false)
          expect(checkPuzzle(puzzle, 'nonsense')).toBe(false)
        }
      }
    })
  }

  test('same seed reproduces the same puzzle; different players differ', () => {
    const spec = { type: 'sigil-dial' as const, difficulty: 3 }
    const a = buildPuzzle('player-a', 'bellroot-1-dial', spec, ctx)
    expect(buildPuzzle('player-a', 'bellroot-1-dial', spec, ctx)).toEqual(a)
    expect(buildPuzzle('player-b', 'bellroot-1-dial', spec, ctx).solution).not.toEqual(a.solution)
  })

  test('keyed puzzles split hints into parts as difficulty rises', () => {
    const easy = buildPuzzle('s', 'x', { type: 'star-weave', difficulty: 1 }, ctx)
    const hard = buildPuzzle('s', 'x', { type: 'star-weave', difficulty: 5 }, ctx)
    expect(easy.hints).toHaveLength(1)
    expect(hard.hints).toHaveLength(3)
  })

  test('the Fray maze twists input directions between segments', () => {
    const puzzle = buildPuzzle('s', 'maze', { type: 'fray-maze', difficulty: 6 }, ctx)
    const view = puzzle.view.data as MazeView
    const route = solvePuzzle(puzzle) as string
    expect(walkMaze(view, route).solved).toBe(true)
    expect(view.twists.some((t) => t !== 0)).toBe(true)
  })
})
