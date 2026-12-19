'use client'

import { useState } from 'react'
import { Bell, Eraser, Undo2 } from 'lucide-react'
import { BELL_NOTES } from '@/lib/missions/puzzles/dials'
import type { BellView } from '@/lib/missions/puzzles/types'
import { ringBell, ringPeal } from '../tones'
import { ActionBar, GhostButton, HintList, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

function transformNote(data: BellView): string | null {
  if (data.transform === 'reverse') return 'The Fray turned the peal backwards: ring it the right way round.'
  if (data.transform === 'shift') {
    return `Ring every note ${data.shift} bell${data.shift === 1 ? '' : 's'} thinner than you heard it (Thin wraps back to Low).`
  }
  return null
}

export function BellSequence({ data, hints, busy, onSubmit }: PuzzleProps<BellView>) {
  const [notes, setNotes] = useState<number[]>([])
  const full = notes.length >= data.length
  const note = transformNote(data)

  const strike = (n: number) => {
    if (full || busy) return
    ringBell(n)
    setNotes((s) => (s.length >= data.length ? s : [...s, n]))
  }

  return (
    <div className="space-y-4">
      <HintList hints={hints} empty="You have not yet heard the peal these bells remember." />
      {note && <p className="rounded-md border border-gold/20 bg-gold/5 px-3 py-2 font-serif text-sm italic text-parchment">{note}</p>}

      <div className="flex items-end justify-center gap-2 sm:gap-4" role="group" aria-label="Bells, lowest to thinnest">
        {BELL_NOTES.map((name, n) => (
          <button
            key={name}
            type="button"
            onClick={() => strike(n)}
            disabled={full || busy}
            aria-label={`Ring the ${name} bell`}
            className="group flex flex-col items-center gap-1 rounded-lg px-1.5 pb-1 pt-2 text-parchment-muted transition-colors hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/60 disabled:opacity-50"
          >
            <Bell
              className="text-gold/80 transition-transform group-hover:text-gold motion-safe:group-active:rotate-12"
              style={{ width: 52 - n * 7, height: 52 - n * 7 }}
              strokeWidth={1.5}
            />
            <span className="text-[11px] tracking-wide">{name}</span>
          </button>
        ))}
      </div>

      <ol className="flex flex-wrap justify-center gap-1.5" aria-label={`Your peal, ${notes.length} of ${data.length} notes`}>
        {Array.from({ length: data.length }, (_, i) => {
          const n = notes[i]
          return (
            <li
              key={i}
              className={`flex h-11 w-11 flex-col items-center justify-center rounded-md border text-[10px] ${
                n === undefined ? 'border-dashed border-parchment-muted/30 text-parchment-muted/50' : 'border-gold/40 bg-teal-mid text-parchment'
              }`}
            >
              {n === undefined ? (
                i + 1
              ) : (
                <>
                  <Bell className="text-gold" style={{ width: 20 - n * 2, height: 20 - n * 2 }} aria-hidden="true" />
                  {BELL_NOTES[n]}
                </>
              )}
            </li>
          )
        })}
      </ol>

      <ActionBar>
        <SubmitButton busy={busy} disabled={!full} onClick={() => onSubmit(notes)} />
        <GhostButton onClick={() => setNotes((s) => s.slice(0, -1))} disabled={busy || !notes.length} label="Undo last bell">
          <Undo2 className="h-4 w-4" /> Undo
        </GhostButton>
        <GhostButton onClick={() => setNotes([])} disabled={busy || !notes.length} label="Clear the peal">
          <Eraser className="h-4 w-4" /> Clear
        </GhostButton>
        <GhostButton onClick={() => ringPeal(notes)} disabled={!notes.length} label="Play back your peal">
          <Bell className="h-4 w-4" /> Play back
        </GhostButton>
      </ActionBar>
    </div>
  )
}
