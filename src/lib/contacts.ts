import { supabase } from './supabase'
import { unwrap } from './api'

// One person, one record. Everything that needs a person reads this, so a name
// or a phone number is corrected once and is right everywhere.
export type ContactRole =
  | 'customer'
  | 'supplier'
  | 'sponsor'
  | 'member'
  | 'contractor'
  | 'storage_customer'
  | 'vehicle_owner'
  | 'merch_customer'

export type Contact = {
  id: string
  kind: 'person' | 'organisation'
  full_name: string
  business_name: string | null
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  archived: boolean
  created_at: string
  roles: ContactRole[]
}

export const ROLE_LABEL: Record<ContactRole, string> = {
  customer: 'Customer',
  supplier: 'Supplier',
  sponsor: 'Sponsor',
  member: 'Member',
  contractor: 'Contractor',
  storage_customer: 'Storage customer',
  vehicle_owner: 'Vehicle owner',
  merch_customer: 'Merch customer',
}

// The roles he ticks on the form, in the order they appear.
export const CHOSEN_ROLES: ContactRole[] = ['customer', 'supplier', 'sponsor', 'member', 'contractor']

// Roles the app works out for itself from what a contact is attached to. They
// show on the contact but are not tick boxes: unticking a chip must never
// detach a live agreement.
export const DERIVED_ROLES: ContactRole[] = ['storage_customer', 'vehicle_owner', 'merch_customer']

// What a filter offers: the roles he ticks, plus Merch customer so the people
// who bought a shirt can be found as their own kind rather than as customers.
export const FILTER_ROLES: ContactRole[] = [...CHOSEN_ROLES, 'merch_customer']

export const isDerived = (r: ContactRole) => DERIVED_ROLES.includes(r)

export async function listContacts(opts: { search?: string; role?: ContactRole; includeArchived?: boolean } = {}): Promise<Contact[]> {
  let q = supabase.from('v_contacts').select('*').order('full_name')
  if (!opts.includeArchived) q = q.eq('archived', false)
  if (opts.search) {
    const s = opts.search.trim()
    if (s) q = q.or(`full_name.ilike.%${s}%,phone.ilike.%${s}%,email.ilike.%${s}%,business_name.ilike.%${s}%`)
  }
  if (opts.role) q = q.contains('roles', [opts.role])
  const rows = unwrap(await q) as Contact[]
  return rows.map((c) => ({ ...c, roles: (c.roles ?? []) as ContactRole[] }))
}

export async function getContact(id: string): Promise<Contact | null> {
  const { data, error } = await supabase.from('v_contacts').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return data ? ({ ...(data as Contact), roles: ((data as Contact).roles ?? []) as ContactRole[] }) : null
}

// A contact is only ever created from the form that needed it, with whatever was
// typed there. Nothing is required except a name.
export async function createContact(c: {
  full_name: string
  kind?: 'person' | 'organisation'
  business_name?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  notes?: string | null
  roles?: ContactRole[]
}): Promise<Contact> {
  const name = c.full_name.trim()
  if (!name) throw new Error('A contact needs a name.')
  const row = unwrap(
    await supabase
      .from('contacts')
      .insert({
        full_name: name,
        kind: c.kind ?? 'person',
        business_name: c.business_name?.trim() || null,
        phone: c.phone?.trim() || null,
        email: c.email?.trim() || null,
        address: c.address?.trim() || null,
        notes: c.notes?.trim() || null,
      })
      .select()
      .single(),
  ) as Contact
  for (const role of c.roles ?? []) await addRole(row.id, role)
  return { ...row, roles: (c.roles ?? []) as ContactRole[] }
}

// A merch buyer is made by the order that sold to them, never by the contact
// form. They carry the merch label and nothing else: Customer is his to give,
// and an order never gives it.
export async function createMerchBuyer(b: { full_name: string; phone?: string | null; email?: string | null }): Promise<Contact> {
  const name = b.full_name.trim()
  if (!name) throw new Error('A buyer needs a name.')
  const row = unwrap(
    await supabase
      .from('contacts')
      .insert({ full_name: name, kind: 'person', phone: b.phone?.trim() || null, email: b.email?.trim() || null })
      .select()
      .single(),
  ) as Contact
  await addRole(row.id, 'merch_customer')
  return { ...row, roles: ['merch_customer'] as ContactRole[] }
}

// Someone already on the books who bought merch: the label joins their other
// roles and nothing else about them changes.
export async function markMerchBuyer(contactId: string): Promise<void> {
  await addRole(contactId, 'merch_customer')
}

export async function updateContact(id: string, patch: Partial<Omit<Contact, 'id' | 'roles' | 'created_at'>>): Promise<void> {
  const res = await supabase.from('contacts').update(patch).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

// Set the roles he chose. Derived roles are left alone: a contact with a live
// storage agreement stays a storage customer whatever chips he clears.
export async function setChosenRoles(contactId: string, roles: ContactRole[]): Promise<void> {
  const wanted = roles.filter((r) => !isDerived(r))
  const { data, error } = await supabase.from('contact_roles').select('role').eq('contact_id', contactId)
  if (error) throw new Error(error.message)
  const have = ((data ?? []) as { role: ContactRole }[]).map((r) => r.role).filter((r) => !isDerived(r))
  for (const role of wanted) if (!have.includes(role)) await addRole(contactId, role)
  for (const role of have) if (!wanted.includes(role)) await removeRole(contactId, role)
}

// What a role chip would mean in practice, so the form can warn instead of
// silently changing what someone is.
export async function roleInUse(contactId: string, role: ContactRole): Promise<string | null> {
  if (role !== 'customer' && role !== 'storage_customer') return null
  const { data: customers } = await supabase.from('storage_customers').select('id').eq('contact_id', contactId).is('deleted_at', null)
  const ids = (customers ?? []).map((c) => c.id as string)
  if (!ids.length) return null
  const { data: agreements } = await supabase.from('storage_agreements').select('id').in('customer_id', ids).eq('active', true).is('deleted_at', null)
  const live = (agreements ?? []).length
  return live ? `They hold ${live === 1 ? 'a live storage agreement' : `${live} live storage agreements`}, so they stay a customer here.` : null
}

export async function addRole(contactId: string, role: ContactRole): Promise<void> {
  const res = await supabase.from('contact_roles').upsert({ contact_id: contactId, role }, { onConflict: 'contact_id,role' })
  if (res.error) throw new Error(res.error.message)
}

export async function removeRole(contactId: string, role: ContactRole): Promise<void> {
  const res = await supabase.from('contact_roles').delete().eq('contact_id', contactId).eq('role', role)
  if (res.error) throw new Error(res.error.message)
}

// Archiving keeps the history: the contact disappears from pickers but stays on
// everything it was ever attached to.
export async function archiveContact(id: string, archived: boolean): Promise<void> {
  const res = await supabase.from('contacts').update({ archived }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

// Look before creating: the same person typed twice is the duplicate the spec
// asks us to catch. This suggests, it never merges.
export async function similarContacts(name: string, phone?: string | null, email?: string | null): Promise<Contact[]> {
  const n = name.trim()
  const or: string[] = []
  if (n) or.push(`full_name.ilike.%${n}%`)
  if (phone && phone.trim()) or.push(`phone.ilike.%${phone.trim()}%`)
  if (email && email.trim()) or.push(`email.ilike.%${email.trim()}%`)
  if (!or.length) return []
  const { data, error } = await supabase.from('v_contacts').select('*').eq('archived', false).or(or.join(',')).limit(5)
  if (error) return []
  return (data ?? []) as Contact[]
}

// What this contact is attached to, so the profile can show it without visiting
// five screens.
export type ContactLinks = {
  orders: { id: string; label: string; placed_on: string; status: string; total_cents: number }[]
  storage: { id: string; area_name: string | null; rate_cents: number; billed: boolean; active: boolean }[]
  vehicles: { id: string; label: string; rego: string | null; area_name: string | null }[]
  rentWeeks: { outstanding_cents: number; paid_cents: number; billed_cents: number } | null
}

export async function contactLinks(contactId: string): Promise<ContactLinks> {
  const [customers, vehicles, people, orderRows] = await Promise.all([
    supabase.from('storage_customers').select('id').eq('contact_id', contactId),
    supabase.from('vehicles').select('id, nickname, make, model, rego, area_id').eq('owner_contact_id', contactId),
    supabase.from('rent_people').select('id').eq('contact_id', contactId),
    supabase.from('orders').select('id, order_number, placed_on, status').eq('contact_id', contactId).order('placed_on', { ascending: false }),
  ])

  // What they bought, newest first. The order rows are the source; the totals
  // come from their items so an order with no items reads as zero.
  const orderIds = ((orderRows.data ?? []) as { id: string }[]).map((o) => o.id)
  let orderTotals: Record<string, number> = {}
  if (orderIds.length) {
    const { data } = await supabase.from('order_items').select('order_id, quantity, unit_price_cents').in('order_id', orderIds)
    for (const i of (data ?? []) as { order_id: string; quantity: number; unit_price_cents: number }[]) {
      orderTotals[i.order_id] = (orderTotals[i.order_id] ?? 0) + Number(i.quantity) * Number(i.unit_price_cents)
    }
  }

  const customerIds = (customers.data ?? []).map((r) => r.id as string)
  let storage: ContactLinks['storage'] = []
  if (customerIds.length) {
    const { data } = await supabase
      .from('v_storage_ledger')
      .select('id, area_name, rate_cents, billed, active')
      .in('customer_id', customerIds)
    storage = (data ?? []).map((r) => ({
      id: r.id as string,
      area_name: (r.area_name as string | null) ?? null,
      rate_cents: Number(r.rate_cents ?? 0),
      billed: Boolean(r.billed),
      active: Boolean(r.active),
    }))
  }

  const areaIds = (vehicles.data ?? []).map((v) => v.area_id as string | null).filter(Boolean) as string[]
  let areaNames: Record<string, string> = {}
  if (areaIds.length) {
    const { data } = await supabase.from('workshop_areas').select('id, name').in('id', areaIds)
    areaNames = Object.fromEntries((data ?? []).map((a) => [a.id as string, a.name as string]))
  }

  let rentWeeks: ContactLinks['rentWeeks'] = null
  const personId = (people.data ?? [])[0]?.id as string | undefined
  if (personId) {
    const { data } = await supabase
      .from('v_rent_person_summary')
      .select('outstanding_cents, paid_cents, billed_cents')
      .eq('person_id', personId)
      .maybeSingle()
    if (data) {
      rentWeeks = {
        outstanding_cents: Number(data.outstanding_cents ?? 0),
        paid_cents: Number(data.paid_cents ?? 0),
        billed_cents: Number(data.billed_cents ?? 0),
      }
    }
  }

  return {
    orders: ((orderRows.data ?? []) as { id: string; order_number: string | null; placed_on: string; status: string }[]).map((o) => ({
      id: o.id,
      label: o.order_number ? `Order ${o.order_number}` : 'Merch order',
      placed_on: o.placed_on,
      status: o.status,
      total_cents: orderTotals[o.id] ?? 0,
    })),
    storage,
    vehicles: (vehicles.data ?? []).map((v) => ({
      id: v.id as string,
      label: (v.nickname as string | null) ?? ([v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'),
      rego: (v.rego as string | null) ?? null,
      area_name: v.area_id ? areaNames[v.area_id as string] ?? null : null,
    })),
    rentWeeks,
  }
}
