import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Role } from '../lib/roles'

export type Profile = {
  id: string
  full_name: string
  email: string | null
  role: Role
  accent: string | null
}

export type AppSettings = {
  business_name: string
  accent_colour: string
  approval_threshold: number
  onboarded: boolean
}

type Ctx = {
  session: Session | null
  profile: Profile | null
  settings: AppSettings | null
  loading: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthCtx = createContext<Ctx>({
  session: null,
  profile: null,
  settings: null,
  loading: true,
  refresh: async () => {},
  signOut: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null)
      setSettings(null)
      return
    }
    const [{ data: p }, { data: st }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, role, accent').eq('id', s.user.id).maybeSingle(),
      supabase.from('app_settings').select('business_name, accent_colour, approval_threshold, onboarded').eq('id', 1).maybeSingle(),
    ])
    if (p) setProfile(p as Profile)
    if (st) setSettings(st as AppSettings)
  }, [])

  const refresh = useCallback(async () => {
    await load(session)
  }, [load, session])

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      await load(data.session)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, s) => {
      setSession(s)
      await load(s)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [load])

  useEffect(() => {
    if (settings?.accent_colour) {
      document.documentElement.style.setProperty('--accent', settings.accent_colour)
    }
  }, [settings?.accent_colour])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
    setSettings(null)
  }, [])

  return (
    <AuthCtx.Provider value={{ session, profile, settings, loading, refresh, signOut }}>{children}</AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
