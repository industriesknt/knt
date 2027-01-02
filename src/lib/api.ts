import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { addDays, isoDate, mondayOf } from './format'

export type Account = {
  id: string
  name: string
  institution: string | null
  kind: string
  archived: boolean
  last_reconciled_on: string | null
  opening_balance_cents: number
  balance_cents: number
}

export type Category = { id: number; name: string }

export type Txn = {
  id: string
  account_id: string
  occurred_on: string
  description: string
  amount_cents: number
  direction: 'in' | 'out'
  kind: string
  category_id: number | null
  supplier: string | null
  paid_by: string | null
  receipt_path: string | null
  gst_cents: number | null
  notes: string | null
  reconciled: boolean
  archived: boolean
  rent_person_id?: string | null
  rent_payment_id?: string | null
}

export type Member = { id: string; full_name: string; role: string }

export type Reimbursement = {
  id: string
  member_id: string
  description: string
  amount_cents: number
  paid_on: string
  status: 'pending' | 'approved' | 'rejected' | 'paid'
  reimbursed_cents: number
  reimbursed_on: string | null
  notes: string | null
}

export type RecurringBill = {
  id: string
  name: string
  amount_cents: number
  category_id: number | null
  interval: string
  next_due_on: string
  supplier: string | null
  active: boolean
}

export type SavingsGoal = {
  id: string
  name: string
  target_cents: number
  allocated_cents: number
  target_date: string | null
  archived: boolean
}

export type Purchase = {
  id: string
  title: string
  description: string | null
  supplier: string | null
  product_url: string | null
  estimated_cents: number
  purpose: string | null
  priority: string
  status: string
  required_approvals: number
  requested_by: string | null
  created_at: string
  approvals: number
  rejections: number
}

export function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listAccounts(): Promise<Account[]> {
  return unwrap(await supabase.from('v_account_balances').select('*').order('archived').order('name'))
}

export async function listCategories(): Promise<Category[]> {
  return unwrap(await supabase.from('expense_categories').select('id, name').order('sort_order'))
}

export async function listMembers(): Promise<Member[]> {
  return unwrap(await supabase.from('profiles').select('id, full_name, role').order('full_name'))
}

export type TxnFilter = { from?: string; to?: string; accountId?: string; categoryId?: number; kind?: string; limit?: number }

export async function listTransactions(f: TxnFilter = {}): Promise<Txn[]> {
  let q = supabase.from('transactions').select('*').eq('archived', false).order('occurred_on', { ascending: false }).order('created_at', { ascending: false })
  if (f.from) q = q.gte('occurred_on', f.from)
  if (f.to) q = q.lte('occurred_on', f.to)
  if (f.accountId) q = q.eq('account_id', f.accountId)
  if (f.categoryId) q = q.eq('category_id', f.categoryId)
  if (f.kind) q = q.eq('kind', f.kind)
  q = q.limit(f.limit ?? 300)
  return unwrap(await q)
}

export async function saveTransaction(t: Partial<Txn> & { description: string; amount_cents: number; direction: 'in' | 'out'; account_id: string; occurred_on: string }) {
  if (t.id) {
    const { id, ...rest } = t
    return unwrap(await supabase.from('transactions').update(rest).eq('id', id).select().single())
  }
  return unwrap(await supabase.from('transactions').insert(t).select().single())
}

// Deleting a transaction archives it and, if it is the bank side of a rent
// payment, reverses the rent side too. Undo puts both back.
export async function deleteTransaction(id: string): Promise<{ rent_reversed: boolean }> {
  const { data, error } = await supabase.rpc('knt_delete_transaction', { p_txn: id })
  if (error) throw new Error(error.message)
  return data as { rent_reversed: boolean }
}

export async function restoreTransaction(id: string): Promise<void> {
  const { error } = await supabase.rpc('knt_restore_transaction', { p_txn: id })
  if (error) throw new Error(error.message)
}

export async function archiveTransaction(id: string) {
  const res = await supabase.from('transactions').update({ archived: true }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function listReimbursements(): Promise<Reimbursement[]> {
  return unwrap(await supabase.from('reimbursements').select('*').order('paid_on', { ascending: false }))
}

export async function saveReimbursement(r: Partial<Reimbursement> & { member_id: string; description: string; amount_cents: number; paid_on: string }) {
  if (r.id) {
    const { id, ...rest } = r
    return unwrap(await supabase.from('reimbursements').update(rest).eq('id', id).select().single())
  }
  return unwrap(await supabase.from('reimbursements').insert(r).select().single())
}

export async function listRecurring(): Promise<RecurringBill[]> {
  return unwrap(await supabase.from('recurring_bills').select('*').order('next_due_on'))
}

export async function saveRecurring(b: Partial<RecurringBill> & { name: string; amount_cents: number; next_due_on: string }) {
  if (b.id) {
    const { id, ...rest } = b
    return unwrap(await supabase.from('recurring_bills').update(rest).eq('id', id).select().single())
  }
  return unwrap(await supabase.from('recurring_bills').insert(b).select().single())
}

export async function listSavings(): Promise<SavingsGoal[]> {
  return unwrap(await supabase.from('v_savings_progress').select('*').order('archived').order('name'))
}

export async function saveGoal(g: Partial<SavingsGoal> & { name: string; target_cents: number }) {
  if (g.id) {
    const { id, allocated_cents: _a, ...rest } = g
    void _a
    return unwrap(await supabase.from('savings_goals').update(rest).eq('id', id).select().single())
  }
  const { allocated_cents: _b, ...rest } = g
  void _b
  return unwrap(await supabase.from('savings_goals').insert(rest).select().single())
}

export async function allocateToGoal(goalId: string, amount_cents: number, note?: string) {
  const res = await supabase.from('savings_allocations').insert({ goal_id: goalId, amount_cents, note: note ?? null })
  if (res.error) throw new Error(res.error.message)
}

export async function listPurchases(): Promise<Purchase[]> {
  // The vote counts come from a grouped view, and PostgREST cannot embed one:
  // it has no foreign key to walk from purchases, so asking for
  // `v_purchase_votes(...)` inside the select fails as soon as the schema cache
  // is rebuilt. Two plain reads, joined here, cannot break that way.
  const [purchases, votes] = await Promise.all([
    supabase.from('purchases').select('*').order('created_at', { ascending: false }),
    supabase.from('v_purchase_votes').select('purchase_id, approvals, rejections'),
  ])
  if (purchases.error) throw new Error(purchases.error.message)
  if (votes.error) throw new Error(votes.error.message)
  type Vote = { purchase_id: string; approvals: number | string; rejections: number | string }
  const byId = new Map<string, Vote>()
  for (const v of (votes.data as Vote[] | null) ?? []) byId.set(v.purchase_id, v)
  return ((purchases.data as Purchase[] | null) ?? []).map((p) => {
    const v = byId.get(p.id)
    return { ...p, approvals: Number(v?.approvals ?? 0), rejections: Number(v?.rejections ?? 0) }
  })
}

export async function savePurchase(p: Partial<Purchase> & { title: string; estimated_cents: number }) {
  const clean: Record<string, unknown> = {
    title: p.title,
    description: p.description ?? null,
    supplier: p.supplier ?? null,
    product_url: p.product_url ?? null,
    estimated_cents: p.estimated_cents,
    purpose: p.purpose ?? null,
    priority: p.priority ?? 'normal',
    status: p.status ?? 'proposed',
    required_approvals: p.required_approvals ?? 3,
  }
  if (p.id) return unwrap(await supabase.from('purchases').update(clean).eq('id', p.id).select().single())
  return unwrap(await supabase.from('purchases').insert(clean).select().single())
}

export async function votePurchase(purchaseId: string, memberId: string, vote: 'approve' | 'reject') {
  const res = await supabase.from('purchase_votes').upsert({ purchase_id: purchaseId, member_id: memberId, vote }, { onConflict: 'purchase_id,member_id' })
  if (res.error) throw new Error(res.error.message)
}

export async function setPurchaseStatus(id: string, status: string) {
  const res = await supabase.from('purchases').update({ status }).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

// ---------- periods ----------

export type PeriodKey = 'week' | 'month' | 'quarter' | 'fy' | 'custom'

export function periodRange(key: PeriodKey, custom?: { from: string; to: string }): { from: string; to: string; label: string } {
  const today = new Date()
  const iso = isoDate(today)
  if (key === 'custom' && custom) return { ...custom, label: `${custom.from} to ${custom.to}` }
  if (key === 'week') {
    const monday = mondayOf(today)
    return { from: monday, to: addDays(monday, 6), label: 'This week' }
  }
  if (key === 'month') {
    const from = iso.slice(0, 8) + '01'
    const d = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    return { from, to: isoDate(d), label: 'This month' }
  }
  if (key === 'quarter') {
    const q = Math.floor(today.getMonth() / 3)
    const start = new Date(today.getFullYear(), q * 3, 1)
    const end = new Date(today.getFullYear(), q * 3 + 3, 0)
    return { from: isoDate(start), to: isoDate(end), label: 'This quarter' }
  }
  // Australian financial year: 1 July to 30 June
  const year = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1
  return { from: `${year}-07-01`, to: `${year + 1}-06-30`, label: 'This financial year' }
}

export function useData<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null; loading: boolean; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => {
    setLoading(true)
    try {
      const d = await fn()
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, deps)

  useEffect(() => {
    void run()
  }, [run])

  return { data, error, loading, reload: run }
}

export function todayIso(): string {
  return isoDate(new Date())
}
