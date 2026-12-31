import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  deleteTransaction,
  restoreTransaction,
  listAccounts,
  listCategories,
  listMembers,
  listTransactions,
  saveTransaction,
  todayIso,
  useData,
  type Txn,
} from '../lib/api'
import { listRentPeople } from '../lib/rent'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, Sheet, TextField, Empty, SwipeRow, UndoBar } from '../components/ui'

export function Transactions({ kind }: { kind?: string }) {
  const nav = useNavigate()
  const txns = useData(() => listTransactions(kind ? { kind } : {}), [kind])
  const accounts = useData(listAccounts, [])
  const cats = useData(listCategories, [])
  const members = useData(listMembers, [])
  const rentPeople = useData(listRentPeople, [])

  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Txn | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [deleted, setDeleted] = useState<{ id: string; label: string; rent: boolean } | null>(null)
  const undoTimer = useRef<number | null>(null)

  const [direction, setDirection] = useState<'in' | 'out'>('out')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso())
  const [description, setDescription] = useState('')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [supplier, setSupplier] = useState('')
  const [paidBy, setPaidBy] = useState('')
  const [rentPersonId, setRentPersonId] = useState('')
  const [notes, setNotes] = useState('')

  const openAdd = () => {
    setDirection(kind === 'income' ? 'in' : 'out')
    setAmount('')
    setDate(todayIso())
    setDescription('')
    setAccountId(accounts.data?.[0]?.id ?? '')
    setCategoryId('')
    setSupplier('')
    setPaidBy('')
    setRentPersonId('')
    setNotes('')
    setErr(null)
    setOpen(true)
  }

  const save = async () => {
    if (!description.trim() || !amount || !accountId) {
      setErr('Description, amount and account are required.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await saveTransaction({
        description: description.trim(),
        amount_cents: Math.round(Math.abs(Number(amount)) * 100),
        direction,
        account_id: accountId,
        occurred_on: date,
        kind: rentPersonId ? 'rent' : kind ?? (direction === 'in' ? 'income' : 'expense'),
        category_id: categoryId ? Number(categoryId) : null,
        rent_person_id: rentPersonId || null,
        supplier: supplier.trim() || null,
        paid_by: paidBy || null,
        notes: notes.trim() || null,
      })
      setOpen(false)
      await txns.reload()
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  // Delete keeps the record and can be undone. If the transaction is the bank
  // side of a rent payment, the rent side is reversed with it.
  const remove = async (t: Txn) => {
    try {
      const res = await deleteTransaction(t.id)
      setDetail(null)
      if (undoTimer.current) window.clearTimeout(undoTimer.current)
      setDeleted({ id: t.id, label: t.description, rent: res.rent_reversed })
      undoTimer.current = window.setTimeout(() => setDeleted(null), 6000)
      await txns.reload()
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const undo = async () => {
    if (!deleted) return
    const id = deleted.id
    if (undoTimer.current) window.clearTimeout(undoTimer.current)
    setDeleted(null)
    try {
      await restoreTransaction(id)
      await txns.reload()
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const catName = (id: number | null) => cats.data?.find((c) => c.id === id)?.name ?? null
  const acctName = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? ''

  return (
    <>
      <Screen onRefresh={() => void txns.reload()}>
        <Nav
          title={kind === 'expense' ? 'Expenses' : 'Transactions'}
          back={() => nav('/finance')}
          right={
            <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={openAdd}>
              Add
            </button>
          }
        />
        <div className="screen-inner">
          <div className="large-title">{kind === 'expense' ? 'Expenses' : 'Transactions'}</div>
          <p className="subtitle">Everything that moved, newest first.</p>
          {txns.error && <div className="form-error">{txns.error}</div>}
          {txns.loading && !txns.data && <Loading />}
          {txns.data && txns.data.length === 0 && (
            <Group>
              <Row label="Nothing recorded yet" sub="Add the first transaction" onClick={openAdd} />
            </Group>
          )}
          {txns.data && txns.data.length > 0 && (
            <Group>
              {txns.data.map((t) => (
                <SwipeRow key={t.id} onDelete={() => void remove(t)}>
                  <Row
                    label={t.description}
                    sub={[formatDay(t.occurred_on), catName(t.category_id), acctName(t.account_id)].filter(Boolean).join(' · ')}
                    value={`${t.direction === 'in' ? '+' : '−'}${money(Number(t.amount_cents))}`}
                    onClick={() => setDetail(t)}
                  />
                </SwipeRow>
              ))}
            </Group>
          )}
        </div>
      </Screen>

      <FormSheet
        open={open}
        onClose={() => setOpen(false)}
        title={direction === 'in' ? 'Money in' : 'Money out'}
        onSave={save}
        saving={saving}
        error={err}
        saveLabel="Record"
      >
        <SelectField
          label="Direction"
          value={direction}
          onChange={(v) => setDirection(v as 'in' | 'out')}
          options={[
            { value: 'out', label: 'Money out' },
            { value: 'in', label: 'Money in' },
          ]}
        />
        <TextField label="Amount (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="0.00" />
        <TextField label="Date" value={date} onChange={setDate} type="date" />
        <TextField label="Description" value={description} onChange={setDescription} placeholder="Hoist transport" />
        <SelectField
          label="Account"
          value={accountId}
          onChange={setAccountId}
          options={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
        />
        <SelectField
          label="Category"
          value={categoryId}
          onChange={setCategoryId}
          options={[{ value: '', label: 'No category' }, ...(cats.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))]}
        />
        {direction === 'in' && (
          <SelectField
            label="Rent from"
            value={rentPersonId}
            onChange={setRentPersonId}
            options={[{ value: '', label: 'Not rent' }, ...(rentPeople.data ?? []).map((p) => ({ value: p.person_id, label: p.full_name }))]}
          />
        )}
        <TextField label="Supplier" value={supplier} onChange={setSupplier} />
        <SelectField
          label="Paid by"
          value={paidBy}
          onChange={setPaidBy}
          options={[{ value: '', label: 'Business account' }, ...(members.data ?? []).map((m) => ({ value: m.id, label: m.full_name }))]}
        />
        <TextField label="Notes" value={notes} onChange={setNotes} />
        {rentPersonId && (
          <div className="hint" style={{ padding: '10px 16px 0' }}>
            This is recorded as a rent payment as well: it comes off their outstanding weeks and the bank balance in one go.
          </div>
        )}
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.description} sub={detail ? formatDay(detail.occurred_on) : undefined}>
        {detail && (
          <>
            <div className="group" style={{ margin: '0 16px' }}>
              <Row label="Amount" value={money(Number(detail.amount_cents))} strong />
              <Row label="Account" value={acctName(detail.account_id)} />
              <Row label="Category" value={catName(detail.category_id) ?? 'None'} />
              <Row label="Supplier" value={detail.supplier ?? '—'} />
              <Row label="Paid by" value={members.data?.find((m) => m.id === detail.paid_by)?.full_name ?? 'Business'} />
              <Row label="Notes" value={detail.notes ?? '—'} />
            </div>
            <div style={{ padding: '16px 16px 0' }}>
              <button className="btn danger" onClick={() => void remove(detail)}>
                Delete this transaction
              </button>
            </div>
            <p className="hint" style={{ padding: '10px 20px 0' }}>
              Swipe a row to delete it. The record is kept for the audit trail, and you get a few seconds to undo.
            </p>
          </>
        )}
      </Sheet>
      {deleted && (
        <UndoBar
          message={deleted.rent ? `Deleted ${deleted.label} and reversed the rent` : `Deleted ${deleted.label}`}
          onUndo={() => void undo()}
        />
      )}
      {!txns.data?.length && !txns.loading && <Empty title="" />}
    </>
  )
}
