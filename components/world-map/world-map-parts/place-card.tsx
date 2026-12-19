'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Crosshair, Link2, Map as MapIcon, X } from 'lucide-react'
import { getRegionById, type EverloopRegion } from '@/lib/data/regions'
import type { WorldPlace } from '@/lib/world-map/places'
import type { RegionPulse } from '@/lib/world-map/server'
import { KIND_ORDER, KIND_STYLE } from './kind-style'

type Selection =
  | { type: 'place'; place: WorldPlace }
  | { type: 'region'; region: EverloopRegion; pulse: RegionPulse | undefined; places: WorldPlace[] }

interface PlaceCardProps {
  selection: Selection
  onClose: () => void
  onFocus: () => void
  onCopyLink: () => void
  onSelectPlace: (id: string) => void
  onSelectRegion: (id: EverloopRegion['id']) => void
}

const actionBtn =
  'inline-flex items-center gap-1.5 rounded-lg border border-gold/25 px-2.5 py-1.5 text-[11px] text-parchment transition-colors hover:border-gold/60 hover:text-gold'

export function PlaceCard({ selection, onClose, onFocus, onCopyLink, onSelectPlace, onSelectRegion }: PlaceCardProps) {
  return (
    <section
      className="relative max-h-[inherit] overflow-y-auto rounded-xl border border-gold/25 shadow-2xl backdrop-blur-xl"
      style={{ background: 'linear-gradient(160deg, rgba(10, 20, 25, 0.97), rgba(5, 10, 15, 0.95))' }}
      aria-live="polite"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-2 top-2 z-10 rounded-md p-1.5 text-parchment-muted hover:bg-white/5 hover:text-parchment"
        aria-label="Close"
      >
        <X className="h-4 w-4" />
      </button>
      {selection.type === 'place' ? (
        <PlaceBody place={selection.place} onSelectRegion={onSelectRegion} />
      ) : (
        <RegionBody region={selection.region} pulse={selection.pulse} places={selection.places} onSelectPlace={onSelectPlace} />
      )}
      <div className="flex flex-wrap gap-2 border-t border-gold/10 px-4 py-3">
        <button type="button" className={actionBtn} onClick={onFocus}>
          <Crosshair className="h-3.5 w-3.5" /> {selection.type === 'region' ? 'Explore region' : 'Zoom here'}
        </button>
        <Link
          className={actionBtn}
          href={`/map/${selection.type === 'region' ? selection.region.id : selection.place.regionId}`}
        >
          <MapIcon className="h-3.5 w-3.5" /> Regional chart
        </Link>
        {selection.type === 'place' && selection.place.entity && (
          <Link className={actionBtn} href={`/explore/${selection.place.entity.slug}`}>
            <ArrowUpRight className="h-3.5 w-3.5" /> Canon entry
          </Link>
        )}
        <button type="button" className={actionBtn} onClick={onCopyLink}>
          <Link2 className="h-3.5 w-3.5" /> Share
        </button>
      </div>
    </section>
  )
}

function PlaceBody({ place, onSelectRegion }: { place: WorldPlace; onSelectRegion: PlaceCardProps['onSelectRegion'] }) {
  const style = KIND_STYLE[place.kind]
  const region = getRegionById(place.regionId)
  const [brokenImage, setBrokenImage] = useState<string | null>(null)
  return (
    <>
      {place.entity?.imageUrl && brokenImage !== place.entity.imageUrl && (
        <div className="relative h-36 w-full overflow-hidden rounded-t-xl">
          <Image
            src={place.entity.imageUrl}
            alt={place.name}
            fill
            className="object-cover"
            sizes="360px"
            onError={() => setBrokenImage(place.entity?.imageUrl ?? null)}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[rgba(10,20,25,0.95)] to-transparent" />
        </div>
      )}
      <div className="px-4 pb-3 pt-4">
        <p className="mb-1 text-[10px] uppercase tracking-[0.2em]" style={{ color: style.color }}>
          {style.icon} {place.category ?? style.label}
        </p>
        <h2 className="pr-8 font-serif text-xl text-parchment">{place.name}</h2>
        {region && (
          <button
            type="button"
            onClick={() => onSelectRegion(region.id)}
            className="mt-0.5 text-xs hover:underline"
            style={{ color: region.color }}
          >
            {region.name}
          </button>
        )}
        {!place.point && (
          <p className="mt-3 rounded-lg border border-dashed border-gold/20 px-3 py-2 text-[11px] italic text-parchment-muted">
            Known to travellers, but not yet placed on the chart.
          </p>
        )}
        <p className="mt-3 text-[13px] leading-relaxed text-parchment-muted">
          {place.description ?? 'Little has been written of this place. Perhaps your story will be the first.'}
        </p>
      </div>
    </>
  )
}

function RegionBody({
  region,
  pulse,
  places,
  onSelectPlace,
}: {
  region: EverloopRegion
  pulse: RegionPulse | undefined
  places: WorldPlace[]
  onSelectPlace: (id: string) => void
}) {
  const geography = places.filter((p) => p.kind !== 'canon')
  const charted = geography.filter((p) => p.point)
  const canonCount = places.length - geography.length
  const notable = places
    .filter((p) => p.point && p.tier <= 2)
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.name.localeCompare(b.name))
  return (
    <div className="px-4 pb-3 pt-4">
      <p className="mb-1 text-[10px] uppercase tracking-[0.2em]" style={{ color: region.color }}>
        Region · {region.sub}
      </p>
      <h2 className="pr-8 font-serif text-xl text-parchment">{region.name}</h2>
      <p className="mt-3 text-[13px] leading-relaxed text-parchment-muted">{region.description}</p>

      {pulse && (
        <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-gold/10 p-2 text-center">
          <Stat label="Fray" value={`${Math.round(pulse.frayIntensity * 100)}%`} tone={pulse.frayIntensity > 0.6 ? '#ff7a6b' : undefined} />
          <Stat label="Stability" value={`${Math.round(pulse.stabilityIndex * 100)}%`} />
          <Stat label="Shards known" value={String(pulse.shardsKnown)} tone="#c9a0ff" />
        </dl>
      )}

      {region.attunementRoles && (
        <p className="mt-3 text-[11px] text-parchment-muted">
          Vaultkeepers: <span className="text-parchment">{region.attunementRoles.vaultkeeper}</span> · Dreamers:{' '}
          <span className="text-parchment">{region.attunementRoles.dreamer}</span>
        </p>
      )}

      <p className="mt-3 text-[11px] text-parchment-muted">
        {charted.length} of {geography.length} known places charted
        {canonCount > 0 && <> · {canonCount} community canon {canonCount === 1 ? 'entry' : 'entries'}</>}
      </p>
      {notable.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {notable.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelectPlace(p.id)}
                className="rounded-full border px-2 py-0.5 text-[11px] transition-colors hover:bg-white/5"
                style={{ borderColor: `${KIND_STYLE[p.kind].color}50`, color: KIND_STYLE[p.kind].color }}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <dt className="text-[9px] uppercase tracking-wider text-parchment-muted">{label}</dt>
      <dd className="font-serif text-sm" style={{ color: tone ?? '#e8dcc4' }}>
        {value}
      </dd>
    </div>
  )
}
