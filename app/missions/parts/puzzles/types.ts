import type { PuzzleHint, PuzzleView } from '@/lib/missions/puzzles'

/**
 * Contract for every interactive puzzle. Components are client-only, keep
 * their own working state, and call onSubmit with the answer shape the server
 * checks (see lib/missions/puzzles/*.ts `check`). They never know the solution.
 */
export interface PuzzleProps<V> {
  data: V
  /** Hints the player has earned (rendered with <HintVisual/>). */
  hints: PuzzleHint[]
  busy: boolean
  onSubmit: (answer: unknown) => void
  /** Region map image (map-bearing draws on it). */
  mapImage: string | null
}

export type AnyPuzzleView = PuzzleView
