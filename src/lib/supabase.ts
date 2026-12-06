import { createClient } from '@supabase/supabase-js'
import { env } from './env'

/**
 * The browser client. Uses only the anon/publishable key; every privileged
 * operation goes through RLS-protected RPCs or the Edge Functions.
 */
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
