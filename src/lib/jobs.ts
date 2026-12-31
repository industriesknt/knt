import { supabase } from './supabase'
import { useData } from './api'

export type Project = {
  id: string
  name: string
  vehicle_id: string | null
  status: string
  budget_cents: number
  start_date: string | null
  target_date: string | null
  notes: string | null
}

export type ProjectTask = { id: string; project_id: string; title: string; done: boolean; due_on: string | null }

export type Equipment = {
  id: string
  name: string
  category: string | null
  purchase_cents: number
  extra_costs_cents: number
  purchased_on: string | null
  supplier: string | null
  serial: string | null
  ownership: string
  condition: string | null
  notes: string | null
  active: boolean
}

export type ServiceEntry = { id: string; equipment_id: string; service_on: string; description: string; cost_cents: number }

export type ToolLoan = {
  id: string
  equipment_id: string | null
  tool_name: string | null
  borrower_member_id: string | null
  out_on: string
  due_on: string | null
  returned_on: string | null
}

export type Part = {
  id: string
  name: string
  sku: string | null
  quantity: number
  min_quantity: number
  location: string | null
  condition: string | null
  ownership: string
  cost_cents: number
  compatible: string | null
  notes: string | null
}

export type Booking = {
  id: string
  title: string
  area_id: string | null
  equipment_id: string | null
  starts_at: string
  ends_at: string
  status: string
  notes: string | null
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listProjects(): Promise<Project[]> {
  return unwrap(await supabase.from('projects').select('*').order('created_at', { ascending: false })) as Project[]
}

export async function saveProject(p: Partial<Project>): Promise<Project> {
  if (p.id) {
    const { id, ...rest } = p
    return unwrap(await supabase.from('projects').update(rest).eq('id', id).select().single()) as Project
  }
  return unwrap(await supabase.from('projects').insert(p).select().single()) as Project
}

export async function listTasks(projectId: string): Promise<ProjectTask[]> {
  return unwrap(await supabase.from('project_tasks').select('*').eq('project_id', projectId).order('sort_order')) as ProjectTask[]
}

export async function addTask(projectId: string, title: string): Promise<void> {
  const res = await supabase.from('project_tasks').insert({ project_id: projectId, title })
  if (res.error) throw new Error(res.error.message)
}

export async function toggleTask(id: string, done: boolean): Promise<void> {
  const res = await supabase.from('project_tasks').update({ done }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function listEquipment(): Promise<Equipment[]> {
  return unwrap(await supabase.from('equipment').select('*').order('name')) as Equipment[]
}

export async function saveEquipment(e: Partial<Equipment>): Promise<void> {
  const res = e.id ? await supabase.from('equipment').update(e).eq('id', e.id) : await supabase.from('equipment').insert(e)
  if (res.error) throw new Error(res.error.message)
}

export async function listService(equipmentId: string): Promise<ServiceEntry[]> {
  return unwrap(await supabase.from('equipment_service').select('*').eq('equipment_id', equipmentId).order('service_on', { ascending: false })) as ServiceEntry[]
}

export async function addService(equipmentId: string, description: string, costCents: number, serviceOn: string): Promise<void> {
  const res = await supabase.from('equipment_service').insert({ equipment_id: equipmentId, description, cost_cents: costCents, service_on: serviceOn })
  if (res.error) throw new Error(res.error.message)
}

export async function listLoans(): Promise<ToolLoan[]> {
  return unwrap(await supabase.from('tool_loans').select('*').order('out_on', { ascending: false })) as ToolLoan[]
}

export async function addLoan(input: { equipment_id: string | null; tool_name: string | null; borrower_member_id: string | null; due_on: string | null }): Promise<void> {
  const res = await supabase.from('tool_loans').insert(input)
  if (res.error) throw new Error(res.error.message)
}

export async function returnLoan(id: string): Promise<void> {
  const res = await supabase.from('tool_loans').update({ returned_on: new Date().toISOString().slice(0, 10) }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function listParts(): Promise<Part[]> {
  return unwrap(await supabase.from('parts').select('*').order('name')) as Part[]
}

export async function savePart(p: Partial<Part>): Promise<void> {
  const res = p.id ? await supabase.from('parts').update(p).eq('id', p.id) : await supabase.from('parts').insert(p)
  if (res.error) throw new Error(res.error.message)
}

export async function adjustPartQty(id: string, quantity: number): Promise<void> {
  const res = await supabase.from('parts').update({ quantity }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function listBookings(): Promise<Booking[]> {
  return unwrap(await supabase.from('bookings').select('*').gte('ends_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('starts_at')) as Booking[]
}

export async function createBooking(input: { title: string; area_id: string | null; equipment_id: string | null; starts_at: string; ends_at: string; notes: string | null }): Promise<void> {
  const { error } = await supabase.from('bookings').insert(input)
  if (error) {
    if (error.code === '23P01') throw new Error('That resource is already booked for that time. Pick another slot or resource.')
    throw new Error(error.message)
  }
}

export async function cancelBooking(id: string): Promise<void> {
  const res = await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export { useData }
