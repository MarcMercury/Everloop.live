import Image from 'next/image'
import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { assetUrl } from '@/lib/assets'

/**
 * Cinematic art for the Library (Storage bucket `site-assets/library/v1/`).
 * To replace an image, upload under a new version folder and bump the path
 * here — files are served with a 1-year cache header.
 */
export const LIBRARY_ART = {
  hero: assetUrl('/library/v1/hero.webp'),
  spells: assetUrl('/library/v1/spells.webp'),
  monsters: assetUrl('/library/v1/monsters.webp'),
  equipment: assetUrl('/library/v1/equipment.webp'),
  magicItems: assetUrl('/library/v1/magic-items.webp'),
  rules: assetUrl('/library/v1/rules.webp'),
} as const

const SPELL_SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation']
const CREATURE_TYPES = [
  'aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey',
  'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead',
]

/** Banner art for a spell school key (e.g. `evocation`); falls back to the Spells art. */
export function spellSchoolArt(school?: string | null): string {
  const key = school?.toLowerCase().trim() ?? ''
  return SPELL_SCHOOLS.includes(key) ? assetUrl(`/library/v1/schools/${key}.webp`) : LIBRARY_ART.spells
}

/** Banner art for a creature type key (e.g. `undead`); falls back to the Monsters art (swarms, third-party types). */
export function creatureTypeArt(type?: string | null): string {
  const key = type?.toLowerCase().trim() ?? ''
  return CREATURE_TYPES.includes(key) ? assetUrl(`/library/v1/creatures/${key}.webp`) : LIBRARY_ART.monsters
}

interface Props {
  title: string
  subtitle?: string
  /** Breadcrumb back-link; defaults to the Library hub. */
  back?: { href: string; label: string }
  image: string
  icon: LucideIcon
  /** Tailwind text color for the icon, e.g. `text-violet-300`. */
  accent: string
  /** Focal point for `object-position`, e.g. `50% 35%`. */
  focus?: string
}

/** Image header shared by the Library section pages. */
export function LibraryBanner({ title, subtitle, back = { href: '/library', label: 'The Library' }, image, icon: Icon, accent, focus = '50% 50%' }: Props) {
  return (
    <header className="relative mb-8 h-44 sm:h-56 overflow-hidden rounded-xl border border-gold/15 shadow-2xl shadow-black/40">
      <Image
        src={image}
        alt=""
        fill
        priority
        sizes="(min-width: 1152px) 1152px, 100vw"
        className="object-cover"
        style={{ objectPosition: focus }}
      />
      <div className="absolute inset-0 bg-linear-to-t from-charcoal-950 via-charcoal-950/55 to-charcoal-950/10" />
      <div className="absolute inset-0 bg-linear-to-r from-charcoal-950/70 via-transparent to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
        <Link href={back.href} className="text-xs tracking-wide text-parchment/70 hover:text-gold">← {back.label}</Link>
        <h1 className="mt-1 flex items-center gap-3 text-3xl sm:text-4xl font-serif text-parchment drop-shadow-lg">
          <Icon className={`w-7 h-7 shrink-0 ${accent}`} aria-hidden />
          {title}
        </h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-parchment/75 drop-shadow">{subtitle}</p>}
      </div>
    </header>
  )
}
