'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

// Lazy media for Missions. Art/voice/sfx are generated server-side once per
// content key and cached for every player; this hook just asks for what the
// current screen needs and remembers the URLs.

interface ArtQueue {
  known: Set<string>
  inflight: Set<string>
  failed: Set<string>
  waiting: string[]
  active: number
}

function drain(q: ArtQueue, onUrl: (key: string, url: string) => void) {
  while (q.active < 2 && q.waiting.length) {
    const key = q.waiting.shift()!
    q.active++
    fetch('/api/missions/art', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as { url?: string }
        if (body.url) {
          q.known.add(key)
          onUrl(key, body.url)
        }
        else if (res.status === 202) setTimeout(() => q.inflight.delete(key), 15_000)
        else q.failed.add(key)
      })
      .catch(() => q.failed.add(key))
      .finally(() => {
        q.active--
        drain(q, onUrl)
      })
  }
}

export function useMissionArt(initial: Record<string, string>) {
  const [art, setArt] = useState(initial)
  const queue = useRef<ArtQueue>({ known: new Set(Object.keys(initial)), inflight: new Set(), failed: new Set(), waiting: [], active: 0 })

  const want = useCallback((keys: Array<string | null | undefined>) => {
    const q = queue.current
    for (const key of keys) {
      if (!key || q.known.has(key) || q.inflight.has(key) || q.failed.has(key)) continue
      q.inflight.add(key)
      q.waiting.push(key)
    }
    drain(q, (key, url) => setArt((a) => ({ ...a, [key]: url })))
  }, [])

  const merge = useCallback((more: Record<string, string> | undefined) => {
    if (!more || !Object.keys(more).length) return
    for (const key of Object.keys(more)) queue.current.known.add(key)
    setArt((a) => ({ ...a, ...more }))
  }, [])

  return { art, want, merge }
}

async function fetchUrl(url: string, init?: RequestInit): Promise<string | null> {
  try {
    const res = await fetch(url, init)
    const body = (await res.json()) as { url?: string }
    return body.url ?? null
  } catch {
    return null
  }
}

export function useMissionAudio(region: string, enabled: boolean) {
  const ambience = useRef<HTMLAudioElement | null>(null)
  const sfxCache = useRef(new Map<string, string | null>())
  const [credit, setCredit] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    fetch(`/api/missions/ambience?region=${region}`)
      .then((r) => r.json() as Promise<{ url?: string; credit?: string }>)
      .then((body) => {
        if (cancelled || !body.url) return
        ambience.current?.pause()
        const el = new Audio(body.url)
        el.loop = true
        el.volume = 0.25
        el.play().catch(() => undefined)
        ambience.current = el
        setCredit(body.credit ?? null)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      ambience.current?.pause()
      ambience.current = null
    }
  }, [region, enabled])

  const sfx = useCallback(
    async (name: string) => {
      if (!enabled) return
      if (!sfxCache.current.has(name)) sfxCache.current.set(name, await fetchUrl(`/api/missions/sfx?name=${name}`))
      const url = sfxCache.current.get(name)
      if (url) {
        const el = new Audio(url)
        el.volume = 0.5
        el.play().catch(() => undefined)
      }
    },
    [enabled],
  )

  const speak = useCallback(async (key: string) => {
    const url = await fetchUrl('/api/missions/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    })
    if (url) {
      if (ambience.current) ambience.current.volume = 0.08
      const el = new Audio(url)
      el.onended = () => {
        if (ambience.current) ambience.current.volume = 0.25
      }
      el.play().catch(() => undefined)
    }
    return Boolean(url)
  }, [])

  return { sfx, speak, credit: enabled ? credit : null }
}
