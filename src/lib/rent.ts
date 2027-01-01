import { supabase } from './supabase'
import { useData } from './api'

export type RentPerson = {
  person_id: string
  full_name: string
  active: boolean
  outstanding_cents: number
  paid_cents: number
  billed_cents: number
  credit_cents: number
}

export type RentObligation = {
  id: string
  person_id: string
  week_start: string
  due_on: string
  rate_cents: number
  amount_due_cents: number
  paid_cents: number
  remaining_cents: number
  status: 'paid' | 'partial' | 'outstanding' | 'overdue' | 'exempt' | 'not_applicable' | 'open'
}

export type RentPayment = {
  id: string
  person_id: string
  amount_cents: number
  received_on: string
  method: string
  bank_reference: string | null
  notes: string | null
  reversed: boolean
  created_at: string
}

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function syncRent(): Promise<void> {
  const { error } = await supabase.rpc('rent_sync')
  if (error) throw new Error(error.message)
}

// Create one person's weeks up to a date. A payment that covers days past the
// last generated week needs those weeks to exist first, or the money for them
// would sit as credit instead of paying them.
export async function syncPersonWeeks(personId: string, until: string): Promise<void> {
  const { error } = await supabase.rpc('knt_rent_sync_person', { p_person: personId, p_until: until })
  if (error) throw new Error(error.message)
}

export async function listRentPeople(): Promise<RentPerson[]> {
  const rows = unwrap(await supabase.from('v_rent_person_summary').select('*').order('full_name'))
  return rows.map((r) => ({
    ...r,
    outstanding_cents: Number(r.outstanding_cents),
    paid_cents: Number(r.paid_cents),
    billed_cents: Number(r.billed_cents),
    credit_cents: Number(r.credit_cents),
  })) as RentPerson[]
}

export async function listObligations(opts: { week?: string; personId?: string } = {}): Promise<RentObligation[]> {
  let q = supabase.from('v_rent_obligations').select('*').order('week_start', { ascending: false })
  if (opts.week) q = q.eq('week_start', opts.week)
  if (opts.personId) q = q.eq('person_id', opts.personId)
  const rows = unwrap(await q)
  return rows.map((r) => ({
    ...r,
    rate_cents: Number(r.rate_cents),
    amount_due_cents: Number(r.amount_due_cents),
    paid_cents: Number(r.paid_cents),
    remaining_cents: Number(r.remaining_cents),
  })) as RentObligation[]
}

export async function listPayments(personId?: string): Promise<RentPayment[]> {
  let q = supabase.from('rent_payments').select('*').order('received_on', { ascending: false })
  if (personId) q = q.eq('person_id', personId)
  return unwrap(await q) as RentPayment[]
}

// A rent payment is money in the bank and money off the member's outstanding
// balance at the same time. This writes both in one database call, so the two
// can never disagree.
export async function recordRentPayment(input: {
  personId: string
  amountCents: number
  receivedOn: string
  accountId?: string | null
  method?: string
  reference?: string
  notes?: string
  manual?: { obligation_id: string; amount: number }[] | null
  coverFrom?: string | null
  coverTo?: string | null
}): Promise<void> {
  const { error } = await supabase.rpc('knt_post_rent_payment', {
    p_person: input.personId,
    p_amount: input.amountCents,
    p_received_on: input.receivedOn,
    p_account: input.accountId ?? null,
    p_method: input.method ?? 'bank',
    p_reference: input.reference ?? null,
    p_notes: input.notes ?? null,
    p_manual: input.manual ?? null,
    p_cover_from: input.coverFrom ?? null,
    p_cover_to: input.coverTo ?? null,
  })
  if (error) throw new Error(error.message)
}

export async function reversePayment(id: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('rent_reverse_payment', { p_payment: id, p_reason: reason })
  if (error) throw new Error(error.message)
}

export async function setRate(personId: string, rateCents: number, from: string): Promise<void> {
  const { error } = await supabase.rpc('rent_set_rate', { p_person: personId, p_rate: rateCents, p_from: from, p_note: null })
  if (error) throw new Error(error.message)
}

export { useData }

export function statusTone(status: string): 'ok' | 'warn' | 'bad' | 'neutral' {
  if (status === 'paid') return 'ok'
  if (status === 'partial') return 'warn'
  if (status === 'outstanding') return 'warn'
  if (status === 'overdue') return 'bad'
  return 'neutral'
}

export function statusLabel(status: string): string {
  if (status === 'outstanding') return 'Outstanding'
  if (status === 'partial') return 'Part paid'
  if (status === 'paid') return 'Paid'
  if (status === 'overdue') return 'Overdue'
  if (status === 'exempt') return 'Exempt'
  if (status === 'not_applicable') return 'N/A'
  return status
}
