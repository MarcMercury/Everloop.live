// ═══════════════════════════════════════════════════════════════
// MAP LABELS — Code-driven location dots + labels for regional maps
// Coordinates are percentages (0–100) of the map image dimensions.
//   x = left→right,  z = top→bottom
// ═══════════════════════════════════════════════════════════════

import type { RegionId } from './regions'

export interface MapLabel {
  name: string
  x: number
  z: number
  /** Visual size class — drives dot radius and font size */
  size: 'city' | 'town' | 'village' | 'outpost' | 'ruin' | 'tavern' | 'landmark'
}

export const REGION_MAP_LABELS: Partial<Record<RegionId, MapLabel[]>> = {
  deyune: [
    // ─── Cities ───
    { name: 'Thorne Reach',            x: 66.5, z: 79.9, size: 'city' },
    { name: 'Valen Spur',              x: 59.3, z: 70.2, size: 'city' },

    // ─── Towns ───
    { name: 'Ashfall Crossing',        x: 77.4, z: 62.4, size: 'town' },
    { name: 'Nerin Post',              x: 58.8, z: 44.4, size: 'town' },
    { name: 'Vask Hollow',             x:   28, z:   18, size: 'town' },
    { name: 'Telmar Edge',             x:    4, z: 90.5, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Karak Camp',              x: 51.2, z: 34.9, size: 'village' },
    { name: 'Tovin Encampment',        x: 33.5, z: 45.8, size: 'village' },
    { name: 'Red Mile Camp',           x: 78.2, z: 37.3, size: 'village' },
    { name: 'Sarn Flats Settlement',   x: 59.5, z: 58.8, size: 'village' },
    { name: 'Khelt Crossing',          x: 33.5, z: 31.2, size: 'village' },
    { name: 'Orun Field Camp',         x: 18.5, z: 38.7, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Long Run Watch',          x: 65.2, z: 39.8, size: 'outpost' },
    { name: 'East Wind Post',          x: 69.6, z: 20.4, size: 'outpost' },
    { name: 'Step Gate Station',       x:   41, z:   36, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Karak Stones',        x: 38.2, z: 55.9, size: 'ruin' },
    { name: 'Broken Teeth Site',       x: 17.2, z: 63.5, size: 'ruin' },
    { name: 'First Camp Remains',      x:   88, z:   16, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Long Fire',           x: 83.4, z: 65.9, size: 'tavern' },
    { name: 'Step Barrow Forge',       x: 22.6, z: 76.4, size: 'tavern' },

    // ─── Landmarks ───
    { name: 'The Long Run',            x: 55.2, z: 21.5, size: 'landmark' },
    { name: 'The Standing Teeth',      x:   38, z: 16.3, size: 'landmark' },
    { name: 'Whispering Expanse',      x: 47.1, z: 12.4, size: 'landmark' },
  ],

  ashen: [
    // ─── Cities ───
    { name: 'Ironmark',                x: 74.7, z: 19.6, size: 'city' },
    { name: 'Varr Keep',               x: 46.2, z: 55.6, size: 'city' },

    // ─── Towns ───
    { name: 'Cinder Vale',             x: 39.1, z: 33.5, size: 'town' },
    { name: 'Rookforge',               x: 51.1, z: 89.2, size: 'town' },
    { name: 'Taldrin Pass',            x: 36.9, z:   47, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Emberfall Village',       x: 41.8, z: 68.5, size: 'village' },
    { name: 'Korrin Hold',             x: 22.4, z:   81, size: 'village' },
    { name: 'Blackridge Camp',         x: 58.8, z: 32.9, size: 'village' },
    { name: 'Vesta Hollow',            x: 78.2, z:   41, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Spine Watch',             x: 47.2, z: 38.4, size: 'outpost' },
    { name: 'Furnace Post',            x: 69.6, z: 26.4, size: 'outpost' },
    { name: 'High Ash Station',        x: 21.3, z: 53.6, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Varr',                x: 71.4, z:   49, size: 'ruin' },
    { name: 'Burnt Gate',              x: 64.8, z: 92.6, size: 'ruin' },
    { name: 'Deep Core Site',          x:   76, z: 75.6, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Ash Line',            x: 57.9, z: 46.7, size: 'tavern' },
    { name: 'Black Hammer Forge',      x:   64, z: 60.6, size: 'tavern' },
    { name: 'Red Barrel House',        x: 54.3, z: 73.4, size: 'tavern' },
  ],

  virelay: [
    // ─── Cities ───
    { name: 'Virelay',                 x: 37.9, z: 60.5, size: 'city' },

    // ─── Towns ───
    { name: 'Kelport',                 x: 46.1, z: 56.8, size: 'town' },
    { name: 'Darnis Bay',              x: 70.7, z: 55.2, size: 'town' },
    { name: 'Coris Reach',             x: 67.6, z: 23.1, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Lowtide',                 x: 42.9, z: 40.2, size: 'village' },
    { name: 'Marrow Bay',              x: 53.1, z: 48.6, size: 'village' },
    { name: 'East Dock',               x: 77.7, z: 54.4, size: 'village' },
    { name: 'Halven Shore',            x: 29.2, z: 53.8, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Cliffwatch',              x: 24.6, z: 66.8, size: 'outpost' },
    { name: 'Harbor Post 3',           x:   66, z: 81.9, size: 'outpost' },
    { name: 'Tide Gate',               x: 37.2, z: 77.6, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Harbor',              x: 58.8, z: 79.8, size: 'ruin' },
    { name: 'The Drowned City',        x:   13, z:   35, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Salt House',          x: 55.7, z: 64.4, size: 'tavern' },
    { name: 'Broken Mast',             x: 73.7, z: 31.5, size: 'tavern' },
    { name: 'Low Lantern',             x: 62.1, z: 34.3, size: 'tavern' },
  ],

  varnhalt: [
    // ─── Cities ───
    { name: 'High Ridge Market',       x: 64.8, z: 38.5, size: 'city' },
    { name: 'Farpoint',                x:  8.5, z:   68, size: 'city' },

    // ─── Towns ───
    { name: 'Varnhalt',                x:   45, z:   50, size: 'town' },
    { name: 'West Varnhalt',           x: 22.9, z: 79.3, size: 'town' },
    { name: 'Drellin Post',            x: 22.3, z: 23.9, size: 'town' },
    { name: 'Korr Field',              x: 54.1, z: 24.5, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Dry Creek',               x:   86, z:   86, size: 'village' },
    { name: 'Talon Ridge Camp',        x:   20, z: 48.7, size: 'village' },
    { name: 'Brack Hollow',            x: 66.9, z: 84.8, size: 'village' },
    { name: 'Pine Run',                x:   37, z: 68.5, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Timber Post',             x: 40.7, z: 80.4, size: 'outpost' },
    { name: 'North Watch',             x: 95.5, z:   38, size: 'outpost' },
    { name: 'Ridge Line Station',      x:   37, z:   26, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Varnhalt',            x: 70.2, z:   71, size: 'ruin' },
    { name: 'Stone Line Remains',      x: 59.5, z: 71.9, size: 'ruin' },
    { name: 'Burn Camp Site',          x:  5.5, z: 30.5, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Split Table',         x: 53.6, z: 78.8, size: 'tavern' },
    { name: 'Red Knife Tavern',        x: 82.6, z: 52.9, size: 'tavern' },
    { name: 'Last Light',              x: 71.5, z:   25, size: 'tavern' },

    // ─── Landmarks ───
    { name: 'The Black Stone Tower',   x: 34.8, z: 54.5, size: 'landmark' },
  ],

  bellroot: [
    // ─── Cities ───
    { name: 'Bellroot Crossing',       x:   62, z:   45, size: 'city' },
    { name: 'South Vale Cluster',      x:   42, z:   15, size: 'city' },

    // ─── Towns ───
    { name: 'Drelmere',                x:   48, z:   48, size: 'town' },
    { name: 'East Drelmere',           x:   30, z:   30, size: 'town' },
    { name: "Halrick's Reach",         x:   68, z:   55, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Merrow Bend',             x:   22, z:   42, size: 'village' },
    { name: 'Tallpine',                x:   40, z:   70, size: 'village' },
    { name: 'Rootfall',                x:   35, z:   40, size: 'village' },
    { name: 'Green Hollow',            x:   25, z:   60, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Root Watch',              x:   15, z:   48, size: 'outpost' },
    { name: 'Vale Station',            x:   52, z:   62, size: 'outpost' },
    { name: 'North Path Post',         x:   55, z:   82, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Bellroot Site',       x:   38, z:   58, size: 'ruin' },
    { name: 'First Root Chamber',      x:   45, z:   38, size: 'ruin' },
    { name: 'Lost Grove',              x:   75, z:   48, size: 'ruin' },
    { name: 'Triumvirate Chapel',      x: 55.6, z: 31.4, size: 'ruin' },
    { name: 'The Bound Chamber',       x: 20.1, z: 77.8, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Quiet Bell',          x:   46, z:   57, size: 'tavern' },
    { name: 'Root & Stone',            x:   60, z:   68, size: 'tavern' },
    { name: 'The Low Fire',            x:   47, z:   76, size: 'tavern' },

    // ─── Landmarks ───
    { name: "Watcher's Hill",          x: 55.7, z: 19.3, size: 'landmark' },
    { name: 'The Gorge',               x: 19.1, z:   42, size: 'landmark' },
    { name: 'The Hollow Vale',         x: 66.3, z: 28.4, size: 'landmark' },
    { name: 'The Bramble Hills',       x: 80.4, z: 82.4, size: 'landmark' },
    { name: 'The Bell Tree',           x:   54, z:   40, size: 'landmark' },
  ],

  glass: [
    // ─── Cities ───
    { name: 'Prism City',              x: 31.1, z: 80.6, size: 'city' },
    { name: 'Vell Glass',              x:   35, z: 61.9, size: 'city' },

    // ─── Towns ───
    { name: 'Glass Reach',             x: 68.4, z: 29.2, size: 'town' },
    { name: 'Clearline',               x: 33.8, z: 35.3, size: 'town' },
    { name: 'Twinmark',                x:    4, z:   65, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Shard Camp',              x: 17.6, z: 41.3, size: 'village' },
    { name: 'Mirror Post',             x: 53.6, z:   26, size: 'village' },
    { name: 'Drylight Camp',           x: 57.1, z: 54.6, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Reflection Station',      x: 67.5, z: 77.2, size: 'outpost' },
    { name: 'West Mirror Post',        x: 82.5, z: 44.3, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Prism',               x: 45.1, z: 79.4, size: 'ruin' },
    { name: 'Split Site',              x: 25.4, z: 24.8, size: 'ruin' },
    { name: 'Echo Ruins',              x: 40.3, z: 11.1, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Second Face',         x: 24.5, z: 58.5, size: 'tavern' },
    { name: 'Clear Glass House',       x:   81, z: 81.3, size: 'tavern' },
  ],

  luminous: [
    // ─── Cities ───
    { name: 'Lumina',                  x:   48, z:   16, size: 'city' },
    { name: 'Central Fold',            x:   40, z:   62, size: 'city' },

    // ─── Towns ───
    { name: 'Symmetry',                x:   30, z:   78, size: 'town' },
    { name: 'East Order',              x:   76, z:   40, size: 'town' },
    { name: 'Venn',                    x:   33, z:   22, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Order Field',             x:   54, z:   11, size: 'village' },
    { name: 'Line Camp',               x:   35, z:   31, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Grid Station 1',          x:   20, z:   30, size: 'outpost' },
    { name: 'Grid Station 2',          x:   80, z:   25, size: 'outpost' },
    { name: 'Grid Station 3',          x:   82, z:   60, size: 'outpost' },
    { name: 'Grid Station 4',          x:   20, z:   65, size: 'outpost' },
    { name: 'Grid Station 5',          x:   70, z:   80, size: 'outpost' },
    { name: 'Grid Station 6',          x:   53, z:   38, size: 'outpost' },
    { name: 'Axis Watch',              x:   48, z:   44, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Broken Line',             x:   15, z:   15, size: 'ruin' },
    { name: 'Old Fold Node',           x:   62, z:   38, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Even Table',          x:   65, z:   50, size: 'tavern' },
    { name: 'The Quiet Line',          x:   52, z:   51, size: 'tavern' },
  ],

  drowned: [
    // ─── Cities ───
    { name: 'Deep Reach',              x:   22, z:   11, size: 'city' },
    { name: 'Sunken Port',             x:   69, z:   60, size: 'city' },

    // ─── Towns ───
    { name: 'New Harbor',              x:   76, z:   67, size: 'town' },
    { name: 'West Reach',              x:   27, z:   64, size: 'town' },
    { name: 'Floodmark',               x:   41, z:   17, size: 'town' },

    // ─── Villages / Settlements ───
    { name: 'Lowwater',                x:   22, z:   80, size: 'village' },
    { name: 'Drift Camp',              x:   26, z:   22, size: 'village' },
    { name: 'Salt Edge',               x:   55, z:   24, size: 'village' },

    // ─── Outposts / Forts ───
    { name: 'Tide Watch',              x:   39, z:   58, size: 'outpost' },
    { name: 'Flood Station',           x:   44, z:   28, size: 'outpost' },

    // ─── Ruins ───
    { name: 'The Sunken City',         x:   86, z:   82, size: 'ruin' },
    { name: 'Old Reach',               x:   34, z:   90, size: 'ruin' },
    { name: 'Drowned Gate',            x:   80, z:   56, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Wet Lantern',         x:   47, z:   65, size: 'tavern' },
    { name: 'Last Dock',               x:   32, z:   12, size: 'tavern' },
    { name: 'Salt Line',               x:   30, z:   80, size: 'tavern' },
  ],
}

export function getMapLabels(regionId: string): MapLabel[] {
  return REGION_MAP_LABELS[regionId as RegionId] ?? []
}
