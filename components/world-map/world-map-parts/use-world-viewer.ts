'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import type OpenSeadragon from 'openseadragon'
import { assetBaseUrl, assetUrl } from '@/lib/assets'
import {
  MAP_ZOOM_LIMITS,
  WORLD_MAP_TILE_PREFIX,
  WORLD_REGIONS,
  WORLD_SOURCE,
  fitZoom,
  regionOverlayRect,
  type WorldPoint,
  type WorldRect,
} from '@/lib/world-map/config'
import type { RegionId } from '@/lib/data/regions'
import { fromViewport, regionChartOpacity, toViewport } from './geometry'

export type OsdModule = typeof OpenSeadragon

export interface WorldViewer {
  osd: OsdModule
  viewer: OpenSeadragon.Viewer
  /** `raise` lifts the point above centre by that fraction of the screen height (e.g. above a bottom sheet). */
  flyTo: (point: WorldPoint, zoom: number, raise?: number) => void
  /** Frame a world rect, but never zoom out further than `minZoom` (centres the rect instead). */
  flyToRect: (rect: WorldRect, minZoom?: number) => void
  zoomBy: (factor: number) => void
  home: () => void
  /** Draw this region's chart above its neighbours. */
  raiseRegion: (id: RegionId) => void
  toScreen: (point: WorldPoint) => { x: number; y: number }
  zoom: () => number
}

interface Callbacks {
  /** Every animation frame (zoom may be fractional mid-flight). Keep it cheap. */
  onFrame?: (zoom: number) => void
  /** After the view comes to rest. */
  onSettle?: (zoom: number, center: WorldPoint) => void
  /** A quick click/tap on the map surface (not a drag). */
  onMapClick?: (point: WorldPoint) => void
}

const tileUrl = (layer: string) => `${assetBaseUrl()}/${WORLD_MAP_TILE_PREFIX}/${layer}.dzi`

/**
 * Mounts an OpenSeadragon deep-zoom viewer with the world pyramid and every
 * regional chart pyramid positioned in world space. Regional charts crossfade
 * in by zoom; transparent layers fetch no tiles.
 */
export function useWorldViewer(
  containerRef: RefObject<HTMLDivElement | null>,
  callbacks: Callbacks,
): { api: WorldViewer | null; error: string | null } {
  const [api, setApi] = useState<WorldViewer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cb = useRef(callbacks)
  useEffect(() => {
    cb.current = callbacks
  })

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    let viewer: OpenSeadragon.Viewer | null = null
    let disposed = false

    void import('openseadragon').then(({ default: OSD }) => {
      if (disposed) return
      viewer = OSD({
        element,
        showNavigationControl: false,
        // The WebGL drawer renders the feathered (semi-transparent) chart edges as blocky white steps.
        drawer: 'canvas',
        // Regional charts are semi-transparent at their edges; without rounding, 1px tile overlaps show as hairlines.
        subPixelRoundingForTransparency: { '*': OSD.SUBPIXEL_ROUNDING_OCCURRENCES.ALWAYS },
        crossOriginPolicy: 'Anonymous',
        minZoomLevel: MAP_ZOOM_LIMITS.min,
        maxZoomLevel: MAP_ZOOM_LIMITS.max,
        visibilityRatio: 0.6,
        constrainDuringPan: true,
        animationTime: 0.9,
        springStiffness: 7,
        zoomPerScroll: 1.3,
        zoomPerClick: 2.2,
        blendTime: 0.2,
        imageLoaderLimit: 10,
        gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true, flickEnabled: true, scrollToZoom: true },
        gestureSettingsTouch: { clickToZoom: false, dblClickToZoom: true, pinchToZoom: true, flickEnabled: true },
        showNavigator: true,
        navigatorPosition: 'BOTTOM_RIGHT',
        navigatorAutoFade: false,
        navigatorSizeRatio: 0.15,
        navigatorBackground: '#05080c',
        navigatorBorderColor: 'rgba(212, 168, 75, 0.35)',
        navigatorDisplayRegionColor: '#d4a84b',
      })
      const v = viewer
      const regionItems = new Map<RegionId, OpenSeadragon.TiledImage>()
      let lastOpacity = -1

      const applyFrame = () => {
        const zoom = v.viewport.getZoom(true)
        const opacity = regionChartOpacity(zoom)
        if (Math.abs(opacity - lastOpacity) > 0.005) {
          lastOpacity = opacity
          regionItems.forEach((item) => item.setOpacity(opacity))
        }
        cb.current.onFrame?.(zoom)
      }

      const point = (p: WorldPoint) => new OSD.Point(toViewport(p.x), toViewport(p.y))

      const worldApi: WorldViewer = {
        osd: OSD,
        viewer: v,
        flyTo: (p, zoom, raise = 0) => {
          const z = Math.min(MAP_ZOOM_LIMITS.max, zoom)
          const size = v.viewport.getContainerSize()
          // At zoom z the viewport is 1/z units wide, so its height is (1/z)·(h/w).
          const dy = (raise * size.y) / (z * size.x)
          v.viewport.panTo(new OSD.Point(toViewport(p.x), toViewport(p.y) + dy))
          v.viewport.zoomTo(z)
        },
        flyToRect: (r, minZoom = 0) => {
          const size = v.viewport.getContainerSize()
          if (fitZoom(r, size.y / size.x) >= minZoom) {
            v.viewport.fitBounds(new OSD.Rect(toViewport(r.x), toViewport(r.y), toViewport(r.width), toViewport(r.height)))
            return
          }
          v.viewport.panTo(point({ x: r.x + r.width / 2, y: r.y + r.height / 2 }))
          v.viewport.zoomTo(Math.min(MAP_ZOOM_LIMITS.max, minZoom))
        },
        zoomBy: (factor) => v.viewport.zoomBy(factor),
        home: () => v.viewport.goHome(),
        raiseRegion: (id) => {
          const item = regionItems.get(id)
          if (item) v.world.setItemIndex(item, v.world.getItemCount() - 1)
        },
        toScreen: (p) => v.viewport.pixelFromPoint(point(p), true),
        zoom: () => v.viewport.getZoom(true),
      }
      // Publish only once the world layer is open, so deep-link flights aren't undone by OSD's initial home fit.
      const publish = () => {
        if (!disposed) setApi(worldApi)
      }

      v.addTiledImage({
        tileSource: tileUrl('world'),
        x: 0,
        y: 0,
        width: 1,
        index: 0,
        success: publish,
        error: () => {
          // Tiles not published yet — fall back to the original single image.
          v.addSimpleImage({
            url: assetUrl(WORLD_SOURCE),
            x: 0,
            y: 0,
            width: 1,
            index: 0,
            success: publish,
            error: () => setError('The world map imagery could not be loaded.'),
          })
        },
      })

      for (const layer of WORLD_REGIONS) {
        const rect = regionOverlayRect(layer)
        v.addTiledImage({
          tileSource: tileUrl(`regions/${layer.id}`),
          x: toViewport(rect.x),
          y: toViewport(rect.y),
          width: toViewport(rect.width),
          opacity: 0,
          preload: false,
          success: (event) => {
            const item = (event as unknown as { item: OpenSeadragon.TiledImage }).item
            regionItems.set(layer.id, item)
            item.setOpacity(regionChartOpacity(v.viewport.getZoom(true)))
          },
          error: () => console.warn(`World map: no tiles for region "${layer.id}"`),
        })
      }

      v.addHandler('animation', applyFrame)
      v.addHandler('open', applyFrame)
      v.addHandler('resize', applyFrame)
      v.addHandler('animation-finish', () => {
        const c = v.viewport.getCenter(true)
        cb.current.onSettle?.(v.viewport.getZoom(true), { x: fromViewport(c.x), y: fromViewport(c.y) })
      })
      v.addHandler('canvas-click', (e) => {
        if (!e.quick) return
        const p = v.viewport.pointFromPixel(e.position)
        cb.current.onMapClick?.({ x: fromViewport(p.x), y: fromViewport(p.y) })
      })
    })

    return () => {
      disposed = true
      viewer?.destroy()
      setApi(null)
    }
  }, [containerRef])

  return { api, error }
}
