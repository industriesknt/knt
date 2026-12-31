import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listCategories, listRecurring, saveRecurring, todayIso, useData } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

export function Recurring() {
  const nav = useNavigate()
  const { data, loading, error, reload } = useData(listRecurring, [])
  const cats = useData(listCategories, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [interval, setInterval] = useState('monthly')
  const [nextDue, setNextDue] = useState(todayIso())
  const [categoryId, setCategoryId] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const monthly = (data ?? []).filter((b) => b.active).reduce((s, b) => {
    const m = b.interval === 'weekly' ? 4.33 : b.interval === 'fortnightly' ? 2.17 : b.interval === 'quarterly' ? 1 / 3 : b.interval === 'yearly' ? 1 / 12 : 1
    return s + Number(b.amount_cents) * m
  }, 0)

  const save = async () => {
    if (!name.trim() || !amount) {
      setErr('Name and amount are required.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await saveRecurring({
        name: name.trim(),
        amount_cents: Math.round(Number(amount) * 100),
        interval,
        next_due_on: nextDue,
        category_id: categoryId ? Number(categoryId) : null,
      })
      setOpen(false)
      await reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void reload()}>
        <Nav title="Recurring bills" back={() => nav('/finance')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Recurring bills</div>
          <p className="subtitle">About {money(Math.round(monthly))} a month committed</p>
          {error && <div className="form-error">{error}</div>}
          {loading && !data && <Loading />}
          {data && data.length === 0 && (
            <Group><Row label="No recurring bills yet" sub="Rent, electricity, internet, subscriptions" onClick={() => setOpen(true)} /></Group>
          )}
          {data && data.length > 0 && (
            <Group>
              {data.map((b) => (
                <Row key={b.id} label={b.name} sub={`${b.interval} · next ${formatDay(b.next_due_on)}`} value={money(Number(b.amount_cents))} tag={b.active ? undefined : 'off'} />
              ))}
            </Group>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Recurring bill" onSave={save} saving={saving} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="Electricity" />
        <TextField label="Amount (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="0.00" />
        <SelectField label="How often" value={interval} onChange={setInterval} options={[
          { value: 'weekly', label: 'Weekly' },
          { value: 'fortnightly', label: 'Fortnightly' },
          { value: 'monthly', label: 'Monthly' },
          { value: 'quarterly', label: 'Quarterly' },
          { value: 'yearly', label: 'Yearly' },
        ]} />
        <TextField label="Next due" value={nextDue} onChange={setNextDue} type="date" />
        <SelectField label="Category" value={categoryId} onChange={setCategoryId} options={[{ value: '', label: 'No category' }, ...(cats.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))]} />
      </FormSheet>
    </>
  )
}
