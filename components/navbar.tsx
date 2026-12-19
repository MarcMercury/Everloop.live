import Link from 'next/link'
import Image from 'next/image'
import { getUser, getProfile, getIsAdmin } from '@/lib/supabase/cached'
import { signout } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { NavDropdown } from '@/components/nav-dropdown'
import { User, LogOut, BookOpen, LayoutDashboard, Shield, Library, Sparkles, Swords, Compass, Hammer, Plus, Gamepad2, Map, Search, Users, ScrollText } from 'lucide-react'

export async function Navbar() {
  const user = await getUser()
  const profile = user ? await getProfile() : null
  const isAdmin = user ? await getIsAdmin() : false
  
  return (
    <nav className="sticky top-0 z-50 glass">
      <div className="max-w-7xl mx-auto px-6 py-3">
        <div className="flex items-center justify-between flex-wrap gap-y-3">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <span className="text-xl font-serif tracking-tight">
              <span className="text-parchment">Ever</span>
              <span className="canon-text">loop</span>
            </span>
          </Link>
          
          {/* Navigation Links */}
          <div className="flex items-center gap-2 lg:gap-4 flex-wrap">
            <Link 
              href="/"
              className="flex items-center gap-2 text-sm text-parchment-muted hover:text-parchment transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden lg:inline">World</span>
            </Link>

            {user ? (
              <>
                {/* Explore — Map, Library & Archive */}
                <NavDropdown
                  label="Research"
                  icon={<Search className="w-4 h-4" />}
                  items={[
                    { href: '/map', label: 'Interactive Map', icon: <Map className="w-4 h-4" />, description: 'Explore the Everloop world' },
                    { href: '/stories', label: 'Library', icon: <Library className="w-4 h-4" />, description: 'Read canonical stories' },
                    { href: '/explore', label: 'Archive', icon: <BookOpen className="w-4 h-4" />, description: 'Browse canonical entities' },
                    { href: '/library', label: 'Compendium', icon: <ScrollText className="w-4 h-4" />, description: 'Spells, monsters, items & rules' },
                    { href: '/library/homebrew', label: 'Homebrew Workshop', icon: <Sparkles className="w-4 h-4" />, description: 'Forge your own lore' },
                    { href: '/readers-guide', label: "Reader's Guide", icon: <ScrollText className="w-4 h-4" />, description: 'Glossary of the world' },
                    { href: '/explore/everloop-game', label: 'Everloop: The Game', icon: <Swords className="w-4 h-4" />, description: 'Learn to play the board game' },
                  ]}
                />

                <Link href="/missions" aria-label="Play missions" className="flex items-center gap-2 text-gold">
                  <Gamepad2 className="w-5 h-5" /><span className="hidden lg:inline">Missions</span>
                </Link>
                <NavDropdown
                  label="Quests"
                  icon={<Compass className="w-4 h-4" />}
                  items={[
                    { section: '1 · Learn', href: '/players-guide', label: "Player's Guide", icon: <BookOpen className="w-4 h-4" />, description: 'Start here — how the world and play work' },
                    { section: '2 · Create', href: '/create', label: 'Character & World Workshop', icon: <Hammer className="w-4 h-4" />, description: 'Make characters, creatures, monsters & places' },
                    { section: '2 · Create', href: '/roster', label: 'My Creations', icon: <Users className="w-4 h-4" />, description: 'Everything you have made (Roster)' },
                    { section: '2 · Create', href: '/player-deck', label: 'Player Deck', icon: <Swords className="w-4 h-4" />, description: 'Your heroes, ready to bring into a quest' },
                    { section: '3 · Play', href: '/quests', label: 'Find & Join Quests', icon: <Compass className="w-4 h-4" />, description: 'Browse open quests or continue your own' },
                    { section: '3 · Play', href: '/quests/create', label: 'Create a New Quest', icon: <Plus className="w-4 h-4" />, description: 'Design a quest and run it as the DM' },
                  ]}
                />

                <Link 
                  href="/dashboard"
                  className="flex items-center gap-2 text-sm text-parchment-muted hover:text-parchment transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span className="hidden lg:inline">Dashboard</span>
                </Link>
                
                {/* Admin Link - only for admins/lorekeepers */}
                {isAdmin && (
                  <Link href="/admin">
                    <Button variant="outline" size="sm" className="gap-2 border-gold/50 bg-gold/10 text-gold hover:bg-gold/20">
                      <Shield className="w-4 h-4" />
                      <span className="hidden lg:inline">Admin</span>
                    </Button>
                  </Link>
                )}
                
                {/* Profile Dropdown / Link */}
                <div className="flex items-center gap-3">
                  <Link 
                    href={profile?.username ? `/profile/${profile.username}` : '/dashboard'}
                    className="flex items-center gap-2 text-sm text-parchment-muted hover:text-parchment transition-colors"
                  >
                    {profile?.avatar_url ? (
                      <Image
                        src={profile.avatar_url}
                        alt={profile.display_name || profile.username || 'Profile'}
                        width={32}
                        height={32}
                        className="w-8 h-8 rounded-full border border-gold/20 object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-teal-rich border border-gold/20 flex items-center justify-center">
                        <User className="w-4 h-4 text-parchment-muted" />
                      </div>
                    )}
                    <span className="hidden lg:inline">
                      {profile?.display_name || profile?.username || 'Profile'}
                    </span>
                  </Link>
                  
                  {/* Sign Out */}
                  <form action={signout}>
                    <Button 
                      type="submit"
                      variant="ghost" 
                      size="sm"
                      className="text-parchment-muted hover:text-parchment hover:bg-teal-light/20"
                    >
                      <LogOut className="w-4 h-4" />
                      <span className="hidden lg:inline ml-2">Sign Out</span>
                    </Button>
                  </form>
                </div>
              </>
            ) : (
              <>
                {/* Unauthenticated User */}
                <Link href="/login">
                  <Button variant="outline" size="sm" className="border-gold/30 text-gold hover:bg-gold/10 hover:border-gold/50">
                    Sign In
                  </Button>
                </Link>
                <Link href="/login">
                  <Button variant="canon" size="sm">
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
