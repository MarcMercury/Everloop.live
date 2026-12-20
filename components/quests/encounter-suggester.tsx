'use client'

import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Wand2, Check } from 'lucide-react'
import { formatCr, type EncounterDifficulty } from '@/lib/dnd-rules/encounters'
import type { GeneratedEncounter } from '@/lib/dnd-rules/encounter-generator'

export interface SuggestedRow {
  key: string
  name: string
  type: string
  cr: string
  hp: number
  ac: number
  dexMod: number
  xp: number
  count: number
}

// Common Open5E environment keys (full list: /api/open5e?type=environments).
const TERRAINS: [string, string][] = [
  ['', 'Any terrain'],
  ['forest', 'Forest / Jungle'],
  ['swamp', 'Swamp / Marsh'],
  ['mountain', 'Mountain'],
  ['hills', 'Hills'],
  ['grassland', 'Grassland / Plains'],
  ['desert', 'Desert'],
  ['arctic', 'Arctic / Tundra'],
  ['coast', 'Coast'],
  ['ocean', 'Ocean'],
  ['caves', 'Caves'],
  ['underworld', 'Underworld'],
  ['ruins', 'Ruins'],
  ['tomb', 'Tomb'],
  ['urban', 'Urban'],
  ['sewer', 'Sewer'],
]

const DRIFT_TYPES = 'aberration,fiend,undead'
const SHAPE_LABEL: Record<GeneratedEncounter['shape'], string> = {
  solo: 'Solo threat',
  pair: 'Pair',
  leader_and_minions: 'Leader + minions',
  horde: 'Horde',
}
const ORIGIN_LABEL: Record<string, string> = {
  pure_drift: 'Pure Drift',
  corrupted_reality: 'Corrupted',
  echo_construct: 'Echo',
}

interface Props {
  partyLevels: number[]
  frayHigh: boolean
  onUse: (rows: SuggestedRow[]) => void
}

/** Calls /api/srd/encounter and lets the GM drop a suggestion into the builder. */
export function EncounterSuggester({ partyLevels, frayHigh, onUse }: Props) {
  const [difficulty, setDifficulty] = useState<EncounterDifficulty>('medium')
  const [terrain, setTerrain] = useState('')
  const [driftOnly, setDriftOnly] = useState(frayHigh)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<GeneratedEncounter[]>([])
  const [prompts, setPrompts] = useState<string[]>([])

  async function suggest() {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({
      levels: (partyLevels.length ? partyLevels : [1]).join(','),
      difficulty,
      suggestions: '3',
    })
    if (terrain) params.set('environment', terrain)
    if (driftOnly) params.set('type', DRIFT_TYPES)
    try {
      const res = await fetch(`/api/srd/encounter?${params}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Request failed')
      setSuggestions(json.encounters ?? [])
      setPrompts(json.lorePrompts ?? [])
      if (!json.encounters?.length) setError(json.hint ?? 'No suggestions — loosen the filters.')
    } catch (err) {
      setSuggestions([])
      setError(err instanceof Error ? err.message : 'Failed to suggest encounters')
    } finally {
      setLoading(false)
    }
  }

  function use(enc: GeneratedEncounter) {
    onUse(enc.monsters.map((m) => ({
      key: m.key,
      name: m.name,
      type: m.type,
      cr: formatCr(m.cr),
      hp: m.hp,
      ac: m.ac,
      dexMod: m.dexMod,
      xp: m.xp,
      count: m.count,
    })))
  }

  const select = 'bg-charcoal-900 border border-gold/15 rounded px-2 py-1.5 text-sm text-parchment'

  return (
    <Card className="p-4 bg-charcoal-950/50 border-gold-500/10">
      <h2 className="font-serif text-parchment mb-3 flex items-center gap-2">
        <Wand2 className="w-4 h-4 text-gold" /> Suggest an Encounter
      </h2>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as EncounterDifficulty)} className={`${select} capitalize`} aria-label="Difficulty">
          {(['easy', 'medium', 'hard', 'deadly'] as const).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={terrain} onChange={(e) => setTerrain(e.target.value)} className={select} aria-label="Terrain">
          {TERRAINS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-parchment-muted">
          <input type="checkbox" checked={driftOnly} onChange={(e) => setDriftOnly(e.target.checked)} />
          Drift-spawn only
        </label>
        <Button size="sm" onClick={suggest} disabled={loading} className="ml-auto">
          {loading ? 'Weaving…' : 'Suggest'}
        </Button>
      </div>

      {error && <p className="text-xs text-amber-300 mb-2">{error}</p>}

      <div className="grid md:grid-cols-3 gap-2">
        {suggestions.map((enc, i) => (
          <div key={i} className="rounded-md border border-gold/10 bg-charcoal-900/40 p-3 flex flex-col">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs uppercase tracking-wider text-parchment-muted">{SHAPE_LABEL[enc.shape]}</span>
              <span className="text-[10px] font-mono text-parchment-muted">{enc.assessment.adjustedXp} XP</span>
            </div>
            <ul className="space-y-1 flex-1 mb-2">
              {enc.monsters.map((m) => (
                <li key={m.key} className="text-sm text-parchment flex items-baseline gap-1.5">
                  <span className="font-mono text-gold">{m.count}×</span>
                  <span className="truncate">{m.name}</span>
                  <span className="text-[10px] text-parchment-muted/70 ml-auto whitespace-nowrap">
                    CR {formatCr(m.cr)}{m.origin ? ` · ${ORIGIN_LABEL[m.origin]}` : ''}
                  </span>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="outline" onClick={() => use(enc)} className="w-full">
              <Check className="w-3.5 h-3.5 mr-1" /> Use this
            </Button>
          </div>
        ))}
      </div>

      {suggestions.length > 0 && prompts.length > 0 && (
        <div className="mt-3 text-xs text-parchment-muted border-t border-gold/10 pt-2">
          <span className="text-gold/80">Before you run it, answer:</span>
          <ul className="list-disc ml-5 mt-1 space-y-0.5">
            {prompts.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}
    </Card>
  )
}
