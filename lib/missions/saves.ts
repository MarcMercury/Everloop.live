import 'server-only'
import { randomUUID } from 'node:crypto'
import { newSave, parseSave } from './engine'
import { missionAdmin } from './media'
import type { MissionSave } from './types'

export async function loadSave(userId: string): Promise<{ save: MissionSave; version: number }> {
  const admin = missionAdmin()
  const { data, error } = await admin.from('mission_saves').select('state, version').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(`Could not load your journey: ${error.message}`)
  const row = data as { state: unknown; version: number } | null
  if (row) {
    try {
      return { save: parseSave(row.state), version: row.version }
    } catch {
      // Unreadable (pre-v2) save: start fresh rather than lock the player out.
    }
  }
  const save = newSave(randomUUID())
  const { error: insertError } = await admin
    .from('mission_saves')
    .upsert({ user_id: userId, state: save, version: (row?.version ?? 0) + 1, updated_at: new Date().toISOString() })
  if (insertError) throw new Error(`Could not start your journey: ${insertError.message}`)
  return { save, version: (row?.version ?? 0) + 1 }
}

export async function storeSave(userId: string, save: MissionSave, version: number): Promise<boolean> {
  const { data, error } = await missionAdmin()
    .from('mission_saves')
    .update({ state: save, version: version + 1, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('version', version)
    .select('user_id')
  if (error) throw new Error(`Could not save your journey: ${error.message}`)
  return Boolean(data?.length)
}
