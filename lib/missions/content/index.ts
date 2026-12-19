import type { RegionId } from '@/lib/data/regions'
import type { Clue, Item, Mission, Npc, RegionCampaign, ShardArc } from '../types'
import { bellroot } from './bellroot'
import { luminous } from './luminous'
import { ashen } from './ashen'
import { drowned } from './drowned'
import { glass } from './glass'
import { virelay } from './virelay'
import { varnhalt } from './varnhalt'
import { deyune } from './deyune'

/** Travel order of the Eight Fares. The ferry leaves from Drelmere. */
export const REGION_ORDER: RegionId[] = ['bellroot', 'luminous', 'ashen', 'drowned', 'glass', 'virelay', 'varnhalt', 'deyune']

/** Shards per region (varies; 88 in all — one in-world day each). */
export const SHARD_COUNTS: Record<RegionId, number> = {
  bellroot: 12,
  luminous: 10,
  ashen: 11,
  drowned: 12,
  glass: 9,
  virelay: 11,
  varnhalt: 12,
  deyune: 11,
}
export const SHARD_TOTAL = 88

export const CAMPAIGNS: Record<RegionId, RegionCampaign> = { bellroot, luminous, ashen, drowned, glass, virelay, varnhalt, deyune }

/** Items any traveler can find or buy. */
export const COMMON_ITEMS: Item[] = [
  { id: 'salve', name: 'Riverleaf Salve', description: 'A bitter green paste. Closes cuts, steadies breath.', use: 'heal' },
  { id: 'ward-charm', name: 'Knotted Ward', description: 'A cord tied in the old Pattern-knots. Turns one blow aside.', use: 'ward' },
  { id: 'lantern-oil', name: 'Clearwater Lantern Oil', description: 'Burns without smoke. Things in the dark show their outline.', use: 'reveal' },
]

export interface Indexed<T> {
  value: T
  region: RegionId
  arc?: ShardArc
}

function build() {
  const missions = new Map<string, Indexed<Mission>>()
  const clues = new Map<string, Indexed<Clue>>()
  const npcs = new Map<string, Indexed<Npc>>()
  const items = new Map<string, Indexed<Item>>()
  const arcs = new Map<string, Indexed<ShardArc>>()
  for (const item of COMMON_ITEMS) items.set(item.id, { value: item, region: 'bellroot' })
  for (const region of REGION_ORDER) {
    const c = CAMPAIGNS[region]
    for (const clue of c.clues) clues.set(clue.id, { value: clue, region })
    for (const npc of c.npcs) npcs.set(npc.id, { value: npc, region })
    for (const item of c.items) items.set(item.id, { value: item, region })
    for (const arc of c.arcs) {
      arcs.set(arc.id, { value: arc, region })
      for (const m of arc.missions) missions.set(m.id, { value: m, region, arc })
    }
  }
  return { missions, clues, npcs, items, arcs }
}

export const INDEX = build()
