import { redirect } from 'next/navigation'
import { getUser } from '@/lib/supabase/cached'
import Campaign from './campaign'

export const metadata = { title: 'Missions · The Eight Fares' }

export default async function Missions() {
  const user = await getUser()
  if (!user) redirect('/login?redirect=/missions')
  return <Campaign key={user.id} saveKey={'everloop:eight-fares:v1:' + user.id} />
}
