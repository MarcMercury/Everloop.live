import { describe, expect, it } from 'vitest'
import {
  PLACE_TIER_MIN_ZOOM,
  REGION_FADE,
  WORLD_REGIONS,
  getWorldRegion,
  regionFocusZoom,
  regionOverlayRect,
} from '@/lib/world-map/config'
import { clampIntoPolygon, pointInPolygon } from '@/lib/world-map/geometry'
import { WORLD_LOCATIONS } from '@/lib/data/region-locations'
import { entityMapRegion } from '@/lib/world-map/entity-pins'
import {
  buildWorldPlaces,
  placeId,
  regionPercentToWorld,
  searchPlaces,
  slugify,
  type RegionEntityPin,
} from '@/lib/world-map/places'

const bellroot = regionOverlayRect(getWorldRegion('bellroot')!)

describe('regionPercentToWorld', () => {
  it('maps regional-chart percentages into the region overlay on the world', () => {
    expect(regionPercentToWorld('bellroot', 0, 0)).toEqual({ x: bellroot.x, y: bellroot.y })
    const p = regionPercentToWorld('bellroot', 50, 100)!
    expect(p.x).toBeCloseTo(bellroot.x + bellroot.width / 2)
    expect(p.y).toBeCloseTo(bellroot.y + bellroot.height)
  })
})

describe('buildWorldPlaces', () => {
  it('charts static labels and applies admin Map Maker overrides', () => {
    const plain = buildWorldPlaces().find((p) => p.id === 'bellroot:the-bell-tree')!
    expect(plain.point).toEqual(regionPercentToWorld('bellroot', 54, 40))
    expect(plain.tier).toBe(1)
    expect(plain.category).toBe('Key Location')

    const moved = buildWorldPlaces({ bellroot: { 'The Bell Tree': { x: 50, z: 60 } } })
      .find((p) => p.id === 'bellroot:the-bell-tree')!
    expect(moved.point).toEqual(regionPercentToWorld('bellroot', 50, 60))
  })

  it('merges canon locations into matching labels, pins the rest, and drops non-locations', () => {
    const entities: RegionEntityPin[] = [
      { id: 'e1', regionId: 'bellroot', name: 'the bell tree', slug: 'bell-tree', type: 'location', description: null, imageUrl: null, x: 1, z: 1 },
      { id: 'e2', regionId: 'glass', name: 'Mirror Saint', slug: 'mirror-saint', type: 'character', description: 'A watcher.', imageUrl: null, x: 50, z: 50 },
      { id: 'e3', regionId: 'ashen', name: 'Unplaced Forge', slug: 'unplaced-forge', type: 'location', description: null, imageUrl: null, x: null, z: null },
    ]
    const places = buildWorldPlaces({}, entities)
    const tree = places.find((p) => p.id === 'bellroot:the-bell-tree')!
    expect(tree.entity?.slug).toBe('bell-tree')
    expect(tree.point).toEqual(regionPercentToWorld('bellroot', 54, 40))
    expect(places.filter((p) => p.id === 'bellroot:the-bell-tree')).toHaveLength(1)

    // Only locations belong on the map — characters etc. are dropped entirely.
    expect(places.find((p) => p.id === 'glass:mirror-saint')).toBeUndefined()

    const forge = places.find((p) => p.id === 'ashen:unplaced-forge')!
    expect(forge.tier).toBe(2)
    expect(forge.point).toBeNull()
  })

  it('places every charted label inside its own region territory (charts are clipped to it)', () => {
    const outside = buildWorldPlaces()
      .filter((p) => p.point && !pointInPolygon(p.point, getWorldRegion(p.regionId)!.territory))
      .map((p) => `${p.regionId}:${p.name}`)
    expect(outside).toEqual([])
  })

  it('charts every regional directory location with its directory category', () => {
    const places = buildWorldPlaces()
    const directory = WORLD_LOCATIONS.flatMap((d) => d.categories.flatMap((c) => c.items.map((name) => placeId(d.id, name))))
    expect(directory.filter((id) => !places.find((p) => p.id === id)?.point)).toEqual([])

    const karak = places.find((p) => p.id === 'deyune:karak-camp')!
    expect(karak.kind).toBe('village')
    expect(karak.category).toBe('Settlements')
    expect(karak.description).toMatch(/encampment/i)
  })
})

describe('level of detail', () => {
  // Map container height/width: phone portrait, laptop, desktop, ultra-wide.
  const ASPECTS = { phone: 784 / 390, laptop: 840 / 1440, desktop: 1020 / 1920, ultrawide: 1380 / 3440 }

  it('shows every place of a region as soon as that region is focused, on any screen', () => {
    const lastTier = PLACE_TIER_MIN_ZOOM[PLACE_TIER_MIN_ZOOM.length - 1]
    for (const layer of WORLD_REGIONS) {
      for (const [screen, aspect] of Object.entries(ASPECTS)) {
        const zoom = regionFocusZoom(layer, aspect)
        expect(zoom, `${layer.id} on ${screen}`).toBeGreaterThanOrEqual(lastTier)
      }
    }
    expect(REGION_FADE.end).toBeLessThanOrEqual(lastTier)
  })
})

describe('entityMapRegion', () => {
  it('only pins location entities', () => {
    const base = { metadata: { region: 'bellroot' }, extended_lore: null }
    expect(entityMapRegion({ ...base, type: 'location' })).toBe('bellroot')
    for (const type of ['character', 'monster', 'faction', 'artifact', 'concept']) {
      expect(entityMapRegion({ ...base, type })).toBeNull()
    }
  })
})

describe('clampIntoPolygon', () => {
  const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]

  it('keeps inside points and pulls outside points just inside the nearest edge', () => {
    expect(clampIntoPolygon({ x: 40, y: 50 }, square)).toEqual({ x: 40, y: 50 })
    expect(clampIntoPolygon({ x: 40, y: 130 }, square, 10)).toEqual({ x: 40, y: 90 })
  })
})

describe('searchPlaces', () => {
  const places = buildWorldPlaces()

  it('ranks prefix matches first and ignores a leading "The"', () => {
    expect(searchPlaces(places, 'bell')[0].name).toBe('The Bell Tree')
    expect(searchPlaces(places, 'sunken c')[0].name).toBe('The Sunken City')
  })

  it('matches apostrophes loosely', () => {
    expect(slugify("Halrick's Reach")).toBe('halricks-reach')
    expect(searchPlaces(places, 'halricks')[0].name).toBe("Halrick's Reach")
  })

  it('returns nothing for an empty query', () => {
    expect(searchPlaces(places, '   ')).toEqual([])
  })
})
