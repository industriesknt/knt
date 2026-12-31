import { supabase } from './supabase'
import { useData } from './api'

export type Task = {
  id: string
  title: string
  description: string | null
  assigned_to: string | null
  priority: string
  due_on: string | null
  recurrence: string
  done: boolean
  vehicle_id: string | null
  project_id: string | null
  purchase_id: string | null
  collection_id: string | null
  equipment_id: string | null
}

export type Approval = { kind: string; id: string; summary: string; amount_cents: number; created_at: string }

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listTasks(includeDone = false): Promise<Task[]> {
  let q = supabase.from('tasks').select('*').order('due_on', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false })
  if (!includeDone) q = q.eq('done', false)
  return unwrap(await q) as Task[]
}

export async function addTask(t: Partial<Task> & { title: string }): Promise<void> {
  const res = await supabase.from('tasks').insert(t)
  if (res.error) throw new Error(res.error.message)
}

export async function setTaskDone(id: string, done: boolean): Promise<void> {
  const res = await supabase.from('tasks').update({ done, done_at: done ? new Date().toISOString() : null }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function listApprovals(): Promise<Approval[]> {
  const rows = unwrap(await supabase.from('v_approvals').select('*').order('created_at', { ascending: false }))
  return rows.map((r) => ({ ...r, amount_cents: Number(r.amount_cents) })) as Approval[]
}

export { useData }
