import { supabase } from './supabase'
import { useData } from './api'

export type ProductRow = {
  product_id: string
  name: string
  brand: string | null
  price_cents: number
  manufacturing_cents: number
  packaging_cents: number
  margin_cents: number
  stock: number
  reserved: number
  available: number
  stock_value_cents: number
  variant_count: number
}

export type Variant = {
  id: string
  product_id: string
  size: string | null
  colour: string | null
  sku: string | null
  stock: number
  reserved: number
  min_stock: number
}

export type Idea = {
  id: string
  title: string
  description: string | null
  suggested_price_cents: number | null
  est_cost_cents: number | null
  status: string
  votes: number
}

export type Supplier = { id: string; name: string; email: string | null; phone: string | null; lead_time_days: number | null; min_order: number | null }

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listProductRows(): Promise<ProductRow[]> {
  const rows = unwrap(await supabase.from('v_product_stock').select('*').order('name'))
  return rows.map((r) => ({
    ...r,
    price_cents: Number(r.price_cents),
    manufacturing_cents: Number(r.manufacturing_cents),
    packaging_cents: Number(r.packaging_cents),
    margin_cents: Number(r.margin_cents),
    stock: Number(r.stock),
    reserved: Number(r.reserved),
    available: Number(r.available),
    stock_value_cents: Number(r.stock_value_cents),
    variant_count: Number(r.variant_count),
  })) as ProductRow[]
}

export async function createProduct(input: {
  name: string
  brand: string | null
  description: string | null
  manufacturing_cents: number
  packaging_cents: number
  price_cents: number
  supplier_id: string | null
}): Promise<string> {
  const { data, error } = await supabase.from('products').insert(input).select('id').single()
  if (error) throw new Error(error.message)
  return (data as { id: string }).id
}

export async function updateProduct(id: string, patch: Record<string, unknown>): Promise<void> {
  const res = await supabase.from('products').update(patch).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function getProduct(id: string): Promise<{ id: string; name: string; description: string | null; manufacturing_cents: number; packaging_cents: number; price_cents: number; min_reorder: number }> {
  return unwrap(await supabase.from('products').select('id, name, description, manufacturing_cents, packaging_cents, price_cents, min_reorder').eq('id', id).single()) as never
}

export async function listVariants(productId: string): Promise<Variant[]> {
  return unwrap(await supabase.from('product_variants').select('*').eq('product_id', productId).order('size')) as Variant[]
}

export async function addVariant(productId: string, size: string, colour: string, stock: number): Promise<void> {
  const res = await supabase.from('product_variants').insert({ product_id: productId, size, colour, stock })
  if (res.error) throw new Error(res.error.message)
}

export async function setVariantStock(id: string, stock: number): Promise<void> {
  const res = await supabase.from('product_variants').update({ stock }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function listIdeas(): Promise<Idea[]> {
  const { data, error } = await supabase.from('product_ideas').select('*, v_idea_votes!left(votes)').order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  type Row = Idea & { v_idea_votes: { votes: number }[] | null }
  return (data as unknown as Row[]).map((r) => {
    const votes = Number(r.v_idea_votes?.[0]?.votes ?? 0)
    const { v_idea_votes: _v, ...rest } = r
    void _v
    return { ...rest, votes }
  })
}

export async function addIdea(input: { title: string; description: string | null; suggested_price_cents: number | null; est_cost_cents: number | null }): Promise<void> {
  const res = await supabase.from('product_ideas').insert(input)
  if (res.error) throw new Error(res.error.message)
}

export async function voteIdea(ideaId: string, memberId: string): Promise<void> {
  const { error } = await supabase.from('idea_votes').upsert({ idea_id: ideaId, member_id: memberId }, { onConflict: 'idea_id,member_id' })
  if (error) throw new Error(error.message)
}

export async function setIdeaStatus(ideaId: string, status: string): Promise<void> {
  const res = await supabase.from('product_ideas').update({ status }).eq('id', ideaId)
  if (res.error) throw new Error(res.error.message)
}

export async function listSuppliers(): Promise<Supplier[]> {
  return unwrap(await supabase.from('suppliers').select('*').order('name')) as Supplier[]
}

export { useData }
