import Image from 'next/image'
import Link from 'next/link'
import { Wand2, Skull, Sword, Sparkles, BookOpen, FlaskConical, ArrowRight, type LucideIcon } from 'lucide-react'
import { LIBRARY_ART } from '@/components/library/library-banner'

export const metadata = { title: 'Compendium Library' }

interface Section {
  href: string
  icon: LucideIcon
  title: string
  description: string
  color: string
  glow: string
  image: string
  focus: string
}

const SECTIONS: Section[] = [
  {
    href: '/library/spells',
    icon: Wand2,
    title: 'Spells',
    description: 'Every spell in the SRD. Filter by class, level, school, casting time, concentration, ritual.',
    color: 'text-violet-300',
    glow: 'group-hover:shadow-violet-500/20',
    image: LIBRARY_ART.spells,
    focus: '50% 40%',
  },
  {
    href: '/library/monsters',
    icon: Skull,
    title: 'Monsters',
    description: 'Creatures by CR, type, size, alignment. Drop directly into encounters and combat.',
    color: 'text-rose-300',
    glow: 'group-hover:shadow-rose-500/20',
    image: LIBRARY_ART.monsters,
    focus: '45% 35%',
  },
  {
    href: '/library/equipment',
    icon: Sword,
    title: 'Equipment',
    description: 'Weapons, armor, adventuring gear. Cost, weight, damage, properties.',
    color: 'text-amber-300',
    glow: 'group-hover:shadow-amber-500/20',
    image: LIBRARY_ART.equipment,
    focus: '40% 55%',
  },
  {
    href: '/library/magic-items',
    icon: Sparkles,
    title: 'Magic Items',
    description: 'Wondrous items, rings, rods, staves. Filter by rarity & attunement.',
    color: 'text-cyan-300',
    glow: 'group-hover:shadow-cyan-500/20',
    image: LIBRARY_ART.magicItems,
    focus: '55% 40%',
  },
  {
    href: '/library/conditions',
    icon: FlaskConical,
    title: 'Conditions & Rules',
    description: 'Every condition, action, and combat rule for fast in-play lookups.',
    color: 'text-emerald-300',
    glow: 'group-hover:shadow-emerald-500/20',
    image: LIBRARY_ART.rules,
    focus: '50% 55%',
  },
]

export default function LibraryHubPage() {
  return (
    <div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-gold/10">
        <Image
          src={LIBRARY_ART.hero}
          alt="The Everloop Archive — towering candlelit shelves beneath a cracked, Drift-lit dome"
          fill
          priority
          sizes="100vw"
          className="object-cover object-[50%_40%] -z-20 scale-105 motion-safe:animate-[library-drift_40s_ease-in-out_infinite_alternate]"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-b from-charcoal-950/30 via-charcoal-950/55 to-charcoal-950" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(5,10,12,0.75)_100%)]" />

        <div className="max-w-6xl mx-auto px-6 pt-28 pb-20 sm:pt-40 sm:pb-28">
          <div className="flex items-center gap-2 text-gold/80 text-xs uppercase tracking-[0.25em] mb-3">
            <BookOpen className="w-4 h-4" /> Compendium
          </div>
          <h1 className="text-5xl sm:text-6xl font-serif text-parchment drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
            The Library
          </h1>
          <p className="text-parchment/80 mt-4 max-w-2xl text-lg leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
            Every rule, creature, spell, and item — searchable, filterable, and one click away during live play.
            Cross-linked to canonical lore wherever it appears.
          </p>
        </div>
      </section>

      {/* Sections */}
      <div className="max-w-6xl mx-auto px-6 -mt-10 pb-16 relative">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {SECTIONS.map((s, i) => {
            const Icon = s.icon
            return (
              <Link
                key={s.href}
                href={s.href}
                className={`group relative isolate flex min-h-72 flex-col justify-end overflow-hidden rounded-xl border border-gold/15 bg-charcoal-950 shadow-xl shadow-black/40 transition-all duration-300 hover:-translate-y-1 hover:border-gold/40 hover:shadow-2xl ${s.glow} ${i === 0 ? 'sm:col-span-2 lg:min-h-80' : 'lg:min-h-80'}`}
              >
                {/* The art fills the whole card, so rows with uneven text never leave gaps. */}
                <Image
                  src={s.image}
                  alt=""
                  fill
                  sizes={i === 0 ? '(min-width: 640px) 760px, 100vw' : '(min-width: 1024px) 370px, (min-width: 640px) 50vw, 100vw'}
                  className="-z-20 object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-110"
                  style={{ objectPosition: s.focus }}
                />
                <div className="absolute inset-0 -z-10 bg-linear-to-t from-charcoal-950 via-charcoal-950/70 to-charcoal-950/0" />
                <div className="p-5 pt-24">
                  <h2 className="flex items-center gap-2.5 font-serif text-2xl text-parchment drop-shadow-lg">
                    <Icon className={`w-6 h-6 ${s.color}`} aria-hidden />
                    {s.title}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm text-parchment/75 leading-relaxed">{s.description}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs uppercase tracking-wider text-gold/70 group-hover:text-gold">
                    Open <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
