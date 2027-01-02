import { supabase } from './supabase'
import { useData } from './api'

export type Area = { id: string; name: string; kind: string; status: string; sort_order: number; active: boolean }

export type BayRow = {
  area_id: string
  area_name: string
  kind: string
  area_status: string
  sort_order: number
  agreement_id: string | null
  customer_id: string | null
  contact_id: string | null
  contact_name: string | null
  vehicle_id: string | null
  vehicle_name: string | null
  rego: string | null
  vehicle_status: string | null
  ownership_type: string | null
  vehicle_owner: string | null
  // 'customer' or 'vehicle' or null. A space is held by one or the other, and
  // never has to be told both.
  occupant_kind: 'customer' | 'vehicle' | null
  occupant_label: string | null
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

export type StorageCustomer = {
  id: string
  name: string
  phone: string | null
  email: string | null
  notes: string | null
  active: boolean
  rent_person_id: string | null
  deleted_at: string | null
}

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
  billed: boolean
  rent_person_id: string | null
  rent_agreement_id: string | null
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
  const rows = unwrap(await supabase.from('storage_customers').select('*').order('name')) as StorageCustomer[]
  return rows.filter((c) => !c.deleted_at)
}

// Deleting a customer archives it and every agreement it holds, in one batch, so
// undo can put back exactly what the delete took. Nothing is destroyed.
export async function deleteStorageCustomer(id: string): Promise<{ batch: string; name: string; agreements: number }> {
  const { data, error } = await supabase.rpc('knt_storage_delete_customer', { p_customer: id })
  if (error) throw new Error(error.message)
  return data as { batch: string; name: string; agreements: number }
}

export async function deleteStorageAgreement(id: string): Promise<{ batch: string; name: string; agreements: number }> {
  const { data, error } = await supabase.rpc('knt_storage_delete_agreement', { p_agreement: id })
  if (error) throw new Error(error.message)
  return data as { batch: string; name: string; agreements: number }
}

export async function restoreStorageBatch(batch: string): Promise<void> {
  const { error } = await supabase.rpc('knt_storage_restore_batch', { p_batch: batch })
  if (error) throw new Error(error.message)
}

// Put an agreement in a space, or clear it. The area's own status follows.
export async function setStorageSpace(agreementId: string, areaId: string | null): Promise<void> {
  const { error } = await supabase.rpc('knt_storage_set_space', { p_agreement: agreementId, p_area: areaId })
  if (error) throw new Error(error.message)
}

// A vehicle can hold a space on its own, with no customer named and no charge
// raised. The database creates the hold and moves the car in one step.
export async function setBayVehicle(areaId: string, vehicleId: string): Promise<void> {
  const { error } = await supabase.rpc('knt_bay_put_vehicle', { p_area: areaId, p_vehicle: vehicleId })
  if (error) throw new Error(error.message)
}

export async function clearBay(areaId: string): Promise<void> {
  const { error } = await supabase.rpc('knt_bay_clear', { p_area: areaId })
  if (error) throw new Error(error.message)
}

// A space can be taken by someone who does not pay for it - the crew's own cars.
// The bay stays occupied; no weekly charge is raised.
export async function setStorageBilled(agreementId: string, billed: boolean): Promise<void> {
  const res = await supabase.from('storage_agreements').update({ billed }).eq('id', agreementId)
  if (res.error) throw new Error(res.error.message)
}

// Tie a storage customer to the person the rent engine bills, so the customer row
// shows what they owe and payments land on their weeks.
export async function linkStoragePerson(customerId: string, personId: string): Promise<number> {
  const { data, error } = await supabase.rpc('knt_storage_link_person', { p_customer: customerId, p_person: personId })
  if (error) throw new Error(error.message)
  return Number((data as { agreements_created?: number })?.agreements_created ?? 0)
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
  billed?: boolean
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
