import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

interface CookieToSet {
  name: string
  value: string
  options?: Record<string, unknown>
}

/**
 * Proxy (formerly middleware) for session refresh and auth protection.
 * 
 * This middleware:
 * 1. Refreshes the auth session on every request (keeps user logged in)
 * 2. Protects authenticated routes from unauthenticated users
 * 3. Handles cookie management for persistent sessions
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: Do NOT run any Supabase operations before calling getUser()
  // This call refreshes the auth token if needed and updates cookies
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Define PUBLIC routes that DON'T require authentication
  // Everything else requires login
  const publicRoutes = [
    '/',           // Home page
    '/login',      // Login page
    '/auth',       // Auth callback
    '/explore',    // Public entity browser
    '/stories',    // Public story library
    '/map',        // 3D world map
    '/about',      // About page
    '/guide',      // World lore guide
    '/guidelines', // Redirects to the World Guide
    '/profile',    // Public author profiles
    '/readers-guide',  // Reader's guide
    '/players-guide',  // Player's guide
    '/sitemap.xml',
    '/robots.txt',
  ]
  
  const isPublicRoute = publicRoutes.some(route => 
    request.nextUrl.pathname === route || 
    request.nextUrl.pathname.startsWith(route + '/')
  )

  // Redirect unauthenticated users from ALL routes except public ones
  if (!isPublicRoute && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.searchParams.set('redirect', request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }

  // Redirect authenticated users away from login page
  if (request.nextUrl.pathname === '/login' && user) {
    const redirectTo = request.nextUrl.searchParams.get('redirect') || '/dashboard'
    const url = request.nextUrl.clone()
    url.pathname = redirectTo
    url.searchParams.delete('redirect')
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

// Next 16 proxy always runs on the Node.js runtime (required for Supabase SSR).
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     * - api routes
     */
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
