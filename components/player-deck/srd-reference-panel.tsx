'use client'

import { useEffect, useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react'
import type { ClassOptions, RaceOptions, SubraceOptions } from '@/lib/srd/character-options'

const toIndex = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

type Props =
  | { kind: 'class'; name: string; level: number }
  | { kind: 'race'; name: string; subrace?: string }

type Loaded =
  | { kind: 'class'; cls: ClassOptions }
  | { kind: 'race'; race: RaceOptions; subrace: SubraceOptions | null }

async function getJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url)
  if (res.status === 404) return null
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`)
  return res.json()
}

/**
 * Collapsible, lazily-loaded SRD 5.1 reference for the selected class or
 * race (via /api/srd/character). Complements the Everloop canon data in
 * lib/data — it never overrides what the forge stores.
 */
export function SrdReferencePanel(props: Props) {
  const [open, setOpen] = useState(false)
  if (!props.name) return null
  const key = props.kind === 'class' ? `class:${props.name}:${props.level}` : `race:${props.name}:${props.subrace ?? ''}`

  return (
    <div className="rounded-lg border border-gold-500/10 bg-charcoal-950/40">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-sm text-parchment-muted hover:text-parchment"
        aria-expanded={open}
      >
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        <BookOpen className="w-4 h-4 text-gold/70" />
        SRD Reference — {props.name}
      </button>
      {open && (
        <div className="px-4 pb-4 text-sm">
          <ReferenceBody key={key} {...props} />
          <p className="text-[10px] text-parchment-muted/50 mt-3">Source: System Reference Document 5.1 (CC-BY-4.0) via dnd5eapi.co</p>
        </div>
      )}
    </div>
  )
}

type LoadState = { status: 'loading' | 'missing' | 'error' | 'ready'; error?: string; data?: Loaded }

async function load(props: Props): Promise<LoadState> {
  if (props.kind === 'class') {
    const json = await getJson<{ class: ClassOptions }>(`/api/srd/character?class=${toIndex(props.name)}&level=${props.level}`)
    return json?.class ? { status: 'ready', data: { kind: 'class', cls: json.class } } : { status: 'missing' }
  }
  const json = await getJson<{ race: RaceOptions }>(`/api/srd/character?race=${toIndex(props.name)}`)
  if (!json?.race) return { status: 'missing' }
  // Subraces are fetched only when the SRD lists them (e.g. Wood Elf is canon-only).
  const subIdx = props.subrace ? toIndex(props.subrace) : null
  const sub = subIdx && json.race.subraces.some((s) => s.index === subIdx)
    ? (await getJson<{ subrace: SubraceOptions }>(`/api/srd/character?subrace=${subIdx}`))?.subrace ?? null
    : null
  return { status: 'ready', data: { kind: 'race', race: json.race, subrace: sub } }
}

/** Remounted (via `key`) whenever the selection changes, so it starts in `loading`. */
function ReferenceBody(props: Props) {
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    load(props)
      .then((s) => { if (!cancelled) setState(s) })
      .catch((err) => { if (!cancelled) setState({ status: 'error', error: err instanceof Error ? err.message : 'Failed to load' }) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- parent remounts this via `key` on prop change
  }, [])

  if (state.status === 'loading') return <p className="text-parchment-muted text-xs">Consulting the archive…</p>
  if (state.status === 'missing') return <p className="text-parchment-muted text-xs">Not in the 5e SRD — this is Everloop canon only.</p>
  if (state.status === 'error') return <p className="text-rose-300 text-xs">{state.error}</p>
  if (state.data?.kind === 'class') return <ClassReference cls={state.data.cls} />
  if (state.data?.kind === 'race') return <RaceReference race={state.data.race} subrace={state.data.subrace} />
  return null
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 py-1 border-b border-gold/5 last:border-0">
      <dt className="text-xs uppercase tracking-wider text-parchment-muted/70">{label}</dt>
      <dd className="text-parchment">{children}</dd>
    </div>
  )
}

function trimTrailingZeros(slots: number[]): number[] {
  let end = slots.length
  while (end > 0 && slots[end - 1] === 0) end--
  return slots.slice(0, end)
}

function ClassReference({ cls }: { cls: ClassOptions }) {
  const hasSlots = cls.progression.some((p) => p.spellSlots)
  return (
    <div className="space-y-3">
      <dl>
        <Row label="Hit Points">{cls.hpAtFirstLevel} at 1st; {cls.hpPerLevel} per level</Row>
        <Row label="Saving Throws">{cls.savingThrows.join(', ')}</Row>
        <Row label="Proficiencies">{cls.proficiencies.join(', ') || '—'}</Row>
        {cls.spellcastingAbility && <Row label="Spellcasting">{cls.spellcastingAbility}</Row>}
        <Row label="Multiclass">{cls.multiclassPrerequisites.join('; ') || '—'}</Row>
        <Row label="Starting Gear">
          {cls.startingEquipment.length > 0 && <div>{cls.startingEquipment.join(', ')}</div>}
          <ul className="list-disc ml-4">
            {cls.startingEquipmentChoices.map((c, i) => (
              <li key={i}>{c.desc ?? `Choose ${c.choose}: ${c.options.join(' / ')}`}</li>
            ))}
          </ul>
        </Row>
      </dl>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-parchment-muted/70 uppercase tracking-wider">
            <tr>
              <th className="text-left py-1 pr-2">Lv</th>
              <th className="text-left py-1 pr-2">PB</th>
              <th className="text-left py-1 pr-2">Features</th>
              {hasSlots && <th className="text-left py-1">Slots (1st→)</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gold/5">
            {cls.progression.map((p) => (
              <tr key={p.level}>
                <td className="py-1 pr-2 font-mono text-gold">{p.level}</td>
                <td className="py-1 pr-2 font-mono text-parchment-muted">+{p.profBonus}</td>
                <td className="py-1 pr-2 text-parchment">{p.features.join(', ') || '—'}</td>
                {hasSlots && (
                  <td className="py-1 font-mono text-parchment-muted">
                    {p.spellSlots ? trimTrailingZeros(p.spellSlots).join('/') : '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function RaceReference({ race, subrace }: { race: RaceOptions; subrace: SubraceOptions | null }) {
  const traits = [...race.traits, ...(subrace?.traits ?? [])]
  return (
    <div className="space-y-3">
      <dl>
        <Row label="Ability Bonus">{[...race.abilityBonuses, ...(subrace?.abilityBonuses ?? [])].join(', ') || '—'}</Row>
        <Row label="Speed / Size">{race.speed} ft · {race.size}</Row>
        <Row label="Languages">
          {race.languages.join(', ')}
          {race.languageChoice && ` + choose ${race.languageChoice.choose}`}
        </Row>
        <Row label="Age">{race.flavor.age}</Row>
        <Row label="Alignment">{race.flavor.alignment}</Row>
      </dl>
      <div className="space-y-2">
        {traits.map((t) => (
          <div key={t.index}>
            <span className="text-parchment font-semibold italic">{t.name}.</span>{' '}
            <span className="text-parchment-muted whitespace-pre-wrap">{t.desc}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
