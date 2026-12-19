import { GLYPHS } from '../glyphs'
import type { PuzzleGenerator, SigilView, BellView } from './types'
import { isIntArray } from './types'

const RING_SIZE = 8

export const sigilDial: PuzzleGenerator<SigilView, number[]> = {
  type: 'sigil-dial',
  generate(rng, difficulty) {
    const ringCount = Math.min(3 + Math.floor(difficulty / 2), 7)
    const all = GLYPHS.map((_, i) => i)
    const rings = Array.from({ length: ringCount }, () => rng.shuffle(all).slice(0, RING_SIZE))
    const target = rings.map((ring) => ring[rng.int(0, RING_SIZE - 1)])
    const links = rings.map((_, i) =>
      i < ringCount - 1 && difficulty >= 3 && rng.chance(0.25 + 0.07 * difficulty) ? rng.int(1, 3) : 0,
    )
    let start = rings.map(() => rng.int(0, RING_SIZE - 1))
    if (start.every((rot, r) => rings[r][rot] === target[r])) start = start.map((rot) => (rot + 1) % RING_SIZE)
    const parts = difficulty >= 6 ? 2 : 1
    const split = Math.ceil(ringCount / parts)
    const hints = Array.from({ length: parts }, (_, p) => {
      const glyphs = target.slice(p * split, (p + 1) * split)
      const where = parts === 1 ? 'outermost to innermost' : p === 0 ? 'the outer rings, outermost first' : 'the inner rings, continuing inward'
      return { text: `${glyphs.length} runes, ${where}.`, visual: { kind: 'glyphs' as const, glyphs } }
    })
    return { view: { rings, start, links }, solution: target, hints }
  },
  check(view, target, answer) {
    if (!isIntArray(answer, 2000)) return false
    const rot = [...view.start]
    for (const ring of answer) {
      if (ring < 0 || ring >= rot.length) return false
      rot[ring] = (rot[ring] + 1) % RING_SIZE
      if (view.links[ring]) rot[ring + 1] = (rot[ring + 1] + view.links[ring]) % RING_SIZE
    }
    return rot.every((r, i) => view.rings[i][r] === target[i])
  },
  solve(view, target) {
    const rot = [...view.start]
    const moves: number[] = []
    for (let r = 0; r < rot.length; r++) {
      const want = view.rings[r].indexOf(target[r])
      const presses = (want - rot[r] + RING_SIZE) % RING_SIZE
      for (let k = 0; k < presses; k++) {
        moves.push(r)
        rot[r] = (rot[r] + 1) % RING_SIZE
        if (view.links[r]) rot[r + 1] = (rot[r + 1] + view.links[r]) % RING_SIZE
      }
    }
    return moves
  },
}

export const BELL_NOTES = ['Low', 'Deep', 'Middle', 'High', 'Thin'] as const

export const bellSequence: PuzzleGenerator<BellView, number[]> = {
  type: 'bell-sequence',
  generate(rng, difficulty) {
    const length = Math.min(4 + difficulty, 14)
    const heard: number[] = []
    while (heard.length < length) {
      const n = rng.int(0, BELL_NOTES.length - 1)
      if (heard.length >= 2 && heard.at(-1) === n && heard.at(-2) === n) continue
      heard.push(n)
    }
    let transform: BellView['transform'] = 'none'
    let shift = 0
    if (difficulty >= 4) transform = rng.chance(0.5) ? 'reverse' : 'shift'
    if (transform === 'shift') shift = rng.int(1, BELL_NOTES.length - 1)
    const solution =
      transform === 'reverse' ? [...heard].reverse() : heard.map((n) => (n + shift) % BELL_NOTES.length)
    const parts = length > 8 ? 2 : 1
    const split = Math.ceil(length / parts)
    const hints = Array.from({ length: parts }, (_, p) => {
      const notes = heard.slice(p * split, (p + 1) * split)
      const label = parts === 1 ? 'The full peal' : p === 0 ? 'The first half of the peal' : 'The second half of the peal'
      return {
        text: `${label}: ${notes.map((n) => BELL_NOTES[n]).join(' · ')}.`,
        visual: { kind: 'bells' as const, notes },
      }
    })
    return { view: { length, transform, shift }, solution, hints }
  },
  check(_view, solution, answer) {
    return isIntArray(answer, 64) && answer.length === solution.length && answer.every((n, i) => n === solution[i])
  },
  solve: (_view, solution) => solution,
}
