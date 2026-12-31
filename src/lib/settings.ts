import { supabase } from './supabase'
import { useData } from './api'

export type Settings = {
  business_name: string
  accent_colour: string
  approval_threshold: number
  rent_due_weekday: number
  rent_grace_days: number
  rent_tracking_starts_on: string
  logo_path: string | null
  onboarded: boolean
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function getSettings(): Promise<Settings> {
  return unwrap(
    await supabase
      .from('app_settings')
      .select('business_name, accent_colour, approval_threshold, rent_due_weekday, rent_grace_days, rent_tracking_starts_on, logo_path, onboarded')
      .eq('id', 1)
      .single(),
  ) as Settings
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const res = await supabase.from('app_settings').update(patch).eq('id', 1)
  if (res.error) throw new Error(res.error.message)
}

export async function uploadLogo(file: File): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'png'
  const path = `branding/logo-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('knt').upload(path, file, { upsert: true })
  if (error) throw new Error(error.message)
  return path
}

export type OnboardingState = {
  accounts: number
  members: number
  products: number
  vehicles: number
  storage: number
  equipment: number
}

export async function onboardingState(): Promise<OnboardingState> {
  const count = async (table: string) => {
    const { count: c, error } = await supabase.from(table).select('*', { count: 'exact', head: true })
    if (error) throw new Error(error.message)
    return c ?? 0
  }
  const [accounts, members, products, vehicles, storage, equipment] = await Promise.all([
    count('bank_accounts'),
    count('profiles'),
    count('products'),
    count('vehicles'),
    count('storage_agreements'),
    count('equipment'),
  ])
  return { accounts, members, products, vehicles, storage, equipment }
}

export { useData }
