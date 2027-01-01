import { getToken } from '@clerk/nextjs'
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

/** Signs every request with the Clerk session. `getToken` waits for Clerk to load, and throws when it can't. */
export function createClient() {
  return (client ??= createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { accessToken: () => getToken() }
  ))
}
