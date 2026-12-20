import { getSpell, spellComponents } from '@/lib/open5e'
import { ContentAttribution } from '@/components/library/content-attribution'
import { Wand2 } from 'lucide-react'
import { LibraryBanner, spellSchoolArt } from '@/components/library/library-banner'
import { notFound } from 'next/navigation'
import { CanonRefs } from '@/components/library/canon-refs'


export const revalidate = 86400

export default async function SpellDetailPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  let spell
  try {
    spell = await getSpell(key)
  } catch {
    notFound()
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <LibraryBanner
        title={spell.name}
        subtitle={[
          spell.level === 0 ? 'Cantrip' : `Level ${spell.level}`,
          spell.school?.name,
          spell.ritual && 'Ritual',
          spell.concentration && 'Concentration',
        ].filter(Boolean).join(' • ')}
        back={{ href: '/library/spells', label: 'Spells' }}
        image={spellSchoolArt(spell.school?.key)}
        icon={Wand2}
        accent="text-violet-300"
      />

      <dl className="grid grid-cols-2 gap-3 mt-6 text-sm">
        <Stat label="Casting Time" value={spell.casting_time} />
        <Stat label="Range" value={spell.range_text} />
        <Stat label="Duration" value={spell.duration} />
        <Stat label="Components" value={spellComponents(spell)} />
      </dl>

      <article className="prose prose-invert mt-6 max-w-none text-parchment whitespace-pre-wrap">{spell.desc}</article>

      {spell.higher_level && (
        <div className="mt-4 p-3 rounded-md border border-amber-500/20 bg-amber-500/5">
          <div className="text-xs uppercase tracking-wider text-amber-400 mb-1">At Higher Levels</div>
          <p className="text-sm text-parchment whitespace-pre-wrap">{spell.higher_level}</p>
        </div>
      )}

      <CanonRefs searchTerm={spell.name} />
      <ContentAttribution document={spell.document} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-md bg-teal-rich/30 border border-gold/10 px-3 py-2">
      <dt className="text-xs uppercase tracking-wider text-parchment-muted">{label}</dt>
      <dd className="text-parchment mt-0.5">{value || '—'}</dd>
    </div>
  )
}
