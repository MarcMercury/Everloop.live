'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { WorldPoint, WorldRect } from '@/lib/world-map/config'
import { toViewport } from './geometry'
import type { WorldViewer } from './use-world-viewer'

interface OsdOverlayProps {
  api: WorldViewer
  /** Anchor point (host is zero-sized; centre children on it with CSS). */
  at?: WorldPoint
  /** Or a world rectangle the host is stretched over. */
  rect?: WorldRect
  /** Applied to the React-owned element inside the OSD host. */
  className?: string
  /** Rendered as data-* attributes on that element. */
  data?: Record<string, string | number>
  children: ReactNode
}

/**
 * Renders React children into an OpenSeadragon overlay host, so OSD keeps it
 * pinned to world coordinates while React owns everything inside it.
 */
export function OsdOverlay({ api, at, rect, className, data, children }: OsdOverlayProps) {
  const [host] = useState(() => document.createElement('div'))
  const x = at?.x ?? rect?.x ?? 0
  const y = at?.y ?? rect?.y ?? 0
  const w = rect?.width
  const h = rect?.height

  useEffect(() => {
    const { osd, viewer } = api
    const location =
      w !== undefined && h !== undefined
        ? new osd.Rect(toViewport(x), toViewport(y), toViewport(w), toViewport(h))
        : new osd.Point(toViewport(x), toViewport(y))
    viewer.addOverlay({ element: host, location, placement: osd.Placement.TOP_LEFT, checkResize: false })
    return () => {
      viewer.removeOverlay(host)
    }
  }, [api, host, x, y, w, h])

  const attrs = Object.fromEntries(
    Object.entries(data ?? {}).map(([k, v]) => [`data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, String(v)]),
  )

  return createPortal(
    <div className={className} {...attrs}>
      {children}
    </div>,
    host,
  )
}
