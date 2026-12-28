import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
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

  // Do not run code between createServerClient and supabase.auth.getClaims().
  // Removing getClaims() would log users out at random.
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims)
  const onLogin = request.nextUrl.pathname === '/login'
  // Server actions and API routes check auth themselves and return a message. A redirect
  // here would throw away what was typed.
  const isAction = request.headers.has('next-action') || request.nextUrl.pathname.startsWith('/api/')

  // The emailed set-password link lands here signed out, and needs its ?code= kept.
  const isCallback = request.nextUrl.pathname === '/auth/callback'

  if (signedIn === onLogin && !isAction && !isCallback) {
    const url = request.nextUrl.clone()
    url.pathname = signedIn ? '/' : '/login'
    url.search = ''
    const redirect = NextResponse.redirect(url)
    // Keep any refreshed session cookies.
    supabaseResponse.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    return redirect
  }

  // Return supabaseResponse as it is, so the browser and server sessions stay in sync.
  return supabaseResponse
}
