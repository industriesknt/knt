import { useEffect, useState } from 'react'
import { listObligations, recordRentPayment, syncPersonWeeks, type RentPerson } from '../lib/rent'
import { listAccounts, todayIso, useData } from '../lib/api'
import { addDays, formatDate, money } from '../lib/format'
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
  const [date, setDate] = useState(() => todayIso())
  const [method, setMethod] = useState('bank')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [coverFrom, setCoverFrom] = useState('')
  const [coverTo, setCoverTo] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const pid = personId || defaultPersonId || ''
  const person = people.find((p) => p.person_id === pid)
  const obligations = useData(() => listObligations({ personId: pid }), [pid])

  // Default to the account the money actually landed in; the bank balance and
  // the member's balance are updated together.
  useEffect(() => {
    if (!accountId && accounts.data?.length) setAccountId(accounts.data[0].id)
  }, [accounts.data, accountId])

  // A payment can be told which days it covers. Those weeks are paid first, in
  // week order; anything left over still goes to the oldest unpaid week, which
  // is what a payment with no dates does.
  const fromIso = coverFrom || null
  const toIso = coverTo || null
  const coverFilled = coverFrom !== '' || coverTo !== ''
  const coverDatesOk = !coverFilled || (fromIso !== null && toIso !== null && fromIso <= toIso)
  const coverRange = fromIso && toIso && fromIso <= toIso ? toIso : null

  // A week that has not been generated yet cannot be paid. Make the payer's weeks
  // exist inside the covered days before counting them, otherwise the line under
  // the fields understates the period and the money for those weeks becomes credit.
  useEffect(() => {
    if (!pid || !coverRange) return
    let alive = true
    void (async () => {
      try {
        await syncPersonWeeks(pid, coverRange)
        if (alive) await obligations.reload()
      } catch {
        // Leave the weeks that already exist; recording still works.
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid, coverRange])

  const covered = fromIso && toIso
    ? (obligations.data ?? [])
        .filter((o) => o.week_start <= toIso && addDays(o.week_start, 6) >= fromIso)
        .sort((a, b) => a.week_start.localeCompare(b.week_start))
    : []
  const coveredUnpaid = covered.reduce((sum, o) => sum + Math.max(0, Number(o.remaining_cents)), 0)
  const manual = (() => {
    if (!fromIso || !toIso) return null
    let left = Math.round(Number(amount || 0) * 100)
    const rows: { obligation_id: string; amount: number }[] = []
    for (const o of covered) {
      if (left <= 0) break
      const take = Math.min(left, Math.max(0, Number(o.remaining_cents)))
      if (take > 0) {
        rows.push({ obligation_id: o.id, amount: take })
        left -= take
      }
    }
    return rows.length ? rows : null
  })()

  const save = async () => {
    if (!pid || !amount) {
      setErr('Choose who paid and how much.')
      return
    }
    if (!coverDatesOk) {
      setErr('The covered days go in as dd/mm/yyyy, with the first day before the last.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await recordRentPayment({
        personId: pid,
        amountCents: Math.round(Number(amount) * 100),
        receivedOn: date || todayIso(),
        accountId: accountId || null,
        method,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
        manual,
        coverFrom: fromIso,
        coverTo: toIso,
      })
      setAmount('')
      setReference('')
      setNotes('')
      setCoverFrom('')
      setCoverTo('')
      setDate(todayIso())
      await onSaved()
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  // Who paid and how much are the only things a payment cannot do without.
  const ready = Boolean(pid) && Number(amount) > 0 && coverDatesOk && date !== ''

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title="Record a storage payment"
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
      <TextField label="Covers from" value={coverFrom} onChange={setCoverFrom} type="date" />
      <TextField label="Covers to" value={coverTo} onChange={setCoverTo} type="date" />
      <div className="hint" style={{ padding: '2px 16px 8px' }}>
        {!coverFilled
          ? 'Leave the two covered days empty and the money goes to the oldest unpaid week first.'
          : !coverDatesOk
            ? 'Pick the first covered day and the last covered day, in that order.'
            : covered.length === 0
              ? `No storage week falls inside ${formatDate(fromIso)} to ${formatDate(toIso)}.`
              : coveredUnpaid === 0
                ? `${covered.length} week${covered.length === 1 ? '' : 's'} from ${formatDate(fromIso)} to ${formatDate(toIso)} are already paid - the money will go to the oldest unpaid week instead.`
                : `${covered.length} week${covered.length === 1 ? '' : 's'} from ${formatDate(fromIso)} to ${formatDate(toIso)}, ${money(coveredUnpaid)} unpaid. ` +
                  (Math.round(Number(amount || 0) * 100) >= coveredUnpaid
                    ? 'This payment covers all of it.'
                    : `This payment covers ${money(Math.round(Number(amount || 0) * 100))} of it, starting at the first week.`)}
      </div>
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
