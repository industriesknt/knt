import { supabase } from './supabase'
import { useData } from './api'
import type { Role } from './roles'

export type MemberProfile = {
  id: string
  full_name: string
  email: string | null
  role: Role
  phone: string | null
  joined_on: string | null
  contribution: string | null
  ownership_pct: number | null
  notes: string | null
  active: boolean
}

export type AuditEntry = {
  id: number
  actor: string | null
  action: string
  entity: string
  entity_id: string | null
  created_at: string
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listMemberProfiles(): Promise<MemberProfile[]> {
  return unwrap(await supabase.from('profiles').select('*').order('full_name')) as MemberProfile[]
}

export async function updateMember(id: string, patch: Partial<MemberProfile>): Promise<void> {
  const res = await supabase.from('profiles').update(patch).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function createMember(input: { email: string; password: string; fullName: string; role: Role }): Promise<string> {
  const { data, error } = await supabase.rpc('knt_create_member', {
    p_email: input.email,
    p_password: input.password,
    p_full_name: input.fullName,
    p_role: input.role,
  })
  if (error) throw new Error(error.message)
  return data as string
}

export async function listPermissions(): Promise<{ role: Role; permission: string }[]> {
  return unwrap(await supabase.from('role_permissions').select('role, permission')) as { role: Role; permission: string }[]
}

export async function setPermission(role: Role, permission: string, allowed: boolean): Promise<void> {
  if (allowed) {
    const res = await supabase.from('role_permissions').upsert({ role, permission })
    if (res.error) throw new Error(res.error.message)
  } else {
    const res = await supabase.from('role_permissions').delete().eq('role', role).eq('permission', permission)
    if (res.error) throw new Error(res.error.message)
  }
}

export async function listAudit(limit = 60): Promise<AuditEntry[]> {
  return unwrap(
    await supabase.from('audit_log').select('id, actor, action, entity, entity_id, created_at').order('created_at', { ascending: false }).limit(limit),
  ) as AuditEntry[]
}

export { useData }
