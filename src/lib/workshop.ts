import { supabase } from './supabase'
import { useData } from './api'

export type Area = { id: string; name: string; kind: string; status: string; sort_order: number; active: boolean }

export type BayRow = {
  area_id: string
  area_name: string
  kind: string
  area_status: string
  sort_order: number
  vehicle_id: string | null
  vehicle_name: string | null
  rego: string | null
  vehicle_status: string | null
  ownership_type: string | null
  vehicle_owner: string | null
}

export type Vehicle = {
  id: string
  nickname: string | null
  make: string | null
  model: string | null
  year: number | null
  rego: string | null
  vin: string | null
  engine: string | null
  transmission: string | null
  modifications: string | null
  ownership_type: 'personal' | 'knt' | 'customer'
  owner_member_id: string | null
  owner_customer_id: string | null
  area_id: string | null
  status: string
  photo_path: string | null
  notes: string | null
}

export type StorageCustomer = { id: string; name: string; phone: string | null; email: string | null; notes: string | null; active: boolean }

export type StorageRow = {
  id: string
  customer_id: string
  customer_name: string
  vehicle_id: string | null
  nickname: string | null
  make: string | null
  model: string | null
  rego: string | null
  area_id: string | null
  area_name: string | null
  rate_cents: number
  start_date: string
  end_date: string | null
  active: boolean
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listBayBoard(): Promise<BayRow[]> {
  return unwrap(await supabase.from('v_bay_board').select('*').order('sort_order')) as BayRow[]
}

export async function listAreas(): Promise<Area[]> {
  return unwrap(await supabase.from('workshop_areas').select('*').order('sort_order')) as Area[]
}

export async function listVehicles(): Promise<Vehicle[]> {
  return unwrap(await supabase.from('vehicles').select('*').order('created_at', { ascending: false })) as Vehicle[]
}

export async function saveVehicle(v: Partial<Vehicle>): Promise<Vehicle> {
  if (v.id) {
    const { id, ...rest } = v
    return unwrap(await supabase.from('vehicles').update(rest).eq('id', id).select().single()) as Vehicle
  }
  return unwrap(await supabase.from('vehicles').insert(v).select().single()) as Vehicle
}

export async function moveVehicle(vehicleId: string, areaId: string | null, status?: string): Promise<void> {
  const patch: Record<string, unknown> = { area_id: areaId }
  if (status) patch.status = status
  const res = await supabase.from('vehicles').update(patch).eq('id', vehicleId)
  if (res.error) throw new Error(res.error.message)
}

export async function setAreaStatus(areaId: string, status: string): Promise<void> {
  const res = await supabase.from('workshop_areas').update({ status }).eq('id', areaId)
  if (res.error) throw new Error(res.error.message)
}

export async function saveArea(a: Partial<Area>): Promise<void> {
  const res = a.id
    ? await supabase.from('workshop_areas').update(a).eq('id', a.id)
    : await supabase.from('workshop_areas').insert(a)
  if (res.error) throw new Error(res.error.message)
}

export async function listStorageCustomers(): Promise<StorageCustomer[]> {
  return unwrap(await supabase.from('storage_customers').select('*').order('name')) as StorageCustomer[]
}

export async function saveStorageCustomer(c: Partial<StorageCustomer>): Promise<void> {
  const res = c.id
    ? await supabase.from('storage_customers').update(c).eq('id', c.id)
    : await supabase.from('storage_customers').insert(c)
  if (res.error) throw new Error(res.error.message)
}

export async function listStorage(): Promise<StorageRow[]> {
  return unwrap(await supabase.from('v_storage_ledger').select('*').order('customer_name')) as StorageRow[]
}

export async function saveStorageAgreement(a: {
  id?: string
  customer_id: string
  vehicle_id: string | null
  area_id: string | null
  rate_cents: number
  start_date: string
  active?: boolean
  notes?: string | null
}): Promise<void> {
  const res = a.id
    ? await supabase.from('storage_agreements').update(a).eq('id', a.id)
    : await supabase.from('storage_agreements').insert(a)
  if (res.error) throw new Error(res.error.message)
}

export async function uploadVehiclePhoto(vehicleId: string, file: File): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `vehicles/${vehicleId}/${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('knt').upload(path, file, { upsert: true })
  if (error) throw new Error(error.message)
  return path
}

export async function signedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('knt').createSignedUrl(path, 3600)
  if (error) return null
  return data?.signedUrl ?? null
}

export { useData }
