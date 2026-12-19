'use client'

import { Bell, Compass, Volume2 } from 'lucide-react'
import type { PuzzleHint } from '@/lib/missions/puzzles'
import { BELL_NOTES } from '@/lib/missions/puzzles/dials'
import { Glyph } from './glyph'
import { ringPeal } from './tones'

/** Renders the visual half of a puzzle hint (as carried by a journal clue). */
export function HintVisual({ hint }: { hint: PuzzleHint }) {
  const v = hint.visual
  if (!v) return null
  if (v.kind === 'glyphs') {
    return (
      <div className="flex flex-wrap gap-2 text-gold" aria-label="Rune sequence">
        {v.glyphs.map((g, i) => (
          <span key={i} className="rounded border border-gold/30 bg-teal-deep/60 p-1">
            <Glyph id={g} size={30} />
          </span>
        ))}
      </div>
    )
  }
  if (v.kind === 'bells') {
    return (
      <div className="flex flex-wrap items-end gap-1.5">
        {v.notes.map((n, i) => (
          <span key={i} className="flex flex-col items-center text-[10px] text-parchment-muted" title={BELL_NOTES[n]}>
            <Bell className="text-gold" style={{ width: 26 - n * 3, height: 26 - n * 3 }} />
            {BELL_NOTES[n]}
          </span>
        ))}
        <button type="button" onClick={() => ringPeal(v.notes)} className="ml-2 inline-flex items-center gap-1 rounded border border-gold/30 px-2 py-1 text-xs text-gold hover:bg-gold/10">
          <Volume2 className="h-3 w-3" /> Hear it
        </button>
      </div>
    )
  }
  if (v.kind === 'bearing') {
    return (
      <div className="flex items-center gap-3 text-sm text-parchment">
        <svg viewBox="-12 -12 24 24" width={52} height={52} aria-hidden="true">
          <circle r={11} fill="none" stroke="currentColor" strokeOpacity={0.35} />
          <text y={-6.5} textAnchor="middle" fontSize={4} fill="currentColor" opacity={0.6}>N</text>
          <line x1={0} y1={0} x2={Math.sin((v.deg * Math.PI) / 180) * 10} y2={-Math.cos((v.deg * Math.PI) / 180) * 10} stroke="#d4a84b" strokeWidth={1.4} strokeLinecap="round" />
        </svg>
        <span>
          <Compass className="mr-1 inline h-4 w-4 text-gold" />
          From <strong className="text-gold">{v.from}</strong>: {v.deg}°
        </span>
      </div>
    )
  }
  if (v.kind === 'pattern') {
    const s = v.size
    const pos = (n: number) => ({ x: (n % s) * 10 + 5, y: Math.floor(n / s) * 10 + 5 })
    return (
      <div className="flex items-center gap-3">
        <svg viewBox={`0 0 ${s * 10} ${s * 10}`} width={s * 18} height={s * 18} className="rounded bg-teal-deep/60" aria-hidden="true">
          {Array.from({ length: s * s }, (_, n) => (
            <circle key={n} cx={pos(n).x} cy={pos(n).y} r={1.1} fill="#a89888" />
          ))}
          {v.edges.map(([a, b], i) => (
            <line key={i} x1={pos(a).x} y1={pos(a).y} x2={pos(b).x} y2={pos(b).y} stroke="#d4a84b" strokeWidth={1.2} strokeLinecap="round" />
          ))}
        </svg>
        {v.mirrored && <span className="text-xs italic text-parchment-muted">Seen reflected — left and right are swapped.</span>}
      </div>
    )
  }
  if (v.kind === 'cipher') {
    return (
      <div className="flex flex-wrap gap-2">
        {v.pairs.map(([g, letter]) => (
          <span key={g} className="flex items-center gap-1 rounded border border-gold/20 bg-teal-deep/60 px-1.5 py-0.5 text-gold">
            <Glyph id={g} size={20} /> = <strong className="font-serif">{letter}</strong>
          </span>
        ))}
      </div>
    )
  }
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-parchment">
      {v.lines.map((l, i) => (
        <li key={i}>{l}</li>
      ))}
    </ul>
  )
}
