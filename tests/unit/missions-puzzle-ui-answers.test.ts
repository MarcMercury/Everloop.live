import { describe, expect, test } from 'vitest'
import { buildPuzzle, checkPuzzle, solvePuzzle } from '@/lib/missions/puzzles'
import type { PuzzleContext, PuzzleView } from '@/lib/missions/puzzles'
import { traceBeam } from '@/lib/missions/puzzles/spatial'
import { rotateMask } from '@/lib/missions/puzzles/weaves'
import { beamPoints, decodeCipher, litTiles, RING_SIZE, sigilTurns, toggleEdge } from '@/app/missions/parts/puzzles/logic'

const ctx: PuzzleContext = { landmarks: [{ name: 'A', x: 20, z: 20 }, { name: 'B', x: 80, z: 30 }] }

type DataOf = { [V in PuzzleView as V['type']]: V['data'] }

function build<T extends keyof DataOf>(type: T, difficulty: number, seed: string) {
  const puzzle = buildPuzzle(seed, `ui-${type}`, { type, difficulty, landmarks: undefined, phrase: undefined }, ctx)
  return { puzzle, data: puzzle.view.data as DataOf[T] }
}

const cases = Array.from({ length: 8 }, (_, i) => ({ difficulty: i + 1, seed: `s${i}` }))

describe('puzzle UI answer shapes', () => {
  test.each(cases)('sigil readout after the solving presses shows the hinted runes (d$difficulty)', ({ difficulty, seed }) => {
    const { puzzle, data } = build('sigil-dial', difficulty, seed)
    const presses = solvePuzzle(puzzle) as number[]
    const shown = sigilTurns(data, presses).map((t, r) => data.rings[r][t % RING_SIZE])
    const hinted = puzzle.hints.flatMap((h) => (h.visual?.kind === 'glyphs' ? h.visual.glyphs : []))
    expect(shown).toEqual(hinted)
  })

  test.each(cases)('star-weave threads toggled in any direction are accepted (d$difficulty)', ({ difficulty, seed }) => {
    const { puzzle } = build('star-weave', difficulty, seed)
    let edges: Array<[number, number]> = [[0, 1]]
    edges = toggleEdge(edges, 1, 0)
    for (const [a, b] of solvePuzzle(puzzle) as Array<[number, number]>) edges = toggleEdge(edges, b, a)
    expect(edges.every(([a, b]) => a < b)).toBe(true)
    expect(checkPuzzle(puzzle, edges)).toBe(true)
  })

  test.each(cases)('mirror beam drawn for the solution ends at the receiver (d$difficulty)', ({ difficulty, seed }) => {
    const { puzzle, data } = build('light-mirrors', difficulty, seed)
    const o = solvePuzzle(puzzle) as number[]
    const full = beamPoints(data, o, traceBeam(data, o).path, 10)
    expect(full.at(-1)).toEqual([data.size * 10 + 5, data.targetRow * 10 + 5])
  })

  test.each(cases)('mosaic solution lights every tile (d$difficulty)', ({ difficulty, seed }) => {
    const { puzzle, data } = build('shard-mosaic', difficulty, seed)
    const turns = solvePuzzle(puzzle) as number[]
    expect(litTiles(data.size, data.tiles.map((m, i) => rotateMask(m, turns[i]))).size).toBe(data.tiles.length)
  })

  test('cipher decoding produces the accepted phrase, with ? for unknown runes', () => {
    const { puzzle, data } = build('glyph-cipher', 3, 'c1')
    const phrase = solvePuzzle(puzzle) as string
    const key = new Map<number, string>()
    data.cipher.forEach((g, i) => g !== -1 && key.set(g, phrase[i]))
    expect(checkPuzzle(puzzle, decodeCipher(data.cipher, (g) => key.get(g) ?? ''))).toBe(true)
    const partial = decodeCipher(data.cipher, (g) => (g === data.cipher[0] ? '' : (key.get(g) ?? '')))
    expect(partial.startsWith('?')).toBe(true)
    expect(checkPuzzle(puzzle, partial)).toBe(false)
  })
})
