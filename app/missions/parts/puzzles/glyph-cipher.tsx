'use client'

import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Eraser } from 'lucide-react'
import type { CipherView } from '@/lib/missions/puzzles/types'
import { Glyph } from '../glyph'
import { decodeCipher } from './logic'
import { ActionBar, GhostButton, HintList, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

export function GlyphCipher({ data, hints, busy, onSubmit }: PuzzleProps<CipherView>) {
  const [guess, setGuess] = useState<Record<number, string>>({})
  const box = useRef<HTMLDivElement>(null)

  const known = useMemo(() => {
    const m = new Map<number, string>()
    for (const h of hints) if (h.visual?.kind === 'cipher') for (const [g, l] of h.visual.pairs) m.set(g, l.toUpperCase())
    return m
  }, [hints])

  const letterOf = (g: number) => known.get(g) ?? guess[g] ?? ''
  const words = useMemo(() => {
    const out: Array<Array<{ g: number; i: number }>> = [[]]
    data.cipher.forEach((g, i) => (g === -1 ? out.push([]) : out[out.length - 1].push({ g, i })))
    return out.filter((w) => w.length)
  }, [data.cipher])

  const distinct = [...new Set(data.cipher.filter((g) => g !== -1))]
  const used = new Map<string, number>()
  for (const g of distinct) {
    const l = letterOf(g)
    if (l) used.set(l, (used.get(l) ?? 0) + 1)
  }
  const decoded = decodeCipher(data.cipher, letterOf)
  const solvedCount = distinct.filter((g) => letterOf(g)).length

  const type = (g: number, e: ChangeEvent<HTMLInputElement>) => {
    const letter = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1)
    setGuess((s) => ({ ...s, [g]: letter }))
    if (!letter || !box.current) return
    const inputs = [...box.current.querySelectorAll<HTMLInputElement>('input:not([readonly])')]
    const at = inputs.indexOf(e.target)
    inputs.slice(at + 1).find((el) => !el.value)?.focus()
  }

  return (
    <div className="space-y-4">
      <HintList hints={hints} empty="No part of this key is known to you yet." />
      <div ref={box} className="flex flex-wrap justify-center gap-x-5 gap-y-4 rounded-xl border border-gold/15 bg-teal-deep/60 p-3 sm:p-4">
        {words.map((word, w) => (
          <div key={w} className="flex gap-1">
            {word.map(({ g, i }) => {
              const isKnown = known.has(g)
              const l = letterOf(g)
              const clash = !!l && (used.get(l) ?? 0) > 1
              return (
                <label key={i} className="flex flex-col items-center gap-1">
                  <span className={isKnown ? 'text-gold' : 'text-parchment-dark'}>
                    <Glyph id={g} size={26} />
                  </span>
                  <input
                    value={l}
                    readOnly={isKnown || busy}
                    onChange={(e) => type(g, e)}
                    onFocus={(e) => e.target.select()}
                    maxLength={2}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={isKnown ? `Rune known as ${l}` : `Letter for this rune${l ? `, currently ${l}` : ''}`}
                    className={`h-8 w-7 rounded border bg-teal-rich text-center font-serif text-base uppercase focus-glow ${
                      isKnown
                        ? 'border-gold/40 bg-gold/10 text-gold'
                        : clash
                          ? 'border-red-400/60 text-red-200'
                          : 'border-parchment-muted/30 text-parchment'
                    }`}
                  />
                </label>
              )
            })}
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-gold/10 bg-teal-rich/60 px-3 py-2">
        <p className="text-[11px] uppercase tracking-[0.2em] text-parchment-muted">
          Reading so far · {solvedCount}/{distinct.length} runes
        </p>
        <p className="break-words font-serif text-lg tracking-[0.15em] text-parchment" aria-live="polite">
          {decoded}
        </p>
        {[...used.values()].some((n) => n > 1) && <p className="text-xs italic text-red-200/80">Two runes share one letter — each rune stands for a different letter.</p>}
      </div>
      <ActionBar>
        <SubmitButton busy={busy} onClick={() => onSubmit(decoded)} label="Speak the phrase" />
        <GhostButton onClick={() => setGuess({})} disabled={busy || !Object.values(guess).some(Boolean)} label="Clear your letters">
          <Eraser className="h-4 w-4" /> Clear
        </GhostButton>
      </ActionBar>
    </div>
  )
}
