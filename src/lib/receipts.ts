import { supabase } from './supabase'
import { saveTransaction, todayIso } from './api'

export type ReceiptStatus = 'to_sort' | 'filed' | 'archived'

export type Receipt = {
  id: string
  status: ReceiptStatus
  storage_path: string
  original_name: string | null
  mime_type: string | null
  size_bytes: number | null
  captured_on: string
  supplier: string | null
  amount_cents: number | null
  gst_cents: number | null
  occurred_on: string | null
  read_fields: ReadFields | null
  photo_hash: string | null
  transaction_id: string | null
  notes: string | null
  created_at: string
}

// What the reader pulled off the photo. Kept on the row so a filed receipt can
// always be traced back to what was read versus what he corrected.
export type ReadFields = {
  text?: string
  supplier?: string | null
  amount_cents?: number | null
  gst_cents?: number | null
  occurred_on?: string | null
  confidence?: 'high' | 'medium' | 'low'
  // The fields the reader could not stand behind, so the sheet can point at them.
  unread?: string[]
  read_at?: string
  reader?: string
}

export type FiledFields = {
  description: string
  amount_cents: number
  occurred_on: string
  supplier: string | null
  gst_cents: number | null
  category_id: number | null
  account_id: string
  notes: string | null
}

const BUCKET = 'receipts'

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listReceipts(status: ReceiptStatus = 'to_sort'): Promise<Receipt[]> {
  const res = await supabase
    .from('receipts')
    .select('*')
    .eq('status', status)
    .order('captured_on', { ascending: false })
    .order('created_at', { ascending: false })
  return unwrap(res) as Receipt[]
}

export type ReceiptPhoto = {
  id: string
  receipt_id: string
  storage_path: string
  position: number
  mime_type: string | null
}

async function uploadFile(file: File): Promise<{ path: string; uid: string }> {
  const { data: userData } = await supabase.auth.getUser()
  const uid = userData.user?.id
  if (!uid) throw new Error('not signed in')
  const rawExt = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const ext = rawExt.length <= 5 ? rawExt : 'jpg'
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const up = await supabase.storage.from(BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type || 'image/jpeg',
  })
  if (up.error) throw new Error(up.error.message)
  return { path, uid }
}

// A photo of a receipt is identified by its own bytes: the same picture added
// twice is the same receipt, not two of them.
export async function photoHash(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function findReceiptByHash(hash: string): Promise<Receipt | null> {
  const res = await supabase
    .from('receipts')
    .select('*')
    .eq('photo_hash', hash)
    .neq('status', 'archived')
    .limit(1)
  if (res.error) throw new Error(res.error.message)
  return ((res.data ?? [])[0] as Receipt) ?? null
}

export async function uploadReceipt(file: File): Promise<Receipt> {
  const { path, uid } = await uploadFile(file)
  const hash = await photoHash(file)
  const row = await supabase
    .from('receipts')
    .insert({
      storage_path: path,
      original_name: file.name || null,
      mime_type: file.type || null,
      size_bytes: file.size ?? null,
      uploaded_by: uid,
      status: 'to_sort',
      captured_on: todayIso(),
      photo_hash: hash,
    })
    .select()
    .single()
  if (row.error) throw new Error(row.error.message)
  const receipt = row.data as Receipt
  // The first photo is also a row of its own, so "every photo of this receipt"
  // is one list rather than a special case for the first one.
  await supabase.from('receipt_photos').insert({
    receipt_id: receipt.id,
    storage_path: path,
    position: 0,
    mime_type: file.type || null,
    size_bytes: file.size ?? null,
  })
  return receipt
}

export async function listReceiptPhotos(receiptId: string): Promise<ReceiptPhoto[]> {
  const res = await supabase
    .from('receipt_photos')
    .select('id, receipt_id, storage_path, position, mime_type')
    .eq('receipt_id', receiptId)
    .order('position', { ascending: true })
  return unwrap(res) as ReceiptPhoto[]
}

// A second, closer photo of the same receipt. The wide shot keeps the shop and
// the date; the close-up is where the total and the GST line are readable.
export async function addReceiptPhoto(receipt: Receipt, file: File): Promise<ReceiptPhoto> {
  const { path } = await uploadFile(file)
  const existing = await listReceiptPhotos(receipt.id)
  const res = await supabase
    .from('receipt_photos')
    .insert({
      receipt_id: receipt.id,
      storage_path: path,
      position: existing.length,
      mime_type: file.type || null,
      size_bytes: file.size ?? null,
    })
    .select('id, receipt_id, storage_path, position, mime_type')
    .single()
  if (res.error) throw new Error(res.error.message)
  return res.data as ReceiptPhoto
}

export async function allPhotoPaths(receipt: Receipt): Promise<string[]> {
  try {
    const photos = await listReceiptPhotos(receipt.id)
    if (photos.length) return photos.map((p) => p.storage_path)
  } catch {
    // Fall through to the single photo the receipt already names.
  }
  return [receipt.storage_path]
}

export async function updateReceipt(id: string, patch: Partial<Receipt>): Promise<void> {
  const res = await supabase.from('receipts').update(patch).eq('id', id)
  if (res.error) throw new Error(res.error.message)
}

export async function receiptUrl(path: string, seconds = 3600): Promise<string | null> {
  const res = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds)
  if (res.error) return null
  return res.data?.signedUrl ?? null
}

export async function receiptBlob(path: string): Promise<Blob> {
  const res = await supabase.storage.from(BUCKET).download(path)
  if (res.error) throw new Error(res.error.message)
  return res.data as Blob
}

// Confirming a receipt is the only thing that creates money records: the pile
// itself never touches the books. One call files the expense with the photo
// attached and marks the receipt filed, so a receipt cannot become two expenses.
export async function fileReceipt(r: Receipt, f: FiledFields): Promise<void> {
  const txn = (await saveTransaction({
    description: f.description,
    amount_cents: Math.round(Math.abs(f.amount_cents)),
    direction: 'out',
    account_id: f.account_id,
    occurred_on: f.occurred_on,
    kind: 'expense',
    category_id: f.category_id,
    supplier: f.supplier,
    gst_cents: f.gst_cents,
    receipt_path: r.storage_path,
    notes: f.notes,
  })) as unknown as { id: string }
  const res = await supabase
    .from('receipts')
    .update({
      status: 'filed',
      transaction_id: txn.id,
      supplier: f.supplier,
      amount_cents: Math.round(Math.abs(f.amount_cents)),
      gst_cents: f.gst_cents,
      occurred_on: f.occurred_on,
      notes: f.notes,
    })
    .eq('id', r.id)
  if (res.error) throw new Error(res.error.message)
}

export async function deleteReceipt(r: Receipt): Promise<void> {
  // The row goes first: if the file removal fails, the orphan is invisible
  // rather than the pile showing a receipt with no photo.
  const res = await supabase.from('receipts').delete().eq('id', r.id)
  if (res.error) throw new Error(res.error.message)
  await supabase.storage.from(BUCKET).remove([r.storage_path])
}

// Australian financial year: 1 July to 30 June. A date in Jan-Jun belongs to
// the year that started the previous July.
export function financialYear(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  const y = d.getFullYear()
  const startYear = d.getMonth() + 1 >= 7 ? y : y - 1
  // Australian convention: the year it started, then the last two digits of the
  // year it ends. 1 Jul 2026 - 30 Jun 2027 is FY2026-27.
  return `FY${startYear}-${String(startYear + 1).slice(2)}`
}

export function fyRange(fy: string): { from: string; to: string } {
  const startYear = Number(fy.slice(2, 6))
  return { from: `${startYear}-07-01`, to: `${startYear + 1}-06-30` }
}

// A filed receipt with the expense it became. The tax drawer needs the expense
// side for the description, category and account, and the receipt side for the
// photo and the GST that was confirmed against it.
export type FiledReceipt = Receipt & {
  transactions:
    | {
        id: string
        description: string
        occurred_on: string
        amount_cents: number
        gst_cents: number | null
        category_id: number | null
        account_id: string
        supplier: string | null
      }
    | null
}

export async function listFiledReceipts(): Promise<FiledReceipt[]> {
  const res = await supabase
    .from('receipts')
    .select('*, transactions(id, description, occurred_on, amount_cents, gst_cents, category_id, account_id, supplier)')
    .eq('status', 'filed')
    .order('occurred_on', { ascending: false })
  return unwrap(res) as FiledReceipt[]
}

export type FyGroup = {
  fy: string
  from: string
  to: string
  count: number
  total_cents: number
  gst_cents: number
  receipts: FiledReceipt[]
}

export function groupByFinancialYear(rows: FiledReceipt[]): FyGroup[] {
  const map = new Map<string, FyGroup>()
  for (const r of rows) {
    const day = r.occurred_on ?? r.captured_on
    const fy = financialYear(day)
    const g = map.get(fy) ?? { fy, ...fyRange(fy), count: 0, total_cents: 0, gst_cents: 0, receipts: [] }
    g.count += 1
    g.total_cents += r.amount_cents ?? 0
    g.gst_cents += r.gst_cents ?? 0
    g.receipts.push(r)
    map.set(fy, g)
  }
  return [...map.values()].sort((a, b) => (a.fy < b.fy ? 1 : -1))
}
