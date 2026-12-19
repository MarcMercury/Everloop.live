import type { PlaceKind } from '@/lib/world-map/places'

export interface KindStyle {
  label: string
  color: string
  /** Dot diameter in CSS px. */
  dot: number
  /** Label font size in CSS px. */
  font: number
  icon: string
}

export const KIND_STYLE: Record<PlaceKind, KindStyle> = {
  city: { label: 'City', color: '#f0d890', dot: 11, font: 13, icon: '🏙️' },
  landmark: { label: 'Landmark', color: '#c090e0', dot: 10, font: 12.5, icon: '📍' },
  town: { label: 'Town', color: '#d4a84b', dot: 9, font: 12, icon: '🏘️' },
  canon: { label: 'Community canon', color: '#6ec6ff', dot: 9, font: 11.5, icon: '✦' },
  village: { label: 'Village / settlement', color: '#b0c090', dot: 7, font: 11, icon: '🏡' },
  outpost: { label: 'Outpost / fort', color: '#80b0d0', dot: 7, font: 11, icon: '🏰' },
  ruin: { label: 'Ruin', color: '#a8a29a', dot: 7, font: 11, icon: '🏚️' },
  tavern: { label: 'Tavern / armory', color: '#d08040', dot: 6, font: 10.5, icon: '🍺' },
}

/** Legend order, most to least prominent. */
export const KIND_ORDER: PlaceKind[] = ['city', 'landmark', 'town', 'canon', 'village', 'outpost', 'ruin', 'tavern']

/** Label priority for the collision pass (lower wins). */
export const KIND_PRIORITY: Record<PlaceKind, number> = Object.fromEntries(
  KIND_ORDER.map((k, i) => [k, i]),
) as Record<PlaceKind, number>
