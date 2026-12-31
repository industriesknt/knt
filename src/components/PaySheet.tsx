import { useState } from 'react'
import { recordRentPayment, type RentPerson } from '../lib/rent'
import { todayIso } from '../lib/api'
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
  const [personId, setPersonId] = useState(defaultPersonId ?? '')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso())
  const [method, setMethod] = useState('bank')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const person = people.find((p) => p.person_id === (personId || defaultPersonId))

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

  return (
    <FormSheet open={open} onClose={onClose} title="Record a rent payment" onSave={save} saving={saving} error={err} saveLabel="Record payment">
      <SelectField
        label="Who paid"
        value={personId || defaultPersonId || ''}
        onChange={setPersonId}
        options={[{ value: '', label: 'Choose person' }, ...people.map((p) => ({ value: p.person_id, label: p.full_name }))]}
      />
      <TextField label="Amount (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="250.00" />
      <TextField label="Date received" value={date} onChange={setDate} type="date" />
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
        Money goes to the oldest unpaid weeks first, and anything left over is kept as credit.
      </div>
    </FormSheet>
  )
}
