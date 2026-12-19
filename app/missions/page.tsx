import { redirect } from 'next/navigation'
import { getMissionState } from '@/lib/actions/missions'
import { getUser } from '@/lib/supabase/cached'
import { MissionsGame } from './missions-game'

export const metadata = {
  title: 'Missions · The Eight Fares',
  description: 'Walk eight travelers across the regions of the Everloop and follow the pull of the Shards.',
}

export default async function MissionsPage() {
  const user = await getUser()
  if (!user) redirect('/login?redirected=true&redirect=/missions')
  const state = await getMissionState()
  if (!state.ok || !state.view) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="font-serif text-3xl text-parchment">The ferry has not arrived</h1>
        <p className="mt-3 text-parchment-muted">{state.error ?? 'Missions could not be loaded. Try again in a moment.'}</p>
      </div>
    )
  }
  return <MissionsGame key={user.id} initial={{ ...state, view: state.view }} />
}
