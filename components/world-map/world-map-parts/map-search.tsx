'use client'

import { useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { REGIONS, getRegionById, type RegionId } from '@/lib/data/regions'
import { matchScore, searchPlaces, type WorldPlace } from '@/lib/world-map/places'
import { KIND_STYLE } from './kind-style'

export type SearchHit = { type: 'region'; id: RegionId } | { type: 'place'; id: string }

interface MapSearchProps {
  places: WorldPlace[]
  onSelect: (hit: SearchHit) => void
}

export function MapSearch({ places, onSelect }: MapSearchProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const results = useMemo(() => {
    if (!query.trim()) return []
    const regions = REGIONS.map((r) => ({ r, score: Math.max(matchScore(r.name, query), matchScore(r.sub, query) - 10) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ r }) => ({ hit: { type: 'region', id: r.id } as SearchHit, region: r, place: null }))
    const hits = searchPlaces(places, query, 8).map((p) => ({ hit: { type: 'place', id: p.id } as SearchHit, region: null, place: p }))
    return [...regions, ...hits]
  }, [places, query])

  const choose = (i: number) => {
    const r = results[i]
    if (!r) return
    onSelect(r.hit)
    setOpen(false)
    setQuery(r.region?.name ?? r.place?.name ?? '')
    inputRef.current?.blur()
  }

  const showList = open && query.trim().length > 0

  return (
    <div className="relative w-full">
      <div
        className="flex items-center gap-2 rounded-xl border border-gold/25 px-3 shadow-lg backdrop-blur-xl focus-within:border-gold/60"
        style={{ background: 'rgba(5, 10, 15, 0.9)' }}
      >
        <Search className="h-4 w-4 shrink-0 text-gold/70" aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(results.length - 1, a + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(0, a - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              choose(active)
            } else if (e.key === 'Escape') {
              setOpen(false)
              inputRef.current?.blur()
            }
          }}
          placeholder="Search the Everloop — cities, ruins, taverns…"
          className="h-11 w-full bg-transparent text-sm text-parchment placeholder:text-parchment-muted/60 focus:outline-none"
          role="combobox"
          aria-expanded={showList}
          aria-controls="world-map-search-results"
          aria-autocomplete="list"
          aria-label="Search the world map"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            className="rounded p-1 text-parchment-muted hover:text-parchment"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {showList && (
        <ul
          id="world-map-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-[60vh] overflow-y-auto rounded-xl border border-gold/20 py-1 shadow-2xl backdrop-blur-xl"
          style={{ background: 'rgba(5, 10, 15, 0.96)' }}
        >
          {results.length === 0 && <li className="px-4 py-3 text-xs italic text-parchment-muted">No charted place by that name.</li>}
          {results.map((r, i) => {
            const region = r.region ?? getRegionById(r.place!.regionId)
            const kind = r.place ? KIND_STYLE[r.place.kind] : null
            return (
              <li key={r.region ? `region:${r.region.id}` : r.place!.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                  className={cn('flex w-full items-center gap-3 px-4 py-2 text-left', i === active && 'bg-white/5')}
                >
                  <span className="w-5 text-center text-sm">{r.region ? '🗺️' : kind?.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif text-sm text-parchment">{r.region?.name ?? r.place?.name}</span>
                    <span className="block truncate text-[11px] text-parchment-muted">
                      {r.region ? (
                        <>Region · {r.region.sub}</>
                      ) : (
                        <>
                          {kind?.label} · <span style={{ color: region?.color }}>{region?.name}</span>
                          {!r.place?.point && <span className="italic"> · uncharted</span>}
                        </>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
