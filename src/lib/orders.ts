import { supabase } from './supabase'
import { useData } from './api'

export type OrderRow = {
  id: string
  order_number: string | null
  customer_name: string
  status: string
  delivery_method: string
  placed_on: string
  is_comp: boolean
  total_cents: number
  units: number
}

export type OrderItem = {
  id: string
  order_id: string
  variant_id: string | null
  product_id: string | null
  description: string | null
  quantity: number
  unit_price_cents: number
  reserved: boolean
}

export type PreorderRow = { product_name: string; size: string | null; colour: string | null; quantity: number }

export type MerchFinancials = {
  revenue_cents: number
  units: number
  cogs_cents: number
  spend_cents: number
  stock_value_cents: number
  gross_profit_cents: number
  net_profit_cents: number
  revenue_per_unit_cents: number
  profit_per_unit_cents: number
  break_even_units: number
}

export type Collection = { id: string; name: string; release_date: string | null; production_budget_cents: number; notes: string | null }
export type Quote = { id: string; supplier_id: string; product_id: string | null; quantity: number; unit_cents: number; shipping_cents: number; lead_time_days: number | null; quoted_on: string }
export type ArtworkRow = { id: string; name: string; kind: string; version: string | null; print_dimensions: string | null; print_location: string | null; approved: boolean; notes: string | null }

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listOrders(): Promise<OrderRow[]> {
  const rows = unwrap(await supabase.from('v_order_totals').select('*').order('placed_on', { ascending: false }))
  return rows.map((r) => ({ ...r, total_cents: Number(r.total_cents), units: Number(r.units) })) as OrderRow[]
}

// Who the order was sold to, so the order can open that person's record.
export async function orderBuyerId(orderId: string): Promise<string | null> {
  const { data, error } = await supabase.from('orders').select('contact_id').eq('id', orderId).maybeSingle()
  if (error) return null
  return ((data as { contact_id: string | null } | null)?.contact_id) ?? null
}

export async function listOrderItems(orderId: string): Promise<OrderItem[]> {
  return unwrap(await supabase.from('order_items').select('*').eq('order_id', orderId)) as OrderItem[]
}

export async function createOrder(input: {
  customer_name: string
  contact_id?: string | null
  email: string | null
  phone: string | null
  delivery_method: string
  address: string | null
  is_comp: boolean
  notes: string | null
}): Promise<string> {
  const { data, error } = await supabase.from('orders').insert(input).select('id').single()
  if (error) throw new Error(error.message)
  return (data as { id: string }).id
}

export async function addOrderItem(input: { order_id: string; variant_id: string; product_id: string; quantity: number; unit_price_cents: number }): Promise<void> {
  const res = await supabase.from('order_items').insert(input)
  if (res.error) throw new Error(res.error.message)
}

export async function setOrderStatus(orderId: string, status: string): Promise<void> {
  const { error } = await supabase.rpc('order_set_status', { p_order: orderId, p_status: status })
  if (error) throw new Error(error.message)
}

export async function listPreorders(): Promise<PreorderRow[]> {
  const rows = unwrap(await supabase.from('v_preorder_quantities').select('*'))
  return rows.map((r) => ({ ...r, quantity: Number(r.quantity) })) as PreorderRow[]
}

export async function merchFinancials(): Promise<MerchFinancials> {
  const row = (await supabase.from('v_merch_financials').select('*').single()).data as unknown as Record<string, unknown> | null
  const out: Record<string, number> = {}
  Object.keys(row ?? {}).forEach((k) => {
    out[k] = Number(row?.[k] ?? 0)
  })
  return out as unknown as MerchFinancials
}

export async function listCollections(): Promise<Collection[]> {
  return unwrap(await supabase.from('collections').select('*').order('release_date', { ascending: false })) as Collection[]
}

export async function saveCollection(c: Partial<Collection>): Promise<void> {
  const res = c.id ? await supabase.from('collections').update(c).eq('id', c.id) : await supabase.from('collections').insert(c)
  if (res.error) throw new Error(res.error.message)
}

export async function listQuotes(): Promise<Quote[]> {
  return unwrap(await supabase.from('supplier_quotes').select('*').order('quoted_on', { ascending: false })) as Quote[]
}

export async function saveQuote(q: Omit<Quote, 'id'>): Promise<void> {
  const res = await supabase.from('supplier_quotes').insert(q)
  if (res.error) throw new Error(res.error.message)
}

export async function listArtwork(): Promise<ArtworkRow[]> {
  return unwrap(await supabase.from('artwork').select('*').order('created_at', { ascending: false })) as ArtworkRow[]
}

export async function saveArtwork(a: Partial<ArtworkRow>): Promise<void> {
  const res = a.id ? await supabase.from('artwork').update(a).eq('id', a.id) : await supabase.from('artwork').insert(a)
  if (res.error) throw new Error(res.error.message)
}

export { useData }
