import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { addDays, isoDate, mondayOf } from './format';
function unwrap(res) {
    if (res.error)
        throw new Error(res.error.message);
    return res.data;
}
export async function listAccounts() {
    return unwrap(await supabase.from('v_account_balances').select('*').order('archived').order('name'));
}
export async function listCategories() {
    return unwrap(await supabase.from('expense_categories').select('id, name').order('sort_order'));
}
export async function listMembers() {
    return unwrap(await supabase.from('profiles').select('id, full_name, role').order('full_name'));
}
export async function listTransactions(f = {}) {
    let q = supabase.from('transactions').select('*').eq('archived', false).order('occurred_on', { ascending: false }).order('created_at', { ascending: false });
    if (f.from)
        q = q.gte('occurred_on', f.from);
    if (f.to)
        q = q.lte('occurred_on', f.to);
    if (f.accountId)
        q = q.eq('account_id', f.accountId);
    if (f.categoryId)
        q = q.eq('category_id', f.categoryId);
    if (f.kind)
        q = q.eq('kind', f.kind);
    q = q.limit(f.limit ?? 300);
    return unwrap(await q);
}
export async function saveTransaction(t) {
    if (t.id) {
        const { id, ...rest } = t;
        return unwrap(await supabase.from('transactions').update(rest).eq('id', id).select().single());
    }
    return unwrap(await supabase.from('transactions').insert(t).select().single());
}
// Deleting a transaction archives it and, if it is the bank side of a rent
// payment, reverses the rent side too. Undo puts both back.
export async function deleteTransaction(id) {
    const { data, error } = await supabase.rpc('knt_delete_transaction', { p_txn: id });
    if (error)
        throw new Error(error.message);
    return data;
}
export async function restoreTransaction(id) {
    const { error } = await supabase.rpc('knt_restore_transaction', { p_txn: id });
    if (error)
        throw new Error(error.message);
}
export async function archiveTransaction(id) {
    const res = await supabase.from('transactions').update({ archived: true }).eq('id', id);
    if (res.error)
        throw new Error(res.error.message);
}
export async function listReimbursements() {
    return unwrap(await supabase.from('reimbursements').select('*').order('paid_on', { ascending: false }));
}
export async function saveReimbursement(r) {
    if (r.id) {
        const { id, ...rest } = r;
        return unwrap(await supabase.from('reimbursements').update(rest).eq('id', id).select().single());
    }
    return unwrap(await supabase.from('reimbursements').insert(r).select().single());
}
export async function listRecurring() {
    return unwrap(await supabase.from('recurring_bills').select('*').order('next_due_on'));
}
export async function saveRecurring(b) {
    if (b.id) {
        const { id, ...rest } = b;
        return unwrap(await supabase.from('recurring_bills').update(rest).eq('id', id).select().single());
    }
    return unwrap(await supabase.from('recurring_bills').insert(b).select().single());
}
export async function listSavings() {
    return unwrap(await supabase.from('v_savings_progress').select('*').order('archived').order('name'));
}
export async function saveGoal(g) {
    if (g.id) {
        const { id, allocated_cents: _a, ...rest } = g;
        void _a;
        return unwrap(await supabase.from('savings_goals').update(rest).eq('id', id).select().single());
    }
    const { allocated_cents: _b, ...rest } = g;
    void _b;
    return unwrap(await supabase.from('savings_goals').insert(rest).select().single());
}
export async function allocateToGoal(goalId, amount_cents, note) {
    const res = await supabase.from('savings_allocations').insert({ goal_id: goalId, amount_cents, note: note ?? null });
    if (res.error)
        throw new Error(res.error.message);
}
export async function listPurchases() {
    const { data, error } = await supabase
        .from('purchases')
        .select('*, v_purchase_votes!left(approvals, rejections)')
        .order('created_at', { ascending: false });
    if (error)
        throw new Error(error.message);
    return data.map((r) => {
        const v = r.v_purchase_votes?.[0];
        const { v_purchase_votes: _v, ...rest } = r;
        void _v;
        return { ...rest, approvals: Number(v?.approvals ?? 0), rejections: Number(v?.rejections ?? 0) };
    });
}
export async function savePurchase(p) {
    const clean = {
        title: p.title,
        description: p.description ?? null,
        supplier: p.supplier ?? null,
        product_url: p.product_url ?? null,
        estimated_cents: p.estimated_cents,
        purpose: p.purpose ?? null,
        priority: p.priority ?? 'normal',
        status: p.status ?? 'proposed',
        required_approvals: p.required_approvals ?? 3,
    };
    if (p.id)
        return unwrap(await supabase.from('purchases').update(clean).eq('id', p.id).select().single());
    return unwrap(await supabase.from('purchases').insert(clean).select().single());
}
export async function votePurchase(purchaseId, memberId, vote) {
    const res = await supabase.from('purchase_votes').upsert({ purchase_id: purchaseId, member_id: memberId, vote }, { onConflict: 'purchase_id,member_id' });
    if (res.error)
        throw new Error(res.error.message);
}
export async function setPurchaseStatus(id, status) {
    const res = await supabase.from('purchases').update({ status }).eq('id', id);
    if (res.error)
        throw new Error(res.error.message);
}
export function periodRange(key, custom) {
    const today = new Date();
    const iso = isoDate(today);
    if (key === 'custom' && custom)
        return { ...custom, label: `${custom.from} to ${custom.to}` };
    if (key === 'week') {
        const monday = mondayOf(today);
        return { from: monday, to: addDays(monday, 6), label: 'This week' };
    }
    if (key === 'month') {
        const from = iso.slice(0, 8) + '01';
        const d = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        return { from, to: isoDate(d), label: 'This month' };
    }
    if (key === 'quarter') {
        const q = Math.floor(today.getMonth() / 3);
        const start = new Date(today.getFullYear(), q * 3, 1);
        const end = new Date(today.getFullYear(), q * 3 + 3, 0);
        return { from: isoDate(start), to: isoDate(end), label: 'This quarter' };
    }
    // Australian financial year: 1 July to 30 June
    const year = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
    return { from: `${year}-07-01`, to: `${year + 1}-06-30`, label: 'This financial year' };
}
export function useData(fn, deps) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const run = useCallback(async () => {
        setLoading(true);
        try {
            const d = await fn();
            setData(d);
            setError(null);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
        finally {
            setLoading(false);
        }
    }, deps);
    useEffect(() => {
        void run();
    }, [run]);
    return { data, error, loading, reload: run };
}
export function todayIso() {
    return isoDate(new Date());
}
