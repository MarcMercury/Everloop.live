import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getUser, getProfile } from '@/lib/supabase/cached'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { 
  ExternalLink,
  Swords,
  Users,
  Shield,
  Crown,
  Plus
} from 'lucide-react'
import { GAME_MODE_INFO } from '@/types/quest'
import type { GameMode } from '@/types/quest'
import type { PlayerCharacter } from '@/types/player-character'
import { DeleteStoryButton } from './delete-story-button'

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>

export const metadata = {
  title: 'My Dashboard | Everloop',
  description: 'Manage your quests and track your progress in the Everloop universe',
}

interface DashboardQuest {
  id: string
  title: string
  slug: string
  description: string | null
  dm_id: string
  game_mode: string
  status: string
  max_players: number
  session_count: number
  updated_at: string
  dm: { id: string; username: string; display_name: string | null; avatar_url: string | null } | null
}

async function getUserQuests(supabase: SupabaseServerClient, userId: string) {
  // Quests I DM
  const { data: dmQuests } = await supabase
    .from('quests')
    .select('id, title, slug, description, dm_id, game_mode, status, max_players, session_count, updated_at, dm:profiles!quests_dm_id_fkey(id, username, display_name, avatar_url)')
    .eq('dm_id', userId)
    .order('updated_at', { ascending: false })

  // Quests I'm a player in
  const { data: playerEntries } = await supabase
    .from('quest_players')
    .select('quest_id')
    .eq('user_id', userId)
    .in('status', ['pending', 'accepted'])

  let playerQuests: DashboardQuest[] = []
  if (playerEntries && playerEntries.length > 0) {
    const ids = (playerEntries as unknown as { quest_id: string }[]).map(p => p.quest_id)
    const { data } = await supabase
      .from('quests')
      .select('id, title, slug, description, dm_id, game_mode, status, max_players, session_count, updated_at, dm:profiles!quests_dm_id_fkey(id, username, display_name, avatar_url)')
      .in('id', ids)
      .order('updated_at', { ascending: false })
    playerQuests = (data ?? []) as unknown as DashboardQuest[]
  }

  const dmList = (dmQuests ?? []) as unknown as DashboardQuest[]
  // Tag which are DM'd vs played
  const dmd = dmList.map(c => ({ ...c, isDm: true }))
  const played = playerQuests.filter(c => !dmList.some(d => d.id === c.id)).map(c => ({ ...c, isDm: false }))

  return { dmd, played }
}

async function getUserCharacters(supabase: SupabaseServerClient, userId: string) {
  const { data } = await supabase
    .from('player_characters')
    .select('id, name, race, class, level, current_hp, max_hp, armor_class, is_active, portrait_url, theme_color, campaign_name, updated_at')
    .eq('user_id', userId)
    .order('is_active', { ascending: false })
    .order('updated_at', { ascending: false })

  return (data ?? []) as unknown as Pick<PlayerCharacter, 'id' | 'name' | 'race' | 'class' | 'level' | 'current_hp' | 'max_hp' | 'armor_class' | 'is_active' | 'portrait_url' | 'theme_color' | 'campaign_name' | 'updated_at'>[]
}

interface LegacyStory {
  id: string
  title: string
  slug: string
  canon_status: string
  word_count: number | null
  updated_at: string
}

// The writing studio is retired; authors keep read access to what they wrote.
async function getUserStories(supabase: SupabaseServerClient, userId: string) {
  const { data } = await supabase
    .from('stories')
    .select('id, title, slug, canon_status, word_count, updated_at')
    .eq('author_id', userId)
    .order('updated_at', { ascending: false })
  return (data ?? []) as unknown as LegacyStory[]
}

const STORY_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Awaiting review',
  under_review: 'Under review',
  revision_requested: 'Revision requested',
  approved: 'Published',
  canonical: 'Published',
  rejected: 'Not accepted',
}

function getStatusBadge(status: string) {
  const map: Record<string, { color: string; label: string }> = {
    draft: { color: 'bg-slate-500/20 text-slate-400 border-slate-500/30', label: 'Draft' },
    lobby: { color: 'bg-sky-500/20 text-sky-400 border-sky-500/30', label: 'Lobby' },
    ready: { color: 'bg-amber-500/20 text-amber-400 border-amber-500/30', label: 'Ready' },
    active: { color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', label: 'Active' },
    paused: { color: 'bg-amber-500/20 text-amber-400 border-amber-500/30', label: 'Paused' },
    complete: { color: 'bg-gold/20 text-gold border-gold/30', label: 'Complete' },
    archived: { color: 'bg-slate-500/20 text-slate-400 border-slate-500/30', label: 'Archived' },
    recruiting: { color: 'bg-sky-500/20 text-sky-400 border-sky-500/30', label: 'Recruiting' },
    in_progress: { color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', label: 'In Progress' },
  }
  const info = map[status] || { color: 'bg-slate-500/20 text-slate-400 border-slate-500/30', label: status }
  return <Badge className={info.color}>{info.label}</Badge>
}

function QuestRow({ campaign, isDm }: { campaign: DashboardQuest; isDm: boolean }) {
  const modeInfo = GAME_MODE_INFO[campaign.game_mode as GameMode]
  return (
    <div className="flex items-center justify-between p-4 rounded-lg bg-teal-rich/30 border border-gold/10 hover:border-gold/20 transition-colors">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-lg text-parchment truncate">{campaign.title}</h3>
          {isDm && (
            <Badge className="bg-gold/20 text-gold border-gold/30 text-xs gap-1">
              <Crown className="w-3 h-3" />
              DM
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-3 mt-1 text-sm text-parchment-muted">
          {modeInfo && <span>{modeInfo.icon} {modeInfo.name}</span>}
          {getStatusBadge(campaign.status)}
          <span>{campaign.session_count} sessions</span>
          {!isDm && campaign.dm && (
            <span>DM: {campaign.dm.display_name || campaign.dm.username}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 ml-4">
        <Link href={`/quests/${campaign.slug}`}>
          <Button variant="outline" size="sm" className="gap-1">
            <ExternalLink className="w-3 h-3" />
            Open
          </Button>
        </Link>
      </div>
    </div>
  )
}

function CharacterRow({ character }: { character: Pick<PlayerCharacter, 'id' | 'name' | 'race' | 'class' | 'level' | 'current_hp' | 'max_hp' | 'armor_class' | 'is_active' | 'portrait_url' | 'theme_color' | 'campaign_name' | 'updated_at'> }) {
  return (
    <div className="flex items-center justify-between p-4 rounded-lg bg-teal-rich/30 border border-gold/10 hover:border-gold/20 transition-colors">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {character.portrait_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-supplied portrait URL from arbitrary hosts
          <img src={character.portrait_url} alt={character.name} className="w-10 h-10 rounded-full border border-gold/20 object-cover" />
        ) : (
          <div className="w-10 h-10 rounded-full border border-gold/20 flex items-center justify-center" style={{ backgroundColor: character.theme_color || '#1a3a3a' }}>
            <Shield className="w-5 h-5 text-parchment-muted" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-serif text-lg text-parchment truncate">{character.name}</h3>
            {character.is_active && <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-xs">Active</Badge>}
          </div>
          <div className="flex items-center gap-3 text-sm text-parchment-muted">
            <span>Lvl {character.level} {character.race} {character.class}</span>
            <span>HP {character.current_hp}/{character.max_hp}</span>
            <span>AC {character.armor_class}</span>
            {character.campaign_name && <span className="truncate">• {character.campaign_name}</span>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 ml-4">
        <Link href={`/player-deck/${character.id}`}>
          <Button variant="outline" size="sm" className="gap-1">
            <ExternalLink className="w-3 h-3" />
            View
          </Button>
        </Link>
      </div>
    </div>
  )
}

export default async function DashboardPage() {
  const user = await getUser()
  
  if (!user) {
    redirect('/login?redirected=true')
  }
  
  // Use cached profile (same as Navbar — zero extra calls)
  const cachedProfile = await getProfile()
  const displayName = cachedProfile?.display_name || cachedProfile?.username || 'Adventurer'
  
  // Single shared client for all dashboard queries
  const supabase = await createClient()
  
  const [campaigns, characters, stories] = await Promise.all([
    getUserQuests(supabase, user.id),
    getUserCharacters(supabase, user.id),
    getUserStories(supabase, user.id),
  ])
  
  const allQuests = [...campaigns.dmd, ...campaigns.played]
  const totalCharacters = characters.length

  const playingContent = (
    <>
      {/* Playing Stats Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-gold/10">
                <Swords className="w-5 h-5 text-gold" />
              </div>
              <div>
                <p className="text-2xl font-serif text-parchment">{allQuests.length}</p>
                <p className="text-xs text-parchment-muted">Total Quests</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10">
                <Crown className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-2xl font-serif text-parchment">{campaigns.dmd.length}</p>
                <p className="text-xs text-parchment-muted">As DM</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-sky-500/10">
                <Users className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <p className="text-2xl font-serif text-parchment">{campaigns.played.length}</p>
                <p className="text-xs text-parchment-muted">As Player</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/10">
                <Shield className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <p className="text-2xl font-serif text-parchment">{totalCharacters}</p>
                <p className="text-xs text-parchment-muted">Characters</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quests Section */}
      <div className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-serif text-parchment">My Quests</h2>
          <Link href="/quests/create">
            <Button variant="outline" size="sm" className="gap-1">
              <Plus className="w-3 h-3" />
              New Quest
            </Button>
          </Link>
        </div>
        
        {allQuests.length > 0 ? (
          <div className="space-y-3">
            {campaigns.dmd.map(c => (
              <QuestRow key={c.id} campaign={c} isDm={true} />
            ))}
            {campaigns.played.map(c => (
              <QuestRow key={c.id} campaign={c} isDm={false} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <Swords className="w-12 h-12 mx-auto mb-4 text-parchment-muted/50" />
            <h3 className="font-serif text-lg text-parchment mb-2">No Quests Yet</h3>
            <p className="text-parchment-muted text-sm mb-4">Create or join a campaign to begin your adventure.</p>
            <div className="flex gap-3 justify-center">
              <Link href="/quests/create">
                <Button variant="outline" className="gap-1">
                  <Plus className="w-4 h-4" />
                  Create Quest
                </Button>
              </Link>
              <Link href="/quests">
                <Button variant="outline" className="gap-1">
                  <Users className="w-4 h-4" />
                  Browse Quests
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Characters Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-serif text-parchment">My Characters</h2>
          <Link href="/player-deck/create">
            <Button variant="outline" size="sm" className="gap-1">
              <Plus className="w-3 h-3" />
              New Character
            </Button>
          </Link>
        </div>

        {characters.length > 0 ? (
          <div className="space-y-3">
            {characters.map(c => (
              <CharacterRow key={c.id} character={c} />
            ))}
          </div>
        ) : (
          <div className="text-center py-12">
            <Shield className="w-12 h-12 mx-auto mb-4 text-parchment-muted/50" />
            <h3 className="font-serif text-lg text-parchment mb-2">No Characters Yet</h3>
            <p className="text-parchment-muted text-sm mb-4">Create a character to join campaigns.</p>
            <Link href="/player-deck/create">
              <Button variant="outline" className="gap-1">
                <Plus className="w-4 h-4" />
                Create Character
              </Button>
            </Link>
          </div>
        )}
      </div>
    </>
  )

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-6 py-12">
        {/* Welcome & Page Title */}
        <div className="mb-10">
          <p className="text-parchment-muted text-sm mb-1">Welcome back,</p>
          <h1 className="text-3xl md:text-4xl font-serif text-parchment mb-2">
            {displayName}&apos;s <span className="text-gold">Dashboard</span>
          </h1>
          <p className="text-parchment-muted">
            Track your quests and adventures across the Everloop.
          </p>
        </div>

        <div className="mb-8 flex flex-wrap gap-5 items-center">
          <Link className="btn-fantasy" href="/missions">Play Missions</Link>
          <Link className="text-gold" href="/quests/create">Quest Maker</Link>
          <Link className="text-gold" href="/roster">Quest roster</Link>
        </div>
        {playingContent}

        {stories.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-serif text-parchment mb-1">My Stories</h2>
            <p className="text-sm text-parchment-muted mb-4">
              The writing studio is retired. Your earlier stories stay here, read-only.
            </p>
            <div className="space-y-2">
              {stories.map((story) => {
                const published = story.canon_status === 'canonical' || story.canon_status === 'approved'
                const deletable = story.canon_status === 'draft' || story.canon_status === 'rejected'
                return (
                  <div key={story.id} className="flex items-center justify-between gap-4 p-3 rounded-lg bg-teal-rich/30 border border-gold/10">
                    <div className="min-w-0">
                      {published ? (
                        <Link href={`/stories/${story.slug}`} className="font-serif text-parchment hover:text-gold truncate block">{story.title}</Link>
                      ) : (
                        <span className="font-serif text-parchment truncate block">{story.title}</span>
                      )}
                      <span className="text-xs text-parchment-muted">
                        {STORY_STATUS_LABELS[story.canon_status] ?? story.canon_status} · {story.word_count ?? 0} words
                      </span>
                    </div>
                    {deletable && <DeleteStoryButton storyId={story.id} storyTitle={story.title} />}
                  </div>
                )
              })}
            </div>
          </section>
        )}
      </div>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-gold/10 mt-16">
        <div className="container mx-auto flex items-center justify-between text-sm text-parchment-muted">
          <p>&copy; {new Date().getFullYear()} Everloop. All stories live forever.</p>
          <div className="flex items-center gap-4">
            <Link href="/about" className="hover:text-gold transition-colors">
              About
            </Link>
            <Link href="/guide" className="hover:text-gold transition-colors">
              World Guide
            </Link>
            <Link href="/" className="hover:text-gold transition-colors">
              ← Home
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
