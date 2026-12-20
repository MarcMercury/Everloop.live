'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { toast } from '@/components/ui/sonner'
import { Button } from '@/components/ui/button'
import { BookMarked, Pencil, Play, RotateCcw, X, CheckCircle2, AlertTriangle } from 'lucide-react'
import {
  advanceSessionInk,
  getQuestInk,
  getSessionInk,
  resetSessionInk,
  saveQuestInk,
  validateQuestInk,
  type SaveInkResult,
  type SessionInkStatus,
} from '@/lib/actions/quest-ink'
import { INK_STARTER } from '@/lib/quests/ink-starter'
import { confirmDialog } from '@/components/ui/confirm-dialog'

interface Props {
  questId: string
  sessionId: string | null
}

/**
 * DM "Story Thread" tab: author an ink script for the quest and step through
 * it live. Each step posts the passage to the session log for players.
 */
export function InkStoryPanel({ questId, sessionId }: Props) {
  const [status, setStatus] = useState<SessionInkStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [announce, setAnnounce] = useState(true)
  const [pending, startTransition] = useTransition()

  const refresh = useCallback(async () => {
    if (!sessionId) return
    const res = await getSessionInk(sessionId)
    if (res.success) {
      setStatus(res.status)
      setError(null)
    } else {
      setError(res.error)
    }
  }, [sessionId])

  useEffect(() => {
    let cancelled = false
    if (sessionId) {
      getSessionInk(sessionId).then((res) => {
        if (cancelled) return
        if (res.success) setStatus(res.status)
        else setError(res.error)
      })
    }
    return () => { cancelled = true }
  }, [sessionId])

  function advance(choiceIndex?: number) {
    if (!sessionId) return
    startTransition(async () => {
      const res = await advanceSessionInk(sessionId, { choiceIndex, announceChoices: announce })
      if (res.success) setStatus(res.status)
      else toast.error(res.error)
    })
  }

  async function restart() {
    if (!sessionId) return
    if (!(await confirmDialog({ description: 'Restart the story thread from the beginning?', destructive: true }))) return
    startTransition(async () => {
      const res = await resetSessionInk(sessionId)
      if (!res.success) {
        toast.error(res.error)
        return
      }
      await refresh()
      toast.success('Thread reset — start it when ready.')
    })
  }

  const current = status?.current

  return (
    <div className="flex-1 flex flex-col p-4 gap-3 overflow-y-auto">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-serif text-parchment flex items-center gap-1.5">
          <BookMarked className="w-4 h-4 text-gold" /> Story Thread
        </h3>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditorOpen(true)}>
          <Pencil className="w-3.5 h-3.5 mr-1" /> Script
        </Button>
      </div>

      {error && <p className="text-xs text-amber-300 whitespace-pre-wrap">{error}</p>}

      {!sessionId && (
        <p className="text-xs text-parchment-muted">Start a session to play the thread. You can write the script any time.</p>
      )}

      {sessionId && status && !status.hasScript && (
        <p className="text-xs text-parchment-muted">
          No script yet. Write branching narration in ink, then play it here — each passage posts to the session log.
        </p>
      )}

      {sessionId && status?.hasScript && !status.playable && (
        <p className="text-xs text-amber-300">The saved script has errors. Open the editor to fix them.</p>
      )}

      {sessionId && status?.stale && (
        <div className="text-xs text-amber-300 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          The script changed after this thread started. Restart to play the new version.
        </div>
      )}

      {sessionId && status?.playable && (
        <>
          {current && current.lines.length > 0 && (
            <div className="rounded-md border border-gold/10 bg-charcoal-950/40 p-3 text-xs text-parchment space-y-1.5 max-h-56 overflow-y-auto">
              {current.lines.map((l, i) => (
                <p key={i}>
                  {l.text}
                  {l.tags.length > 0 && <span className="text-gold/60 ml-1">#{l.tags.join(' #')}</span>}
                </p>
              ))}
            </div>
          )}

          {!status.started && (
            <Button size="sm" onClick={() => advance()} disabled={pending}>
              <Play className="w-3.5 h-3.5 mr-1" /> Begin the thread
            </Button>
          )}

          {status.started && !status.stale && current && current.choices.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-parchment-muted">The party chooses</div>
              {current.choices.map((c) => (
                <button
                  key={c.index}
                  type="button"
                  disabled={pending}
                  onClick={() => advance(c.index)}
                  className="w-full text-left text-xs px-3 py-2 rounded-md border border-gold/15 bg-teal-rich/40 text-parchment hover:border-gold/40 disabled:opacity-50"
                >
                  {c.text}
                </button>
              ))}
            </div>
          )}

          {status.started && current?.ended && (
            <p className="text-xs text-parchment-muted italic">The thread has ended.</p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <label className="flex items-center gap-1.5 text-[11px] text-parchment-muted">
              <input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} />
              Show choices to players
            </label>
            {status.started && (
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={restart} disabled={pending}>
                <RotateCcw className="w-3.5 h-3.5 mr-1" /> Restart
              </Button>
            )}
          </div>
        </>
      )}

      {editorOpen && (
        <InkEditor
          questId={questId}
          onClose={() => setEditorOpen(false)}
          onSaved={refresh}
        />
      )}
    </div>
  )
}

function InkEditor({ questId, onClose, onSaved }: { questId: string; onClose: () => void; onSaved: () => void }) {
  const [source, setSource] = useState<string | null>(null)
  const [result, setResult] = useState<SaveInkResult | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false
    getQuestInk(questId).then((res) => {
      if (cancelled) return
      if (!res.success) {
        setLoadError(res.error)
        setSource('')
      } else {
        setSource(res.script?.source || INK_STARTER)
        setDirty(!res.script)
      }
    })
    return () => { cancelled = true }
  }, [questId])

  function validate() {
    if (source === null) return
    startTransition(async () => setResult(await validateQuestInk(questId, source)))
  }

  function save() {
    if (source === null) return
    startTransition(async () => {
      const res = await saveQuestInk(questId, source)
      setResult(res)
      if (!res.success) {
        toast.error(res.error ?? 'Save failed')
        return
      }
      setDirty(false)
      onSaved()
      if (res.compiled) toast.success('Script saved — ready to play.')
      else toast.warning('Saved as a draft — fix the errors to make it playable.')
    })
  }

  async function close() {
    if (dirty && !(await confirmDialog({ description: 'Discard unsaved changes to the script?', destructive: true }))) return
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 bg-charcoal-950/90 backdrop-blur-sm flex flex-col p-4 md:p-8" role="dialog" aria-label="Story thread script editor">
      <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
        <div>
          <h2 className="font-serif text-xl text-parchment">Story Thread Script</h2>
          <p className="text-xs text-parchment-muted">
            Written in{' '}
            <a href="https://github.com/inkle/ink/blob/master/Documentation/WritingWithInk.md" target="_blank" rel="noopener noreferrer" className="underline hover:text-gold">ink</a>.
            {' '}Only you can see this script; players see passages as you play them.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={validate} disabled={pending || source === null}>Check</Button>
          <Button size="sm" onClick={save} disabled={pending || source === null || !!loadError}>Save</Button>
          <Button size="sm" variant="ghost" onClick={close} aria-label="Close editor"><X className="w-4 h-4" /></Button>
        </div>
      </div>

      {loadError && <p className="text-sm text-amber-300 mb-2">{loadError}</p>}

      <div className="flex-1 grid lg:grid-cols-[1fr_20rem] gap-4 min-h-0">
        <textarea
          value={source ?? 'Loading…'}
          disabled={source === null}
          onChange={(e) => { setSource(e.target.value); setDirty(true) }}
          spellCheck={false}
          className="w-full h-full min-h-80 resize-none rounded-md bg-charcoal-900 border border-gold/15 p-3 font-mono text-sm text-parchment focus:outline-hidden focus:border-gold/40"
        />
        <div className="overflow-y-auto text-xs space-y-3">
          {!result && <p className="text-parchment-muted">Press <strong>Check</strong> to compile without saving.</p>}
          {result?.success && result.compiled && (
            <p className="text-emerald-300 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Compiles cleanly.</p>
          )}
          {result && !result.success && <p className="text-rose-300">{result.error}</p>}
          <IssueList title="Errors" items={result?.errors} tone="text-rose-300" />
          <IssueList title="Warnings" items={result?.warnings} tone="text-amber-300" />
          <IssueList title="TODOs" items={result?.todos} tone="text-parchment-muted" />
        </div>
      </div>
    </div>
  )
}

function IssueList({ title, items, tone }: { title: string; items?: string[]; tone: string }) {
  if (!items?.length) return null
  return (
    <div>
      <div className="uppercase tracking-wider text-parchment-muted/70 mb-1">{title}</div>
      <ul className={`space-y-1 ${tone}`}>
        {items.map((m, i) => <li key={i} className="font-mono break-words">{m}</li>)}
      </ul>
    </div>
  )
}
