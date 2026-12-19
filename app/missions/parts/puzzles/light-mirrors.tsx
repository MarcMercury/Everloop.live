'use client'

import { useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { traceBeam } from '@/lib/missions/puzzles/spatial'
import type { MirrorView } from '@/lib/missions/puzzles/types'
import { beamPoints } from './logic'
import { ActionBar, GhostButton, SubmitButton } from './shared'
import type { PuzzleProps } from './types'

const U = 10

export function LightMirrors({ data, busy, onSubmit }: PuzzleProps<MirrorView>) {
  const initial = data.mirrors.map((m) => m.o)
  const [orient, setOrient] = useState<number[]>(initial)
  const glow = useId()
  const { size } = data
  const { path, solved } = traceBeam(data, orient)
  const points = beamPoints(data, orient, path, U)
  const W = size * U + 2 * U
  const H = size * U
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  const flip = (i: number) => setOrient((o) => o.map((v, j) => (j === i ? v ^ 1 : v)))

  return (
    <div className="space-y-4">
      <p className="text-sm text-parchment-muted">Turn the mirrors so the light from the left reaches the receiver on the right. Tap a mirror to tilt it.</p>
      <div className="relative mx-auto w-full max-w-[460px]" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg viewBox={`${-U} 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <filter id={glow} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.2" />
            </filter>
          </defs>
          <rect x={0} y={0} width={size * U} height={H} rx={1.5} fill="#0d1f1f" stroke="#d4a84b" strokeOpacity={0.2} strokeWidth={0.4} />
          {Array.from({ length: size * size }, (_, c) => (
            <rect key={c} x={(c % size) * U + 0.4} y={Math.floor(c / size) * U + 0.4} width={U - 0.8} height={U - 0.8} rx={1} fill="#142828" />
          ))}
          {data.walls.map((c) => (
            <g key={c}>
              <rect x={(c % size) * U + 0.6} y={Math.floor(c / size) * U + 0.6} width={U - 1.2} height={U - 1.2} rx={1.2} fill="#4a4a42" stroke="#2a2a24" strokeWidth={0.5} />
              <path d={`M ${(c % size) * U + 2} ${Math.floor(c / size) * U + 4} h 6 M ${(c % size) * U + 3} ${Math.floor(c / size) * U + 7} h 5`} stroke="#2a2a24" strokeWidth={0.5} />
            </g>
          ))}
          <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke="#d4a84b" strokeWidth={2.6} strokeLinejoin="round" filter={`url(#${glow})`} opacity={0.8} />
          <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke="#fff3cf" strokeWidth={0.8} strokeLinejoin="round" />
          {data.mirrors.map((m, i) => {
            const x = (m.cell % size) * U
            const y = Math.floor(m.cell / size) * U
            const d = orient[i] === 0 ? `M ${x + 1.8} ${y + U - 1.8} L ${x + U - 1.8} ${y + 1.8}` : `M ${x + 1.8} ${y + 1.8} L ${x + U - 1.8} ${y + U - 1.8}`
            return <path key={m.cell} d={d} stroke="#cfe6e6" strokeWidth={1.3} strokeLinecap="round" />
          })}
          <rect x={-U + 1.5} y={data.sourceRow * U + 1.5} width={U - 3} height={U - 3} rx={2} fill="#d4a84b" />
          <circle
            cx={size * U + U / 2}
            cy={data.targetRow * U + U / 2}
            r={3.2}
            fill={solved ? '#fff3cf' : '#142828'}
            stroke="#d4a84b"
            strokeWidth={0.8}
            filter={solved ? `url(#${glow})` : undefined}
          />
          <circle cx={size * U + U / 2} cy={data.targetRow * U + U / 2} r={1.6} fill={solved ? '#d4a84b' : '#2a4545'} />
        </svg>
        {data.mirrors.map((m, i) => (
          <button
            key={m.cell}
            type="button"
            disabled={busy}
            onClick={() => flip(i)}
            aria-label={`Mirror at column ${(m.cell % size) + 1}, row ${Math.floor(m.cell / size) + 1}, tilted ${orient[i] === 0 ? 'like /' : 'like \\'}. Tilt it.`}
            className="absolute rounded-sm transition-colors hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold/70"
            style={{ left: pct((m.cell % size) * U + U, W), top: pct(Math.floor(m.cell / size) * U, H), width: pct(U, W), height: pct(U, H) }}
          />
        ))}
      </div>
      <p className="text-center text-xs text-parchment-muted" aria-live="polite">
        {solved ? <span className="text-gold">The receiver drinks the light.</span> : 'The receiver is dark.'}
      </p>
      <ActionBar>
        <SubmitButton busy={busy} onClick={() => onSubmit(orient)} />
        <GhostButton onClick={() => setOrient(initial)} disabled={busy} label="Restore the mirrors">
          <RotateCcw className="h-4 w-4" /> Reset
        </GhostButton>
      </ActionBar>
    </div>
  )
}
