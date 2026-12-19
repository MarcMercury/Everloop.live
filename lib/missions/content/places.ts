import type { MapLabel } from '@/lib/data/map-labels'
import type { RegionId } from '@/lib/data/regions'

// Map positions (percent of the region map image; x left→right, z top→bottom)
// for directory locations. These take precedence over lib/data/map-labels.ts
// (the world/regional map labels) so mission routing stays stable.
// Placed by reading each region map so towns sit on land, ports on coasts, etc.
export const EXTRA_PLACES: Partial<Record<RegionId, MapLabel[]>> = {
  deyune: [
    // ─── Settlements ───
    { name: 'Karak Camp',            x: 12, z: 47, size: 'village' },
    { name: 'Tovin Encampment',      x: 63, z: 60, size: 'village' },
    { name: 'Red Mile Camp',         x: 87, z: 64, size: 'village' },
    { name: 'Sarn Flats Settlement', x: 79, z: 75, size: 'village' },
    { name: 'Khelt Crossing',        x: 74, z: 55, size: 'village' },
    { name: 'Orun Field Camp',       x: 66, z: 31, size: 'village' },

    // ─── Towns ───
    { name: 'Ashfall Crossing',      x: 38, z: 64, size: 'town' },
    { name: 'Nerin Post',            x: 32, z: 45, size: 'town' },
    { name: 'Vask Hollow',           x: 24, z: 62, size: 'town' },
    { name: 'Telmar Edge',           x: 14, z: 60, size: 'town' },

    // ─── Cities ───
    { name: 'Thorne Reach',          x: 50, z: 33, size: 'city' },
    { name: 'Valen Spur',            x: 20, z: 82, size: 'city' },

    // ─── Outposts / Forts ───
    { name: 'Long Run Watch',        x: 52, z: 66, size: 'outpost' },
    { name: 'East Wind Post',        x: 91, z: 46, size: 'outpost' },
    { name: 'Step Gate Station',     x: 50, z: 90, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Karak Stones',      x: 8,  z: 54, size: 'ruin' },
    { name: 'Broken Teeth Site',     x: 42, z: 57, size: 'ruin' },
    { name: 'First Camp Remains',    x: 24, z: 42, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Long Fire',         x: 56, z: 36, size: 'tavern' },
    { name: 'Step Barrow Forge',     x: 34, z: 70, size: 'tavern' },

    // ─── Key Features ───
    { name: 'The Long Run',          x: 48, z: 49, size: 'landmark' },
    { name: 'The Standing Teeth',    x: 32, z: 54, size: 'landmark' },
    { name: 'Whispering Expanse',    x: 7,  z: 68, size: 'landmark' },
  ],

  ashen: [
    // ─── Villages ───
    { name: 'Emberfall Village',     x: 52, z: 55, size: 'village' },
    { name: 'Korrin Hold',           x: 63, z: 48, size: 'village' },
    { name: 'Blackridge Camp',       x: 80, z: 74, size: 'village' },
    { name: 'Vesta Hollow',          x: 38, z: 60, size: 'village' },

    // ─── Towns ───
    { name: 'Cinder Vale',           x: 60, z: 64, size: 'town' },
    { name: 'Rookforge',             x: 12, z: 77, size: 'town' },
    { name: 'Taldrin Pass',          x: 36, z: 43, size: 'town' },

    // ─── Cities ───
    { name: 'Ironmark',              x: 55, z: 75, size: 'city' },
    { name: 'Varr Keep',             x: 51, z: 90, size: 'city' },

    // ─── Outposts / Forts ───
    { name: 'Spine Watch',           x: 48, z: 37, size: 'outpost' },
    { name: 'Furnace Post',          x: 85, z: 62, size: 'outpost' },
    { name: 'High Ash Station',      x: 76, z: 32, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Varr',              x: 57, z: 93, size: 'ruin' },
    { name: 'Burnt Gate',            x: 9,  z: 52, size: 'ruin' },
    { name: 'Deep Core Site',        x: 22, z: 64, size: 'ruin' },

    // ─── Taverns / Armories ───
    { name: 'The Ash Line',          x: 67, z: 60, size: 'tavern' },
    { name: 'Black Hammer Forge',    x: 90, z: 70, size: 'tavern' },
    { name: 'Red Barrel House',      x: 63, z: 80, size: 'tavern' },
  ],

  virelay: [
    // ─── Villages ───
    { name: 'Lowtide',               x: 14, z: 59, size: 'village' },
    { name: 'Marrow Bay',            x: 27, z: 66, size: 'village' },
    { name: 'East Dock',             x: 84, z: 56, size: 'village' },
    { name: 'Halven Shore',          x: 8,  z: 63, size: 'village' },

    // ─── Towns ───
    { name: 'Kelport',               x: 48, z: 53, size: 'town' },
    { name: 'Darnis Bay',            x: 57, z: 74, size: 'town' },
    { name: 'Coris Reach',           x: 12, z: 71, size: 'town' },

    // ─── Cities ───
    { name: 'Virelay',               x: 37, z: 58, size: 'city' },

    // ─── Outposts / Forts ───
    { name: 'Cliffwatch',            x: 36, z: 46, size: 'outpost' },
    { name: 'Harbor Post 3',         x: 54, z: 59, size: 'outpost' },
    { name: 'Tide Gate',             x: 22, z: 52, size: 'outpost' },

    // ─── Ruins / Anomalies ───
    { name: 'The Drowned City',      x: 32, z: 70, size: 'ruin' },
    { name: 'Old Harbor',            x: 35, z: 64, size: 'ruin' },

    // ─── Taverns ───
    { name: 'The Salt House',        x: 52, z: 47, size: 'tavern' },
    { name: 'Broken Mast',           x: 31, z: 59, size: 'tavern' },
    { name: 'Low Lantern',           x: 18, z: 70, size: 'tavern' },
  ],

  varnhalt: [
    // ─── Villages ───
    { name: 'Talon Ridge Camp',      x: 31, z: 53, size: 'village' },
    { name: 'Brack Hollow',          x: 40, z: 82, size: 'village' },
    { name: 'Pine Run',              x: 56, z: 85, size: 'village' },

    // ─── Towns ───
    { name: 'West Varnhalt',         x: 38, z: 47, size: 'town' },
    { name: 'Drellin Post',          x: 28, z: 60, size: 'town' },
    { name: 'Korr Field',            x: 76, z: 71, size: 'town' },

    // ─── Cities ───
    { name: 'High Ridge Market',     x: 74, z: 51, size: 'city' },
    { name: 'Farpoint',              x: 67, z: 89, size: 'city' },

    // ─── Outposts / Forts ───
    { name: 'North Watch',           x: 60, z: 41, size: 'outpost' },
    { name: 'Timber Post',           x: 62, z: 82, size: 'outpost' },
    { name: 'Ridge Line Station',    x: 64, z: 76, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Varnhalt',          x: 52, z: 41, size: 'ruin' },
    { name: 'Burn Camp Site',        x: 22, z: 66, size: 'ruin' },
    { name: 'Stone Line Remains',    x: 48, z: 64, size: 'ruin' },

    // ─── Taverns ───
    { name: 'The Split Table',       x: 51, z: 55, size: 'tavern' },
    { name: 'Red Knife Tavern',      x: 33, z: 43, size: 'tavern' },
    { name: 'Last Light',            x: 75, z: 93, size: 'tavern' },

    // ─── Key Location ───
    { name: 'The Black Stone Tower', x: 89, z: 52, size: 'landmark' },
  ],

  bellroot: [
    // ─── Ruins ───
    { name: 'Triumvirate Chapel',    x: 42, z: 45, size: 'ruin' },
    { name: 'The Bound Chamber',     x: 57, z: 58, size: 'ruin' },

    // ─── Landmarks ───
    { name: "Watcher's Hill",        x: 38, z: 50, size: 'landmark' },
    { name: 'The Gorge',             x: 56, z: 52, size: 'landmark' },
    { name: 'The Hollow Vale',       x: 28, z: 80, size: 'landmark' },
    { name: 'The Bramble Hills',     x: 50, z: 26, size: 'landmark' },
  ],

  glass: [
    // ─── Settlements ───
    { name: 'Shard Camp',            x: 76, z: 68, size: 'village' },
    { name: 'Mirror Post',           x: 69, z: 60, size: 'village' },
    { name: 'Drylight Camp',         x: 80, z: 88, size: 'village' },

    // ─── Towns ───
    { name: 'Glass Reach',           x: 59, z: 55, size: 'town' },
    { name: 'Twinmark',              x: 64, z: 74, size: 'town' },
    { name: 'Clearline',             x: 90, z: 56, size: 'town' },

    // ─── Cities ───
    { name: 'Prism City',            x: 27, z: 64, size: 'city' },
    { name: 'Vell Glass',            x: 19, z: 79, size: 'city' },

    // ─── Outposts ───
    { name: 'Reflection Station',    x: 36, z: 32, size: 'outpost' },
    { name: 'West Mirror Post',      x: 7,  z: 43, size: 'outpost' },

    // ─── Ruins ───
    { name: 'Old Prism',             x: 12, z: 70, size: 'ruin' },
    { name: 'Split Site',            x: 32, z: 74, size: 'ruin' },
    { name: 'Echo Ruins',            x: 52, z: 80, size: 'ruin' },

    // ─── Taverns ───
    { name: 'The Second Face',       x: 64, z: 50, size: 'tavern' },
    { name: 'Clear Glass House',     x: 88, z: 63, size: 'tavern' },
  ],
}
