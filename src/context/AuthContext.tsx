import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { toAppError } from '../lib/errors'
import type { Profile, Role } from '../lib/types'

interface AuthState {
  /** null = still initializing; undefined-ish states handled via loading flags */
  session: Session | null
  profile: Profile | null
  initializing: boolean
  profileError: string | null
  role: Role | null
  isSignedIn: boolean
  isAdmin: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [initializing, setInitializing] = useState(true)
  const [profileError, setProfileError] = useState<string | null>(null)

  const loadProfile = useCallback(async (userId: string) => {
    setProfileError(null)
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    if (error) {
      setProfile(null)
      setProfileError(toAppError(error).message)
      return
    }
    setProfile((data as Profile | null))
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session?.user) {
        void loadProfile(data.session.user.id).finally(() => setInitializing(false))
      } else {
        setProfile(null)
        setInitializing(false)
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'SIGNED_OUT') {
        setProfile(null)
        setProfileError(null)
        setInitializing(false)
        return
      }
      if (newSession?.user) {
        void loadProfile(newSession.user.id)
      } else {
        setProfile(null)
      }
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthState>(() => {
    const isSignedIn = !!session && !!profile
    const role = profile?.role ?? null
    return {
      session,
      profile,
      initializing,
      profileError,
      role,
      isSignedIn,
      isAdmin: (role === 'admin' || role === 'super_admin') && !profile?.suspended_at,
      refreshProfile: () => (session ? loadProfile(session.user.id) : Promise.resolve()),
      signOut,
    }
  }, [session, profile, initializing, profileError, loadProfile, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the paired hook export is the established context pattern
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
