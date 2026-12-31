import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { listObligations, listPayments, listRentPeople, reversePayment, statusLabel, statusTone, useData } from '../lib/rent'
import { formatDay, money } from '../lib/format'
import { Group, Loading, Nav, Row, Screen, SectionTitle, Sheet, Tile } from '../components/ui'
import { PaySheet } from '../components/PaySheet'

export function RentPerson() {
  const nav = useNavigate()
  const { id = '' } = useParams()
  const people = useData(listRentPeople, [])
  const obligations = useData(() => listObligations({ personId: id }), [id])
  const payments = useData(() => listPayments(id), [id])
  const [payOpen, setPayOpen] = useState(false)
  const [reversing, setReversing] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const person = people.data?.find((p) => p.person_id === id)
  const unpaid = (obligations.data ?? []).filter((o) => Number(o.remaining_cents) > 0 && o.status !== 'exempt')

  const summary = () => {
    const lines = [`${person?.full_name ?? 'Rent'} owes ${money(Number(person?.outstanding_cents ?? 0))}`]
    if (unpaid.length) {
      lines.push('Unpaid weeks:')
      unpaid.forEach((o) => lines.push(`  Week of ${formatDay(o.week_start)}: ${money(Number(o.remaining_cents))} remaining of ${money(Number(o.amount_due_cents))}`))
    } else {
      lines.push('No unpaid weeks.')
    }
    if (Number(person?.credit_cents ?? 0) > 0) lines.push(`Credit held: ${money(Number(person?.credit_cents ?? 0))}`)
    lines.push('KNT Industries')
    return lines.join('\n')
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const reverse = async (paymentId: string) => {
    await reversePayment(paymentId, 'Reversed in app')
    setReversing(null)
    await Promise.all([payments.reload(), obligations.reload(), people.reload()])
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([people.reload(), obligations.reload(), payments.reload()])}>
        <Nav title={person?.full_name ?? 'Person'} back={() => nav('/finance/rent')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => setPayOpen(true)}>Payment</button>} />
        <div className="screen-inner">
          <div className="large-title">{person?.full_name ?? 'Person'}</div>
          <p className="subtitle">Full rent history.</p>
          {(people.loading || obligations.loading) && !person && <Loading />}
          <div className="tiles">
            <Tile label="Outstanding" value={money(Number(person?.outstanding_cents ?? 0))} note="All weeks" />
            <Tile label="Credit held" value={money(Number(person?.credit_cents ?? 0))} note="Paid ahead" />
            <Tile label="Paid to date" value={money(Number(person?.paid_cents ?? 0))} note="Recorded payments" />
            <Tile label="Billed" value={money(Number(person?.billed_cents ?? 0))} note="All weeks" />
          </div>

          <SectionTitle>Weeks</SectionTitle>
          <Group>
            {(obligations.data ?? []).slice(0, 12).map((o) => (
              <Row
                key={o.id}
                label={`Week of ${formatDay(o.week_start)}`}
                sub={`${money(Number(o.amount_due_cents))} due · ${money(Number(o.paid_cents))} paid`}
                value={Number(o.remaining_cents) > 0 ? money(Number(o.remaining_cents)) : '✓'}
                tag={statusLabel(o.status)}
                tone={statusTone(o.status)}
              />
            ))}
            {!(obligations.data ?? []).length && <Row label="No weeks yet" />}
          </Group>

          <SectionTitle>Payments</SectionTitle>
          <Group>
            {(payments.data ?? []).map((p) => (
              <Row
                key={p.id}
                label={`${money(Number(p.amount_cents))} · ${p.method}`}
                sub={`${formatDay(p.received_on)}${p.bank_reference ? ` · ${p.bank_reference}` : ''}${p.reversed ? ' · reversed' : ''}`}
                onClick={() => setReversing(p.id)}
                tag={p.reversed ? 'reversed' : undefined}
              />
            ))}
            {!(payments.data ?? []).length && <Row label="No payments yet" sub="Record one with the Payment button" />}
          </Group>

          <div style={{ padding: '18px 0 0' }}>
            <button className="btn" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy payment summary'}</button>
          </div>
          <p className="hint">The summary is plain text you can paste into a message to {person?.full_name ?? 'them'}.</p>
        </div>
      </Screen>

      <PaySheet open={payOpen} onClose={() => setPayOpen(false)} people={people.data ?? []} defaultPersonId={id} onSaved={async () => { await Promise.all([people.reload(), obligations.reload(), payments.reload()]) }} />

      <Sheet open={!!reversing} onClose={() => setReversing(null)} title="Reverse this payment?" sub="The payment stays in the history, marked reversed, and its allocations come off the weeks.">
        <div style={{ padding: '8px 16px 0', display: 'grid', gap: 10 }}>
          <button className="btn danger" onClick={() => reversing && void reverse(reversing)}>Reverse payment</button>
          <button className="btn" onClick={() => setReversing(null)}>Keep it</button>
        </div>
      </Sheet>

    </>
  )
}
