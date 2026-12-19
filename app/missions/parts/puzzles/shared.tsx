'use client'

import type { ReactNode } from 'react'
import type { PuzzleHint } from '@/lib/missions/puzzles'
import { HintVisual } from '../hint-visual'

/** Earned clues, text plus visual, for comparing against the puzzle. */
export function HintList({ hints, empty }: { hints: PuzzleHint[]; empty?: string }) {
  if (!hints.length) return empty ? <p className="text-sm italic text-parchment-muted">{empty}</p> : null
  return (
    <section aria-label="Earned clues" className="space-y-2 rounded-lg border border-gold/15 bg-teal-deep/50 p-3">
      <h4 className="font-serif text-xs uppercase tracking-[0.2em] text-parchment-muted">Earned clues</h4>
      <ul className="space-y-3">
        {hints.map((h, i) => (
          <li key={i} className="space-y-1.5">
            <p className="text-sm text-parchment-dark">{h.text}</p>
            <HintVisual hint={h} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ActionBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 pt-1">{children}</div>
}

export function SubmitButton({ busy, disabled, onClick, label = 'Offer this answer' }: { busy: boolean; disabled?: boolean; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      aria-busy={busy}
      className="btn-fantasy px-5! py-2! text-sm disabled:pointer-events-none disabled:opacity-45"
    >
      {busy ? 'Weighing…' : label}
    </button>
  )
}

export function GhostButton({ onClick, disabled, children, label }: { onClick: () => void; disabled?: boolean; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="inline-flex items-center gap-1.5 rounded-md border border-gold/30 px-3 py-2 text-sm text-gold transition-colors hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60 disabled:opacity-40"
    >
      {children}
    </button>
  )
}
