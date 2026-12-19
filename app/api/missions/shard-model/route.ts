import { NextResponse } from 'next/server'
import { z } from 'zod'
import { parseBody } from '@/lib/api/parse-body'
import { createTextTo3DPreview, getMeshyTask } from '@/lib/meshy'
import { INDEX } from '@/lib/missions/content'
import { finishMedia, getMediaRow, missionAdmin, modelPrompt, storagePath, uploadMedia } from '@/lib/missions/media'
import { loadSave } from '@/lib/missions/saves'
import { rateLimitResponse } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'

export const maxDuration = 120

const Body = z.object({ arc: z.string().min(3).max(60) })

/**
 * 3D model of a claimed Shard (Meshy text-to-3D). The first claimer starts the
 * task; every later call polls it, and once finished the .glb is copied into
 * Storage so Meshy's expiring URLs are never shown to players.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const parsed = await parseBody(request, Body)
  if (!parsed.ok) return parsed.response

  const arc = INDEX.arcs.get(parsed.data.arc)
  const prompt = modelPrompt(parsed.data.arc)
  if (!arc || !prompt) return NextResponse.json({ error: 'Unknown Shard' }, { status: 400 })
  const { save } = await loadSave(user.id)
  if (!save.regions[arc.region].claimed.includes(arc.value.id)) return NextResponse.json({ error: 'You have not claimed this Shard' }, { status: 403 })

  const key = `model:${arc.value.id}`
  const row = await getMediaRow(key)
  if (row?.status === 'ready' && row.url) return NextResponse.json({ url: row.url })

  const taskId = typeof row?.meta.taskId === 'string' ? row.meta.taskId : null
  if (row?.status === 'pending' && taskId) {
    try {
      const task = await getMeshyTask(taskId, 'text-to-3d')
      if (task.status === 'SUCCEEDED' && task.model_urls?.glb) {
        const glb = Buffer.from(await (await fetch(task.model_urls.glb)).arrayBuffer())
        const url = await uploadMedia(storagePath(key, 'glb'), glb, 'model/gltf-binary')
        await finishMedia(key, { status: 'ready', url })
        return NextResponse.json({ url })
      }
      if (task.status === 'FAILED' || task.status === 'CANCELED') {
        await finishMedia(key, { status: 'failed', meta: { taskId: null } })
        return NextResponse.json({ error: 'The Shard would not take shape. Try again later.' }, { status: 502 })
      }
      return NextResponse.json({ pending: true, progress: task.progress ?? 0 }, { status: 202 })
    } catch {
      return NextResponse.json({ pending: true, progress: 0 }, { status: 202 })
    }
  }

  if (!process.env.MESHY_API_KEY) return NextResponse.json({ error: '3D is not configured' }, { status: 503 })
  const limited = await rateLimitResponse(supabase, user.id, 'ai:3d', 'mission-shard-model')
  if (limited) return limited
  try {
    const id = await createTextTo3DPreview({ mode: 'preview', prompt, ai_model: 'latest', should_remesh: true, target_polycount: 30000 })
    await missionAdmin()
      .from('mission_media')
      .upsert({ key, kind: 'model', status: 'pending', meta: { taskId: id }, updated_at: new Date().toISOString() })
    return NextResponse.json({ pending: true, progress: 0 }, { status: 202 })
  } catch {
    return NextResponse.json({ error: 'The Shard would not take shape. Try again later.' }, { status: 502 })
  }
}
