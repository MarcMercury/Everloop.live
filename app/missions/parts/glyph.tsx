import { GLYPHS } from '@/lib/missions/glyphs'

/** One Everloop rune, drawn from the shared stroke set. */
export function Glyph({ id, size = 28, className = '' }: { id: number; size?: number; className?: string }) {
  const strokes = GLYPHS[id] ?? []
  return (
    <svg viewBox="-0.5 -0.5 3 3" width={size} height={size} className={className} aria-hidden="true">
      {strokes.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={0.22} strokeLinecap="round" />
      ))}
    </svg>
  )
}
