import { getCreature, type Open5ECreatureAction } from '@/lib/open5e'
import { formatCr } from '@/lib/dnd-rules/encounters'
import { ContentAttribution } from '@/components/library/content-attribution'
import { Skull } from 'lucide-react'
import { LibraryBanner, creatureTypeArt } from '@/components/library/library-banner'
import { notFound } from 'next/navigation'
import { CanonRefs } from '@/components/library/canon-refs'


function mod(score: number) {
  const m = Math.floor((score - 10) / 2)
  return m >= 0 ? `+${m}` : `${m}`
}

export const revalidate = 86400

export default async function MonsterDetailPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  let m
  try { m = await getCreature(key) } catch { notFound() }

  const byType = (t: string) => (m.actions ?? []).filter((a: Open5ECreatureAction) => a.action_type === t)
  const actionGroups: [string, Open5ECreatureAction[]][] = [
    ['Actions', byType('ACTION')],
    ['Bonus Actions', byType('BONUS_ACTION')],
    ['Reactions', byType('REACTION')],
    ['Legendary Actions', byType('LEGENDARY_ACTION')],
    ['Lair Actions', byType('LAIR_ACTION')],
  ]
  const scores = m.ability_scores
  const ri = m.resistances_and_immunities

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <LibraryBanner
        title={m.name}
        subtitle={`${m.size?.name ?? ''} ${m.type?.name ?? ''} • ${m.alignment} • CR ${formatCr(m.challenge_rating)} (${m.experience_points?.toLocaleString()} XP)`}
        back={{ href: '/library/monsters', label: 'Monsters' }}
        image={creatureTypeArt(m.type?.key)}
        icon={Skull}
        accent="text-rose-300"
        focus="50% 35%"
      />

      <div className="grid sm:grid-cols-3 gap-3 mt-6 text-sm">
        <Stat label="Armor Class" value={`${m.armor_class}${m.armor_detail ? ` (${m.armor_detail})` : ''}`} />
        <Stat label="Hit Points" value={`${m.hit_points}${m.hit_dice ? ` (${m.hit_dice})` : ''}`} />
        <Stat label="Speed" value={Object.entries(m.speed || {}).filter(([k]) => k !== 'unit' && k !== 'hover').map(([k,v]) => `${k} ${v} ft`).join(', ')} />
      </div>

      {scores && (
        <div className="grid grid-cols-6 gap-2 mt-4 text-center">
          {([['STR', scores.strength],['DEX', scores.dexterity],['CON', scores.constitution],['INT', scores.intelligence],['WIS', scores.wisdom],['CHA', scores.charisma]] as const).map(([k,v]) => (
            <div key={k} className="rounded-md bg-teal-rich/30 border border-gold/10 px-2 py-2">
              <div className="text-xs uppercase tracking-wider text-parchment-muted">{k}</div>
              <div className="text-parchment text-lg font-mono">{v}</div>
              <div className="text-xs text-gold font-mono">{mod(v)}</div>
            </div>
          ))}
        </div>
      )}

      {ri && (ri.damage_resistances_display || ri.damage_immunities_display || ri.condition_immunities_display || ri.damage_vulnerabilities_display) && (
        <div className="grid sm:grid-cols-2 gap-3 mt-4 text-sm">
          {ri.damage_vulnerabilities_display && <Stat label="Vulnerabilities" value={ri.damage_vulnerabilities_display} />}
          {ri.damage_resistances_display && <Stat label="Resistances" value={ri.damage_resistances_display} />}
          {ri.damage_immunities_display && <Stat label="Damage Immunities" value={ri.damage_immunities_display} />}
          {ri.condition_immunities_display && <Stat label="Condition Immunities" value={ri.condition_immunities_display} />}
        </div>
      )}

      {m.traits?.length > 0 && (
        <Section title="Traits">
          {m.traits.map((a, i) => (
            <Ability key={i} name={a.name} desc={a.desc} />
          ))}
        </Section>
      )}

      {actionGroups.map(([title, list]) => list.length > 0 && (
        <Section key={title} title={title}>
          {list.map((a, i) => (
            <Ability key={i} name={a.name} desc={a.desc} />
          ))}
        </Section>
      ))}

      <CanonRefs searchTerm={m.name} />
      <ContentAttribution document={m.document} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-md bg-teal-rich/30 border border-gold/10 px-3 py-2">
      <div className="text-xs uppercase tracking-wider text-parchment-muted">{label}</div>
      <div className="text-parchment mt-0.5">{value || '—'}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="font-serif text-xl text-gold border-b border-gold/20 pb-1 mb-3">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function Ability({ name, desc }: { name: string; desc: string }) {
  return (
    <div className="text-sm">
      <span className="text-parchment font-semibold italic">{name}.</span>{' '}
      <span className="text-parchment-muted whitespace-pre-wrap">{desc}</span>
    </div>
  )
}
