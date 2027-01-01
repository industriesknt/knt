import { supabase } from './supabase';
import { saveTransaction, todayIso } from './api';
const BUCKET = 'receipts';
function unwrap(res) {
    if (res.error)
        throw new Error(res.error.message);
    return res.data;
}
export async function listReceipts(status = 'to_sort') {
    const res = await supabase
        .from('receipts')
        .select('*')
        .eq('status', status)
        .order('captured_on', { ascending: false })
        .order('created_at', { ascending: false });
    return unwrap(res);
}
async function uploadFile(file) {
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid)
        throw new Error('not signed in');
    const rawExt = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const ext = rawExt.length <= 5 ? rawExt : 'jpg';
    const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const up = await supabase.storage.from(BUCKET).upload(path, file, {
        upsert: false,
        contentType: file.type || 'image/jpeg',
    });
    if (up.error)
        throw new Error(up.error.message);
    return { path, uid };
}
export async function uploadReceipt(file) {
    const { path, uid } = await uploadFile(file);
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
    })
        .select()
        .single();
    if (row.error)
        throw new Error(row.error.message);
    const receipt = row.data;
    // The first photo is also a row of its own, so "every photo of this receipt"
    // is one list rather than a special case for the first one.
    await supabase.from('receipt_photos').insert({
        receipt_id: receipt.id,
        storage_path: path,
        position: 0,
        mime_type: file.type || null,
        size_bytes: file.size ?? null,
    });
    return receipt;
}
export async function listReceiptPhotos(receiptId) {
    const res = await supabase
        .from('receipt_photos')
        .select('id, receipt_id, storage_path, position, mime_type')
        .eq('receipt_id', receiptId)
        .order('position', { ascending: true });
    return unwrap(res);
}
// A second, closer photo of the same receipt. The wide shot keeps the shop and
// the date; the close-up is where the total and the GST line are readable.
export async function addReceiptPhoto(receipt, file) {
    const { path } = await uploadFile(file);
    const existing = await listReceiptPhotos(receipt.id);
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
        .single();
    if (res.error)
        throw new Error(res.error.message);
    return res.data;
}
export async function allPhotoPaths(receipt) {
    try {
        const photos = await listReceiptPhotos(receipt.id);
        if (photos.length)
            return photos.map((p) => p.storage_path);
    }
    catch {
        // Fall through to the single photo the receipt already names.
    }
    return [receipt.storage_path];
}
export async function updateReceipt(id, patch) {
    const res = await supabase.from('receipts').update(patch).eq('id', id);
    if (res.error)
        throw new Error(res.error.message);
}
export async function receiptUrl(path, seconds = 3600) {
    const res = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds);
    if (res.error)
        return null;
    return res.data?.signedUrl ?? null;
}
export async function receiptBlob(path) {
    const res = await supabase.storage.from(BUCKET).download(path);
    if (res.error)
        throw new Error(res.error.message);
    return res.data;
}
// Confirming a receipt is the only thing that creates money records: the pile
// itself never touches the books. One call files the expense with the photo
// attached and marks the receipt filed, so a receipt cannot become two expenses.
export async function fileReceipt(r, f) {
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
    }));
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
        .eq('id', r.id);
    if (res.error)
        throw new Error(res.error.message);
}
export async function deleteReceipt(r) {
    // The row goes first: if the file removal fails, the orphan is invisible
    // rather than the pile showing a receipt with no photo.
    const res = await supabase.from('receipts').delete().eq('id', r.id);
    if (res.error)
        throw new Error(res.error.message);
    await supabase.storage.from(BUCKET).remove([r.storage_path]);
}
// Australian financial year: 1 July to 30 June. A date in Jan-Jun belongs to
// the year that started the previous July.
export function financialYear(iso) {
    const d = new Date(`${iso}T00:00:00`);
    const y = d.getFullYear();
    const startYear = d.getMonth() + 1 >= 7 ? y : y - 1;
    // Australian convention: the year it started, then the last two digits of the
    // year it ends. 1 Jul 2026 - 30 Jun 2027 is FY2026-27.
    return `FY${startYear}-${String(startYear + 1).slice(2)}`;
}
export function fyRange(fy) {
    const startYear = Number(fy.slice(2, 6));
    return { from: `${startYear}-07-01`, to: `${startYear + 1}-06-30` };
}
export async function listFiledReceipts() {
    const res = await supabase
        .from('receipts')
        .select('*, transactions(id, description, occurred_on, amount_cents, gst_cents, category_id, account_id, supplier)')
        .eq('status', 'filed')
        .order('occurred_on', { ascending: false });
    return unwrap(res);
}
export function groupByFinancialYear(rows) {
    const map = new Map();
    for (const r of rows) {
        const day = r.occurred_on ?? r.captured_on;
        const fy = financialYear(day);
        const g = map.get(fy) ?? { fy, ...fyRange(fy), count: 0, total_cents: 0, gst_cents: 0, receipts: [] };
        g.count += 1;
        g.total_cents += r.amount_cents ?? 0;
        g.gst_cents += r.gst_cents ?? 0;
        g.receipts.push(r);
        map.set(fy, g);
    }
    return [...map.values()].sort((a, b) => (a.fy < b.fy ? 1 : -1));
}
