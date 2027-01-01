import { useEffect, useState } from 'react'
import { recordRentPayment, type RentPerson } from '../lib/rent'
import { listAccounts, todayIso, useData } from '../lib/api'
import { FormSheet, SelectField, TextField } from './ui'

export function PaySheet({
  open,
  onClose,
  people,
  defaultPersonId,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  people: RentPerson[]
  defaultPersonId?: string
  onSaved: () => void | Promise<void>
}) {
  const accounts = useData(listAccounts, [])
  const [personId, setPersonId] = useState(defaultPersonId ?? '')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState('')
  const [date, setDate] = useState(todayIso())
  const [method, setMethod] = useState('bank')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const person = people.find((p) => p.person_id === (personId || defaultPersonId))

  // Default to the account the money actually landed in; the bank balance and
  // the member's balance are updated together.
  useEffect(() => {
    if (!accountId && accounts.data?.length) setAccountId(accounts.data[0].id)
  }, [accounts.data, accountId])

  const save = async () => {
    const pid = personId || defaultPersonId || ''
    if (!pid || !amount) {
      setErr('Choose who paid and how much.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await recordRentPayment({
        personId: pid,
        amountCents: Math.round(Number(amount) * 100),
        receivedOn: date,
        accountId: accountId || null,
        method,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      })
      setAmount('')
      setReference('')
      setNotes('')
      await onSaved()
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  // Who paid and how much are the only things a payment cannot do without.
  const ready = Boolean(personId || defaultPersonId) && Number(amount) > 0

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title="Record a rent payment"
      onSave={save}
      saving={saving}
      error={err}
      saveLabel="Record payment"
      canSave={ready}
    >
      <SelectField
        label="Who paid"
        value={personId || defaultPersonId || ''}
        onChange={setPersonId}
        options={[{ value: '', label: 'Choose person' }, ...people.map((p) => ({ value: p.person_id, label: p.full_name }))]}
      />
      <TextField label="Amount (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="250.00" />
      <TextField label="Date received" value={date} onChange={setDate} type="date" />
      <SelectField
        label="Paid into"
        value={accountId}
        onChange={setAccountId}
        options={[{ value: '', label: 'Rent only, not in an account' }, ...(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))]}
      />
      <SelectField
        label="Method"
        value={method}
        onChange={setMethod}
        options={[
          { value: 'bank', label: 'Bank transfer' },
          { value: 'cash', label: 'Cash' },
          { value: 'transfer', label: 'Transfer' },
          { value: 'other', label: 'Other' },
        ]}
      />
      <TextField label="Bank reference" value={reference} onChange={setReference} placeholder="Optional" />
      <TextField label="Notes" value={notes} onChange={setNotes} placeholder="Optional" />
      <div className="hint" style={{ padding: '10px 16px 0' }}>
        {person ? `${person.full_name} currently owes ${(person.outstanding_cents / 100).toFixed(2)}. ` : ''}
        The bank balance and their outstanding balance move together. Money goes to the oldest unpaid weeks first,
        and anything left over is kept as credit.
      </div>
    </FormSheet>
  )
}
