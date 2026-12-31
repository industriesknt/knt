import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listObligations, listRentPeople, statusLabel, statusTone, syncRent, useData } from '../lib/rent'
import { addDays, mondayOf } from '../lib/format'
import { money } from '../lib/format'
import { Group, Loading, Nav, Pill, Row, Screen, SectionTitle, Tile } from '../components/ui'
import { PaySheet } from '../components/PaySheet'

export function Rent() {
  const nav = useNavigate()
  const [week, setWeek] = useState(mondayOf())
  const [payOpen, setPayOpen] = useState(false)
  const [payFor, setPayFor] = useState<string | undefined>(undefined)
  const touchX = useRef<number | null>(null)

  const people = useData(listRentPeople, [])
  const obligations = useData(async () => {
    await syncRent()
    return listObligations({ week })
  }, [week])

  useEffect(() => {
    void people.reload()
  }, [week]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = obligations.data ?? []
  const due = rows.reduce((s, o) => s + Number(o.amount_due_cents), 0)
  const paid = rows.reduce((s, o) => s + Number(o.paid_cents), 0)
  const outstanding = rows.reduce((s, o) => s + Math.max(0, Number(o.remaining_cents)), 0)
  const nameOf = (id: string) => people.data?.find((p) => p.person_id === id)?.full_name ?? 'Person'

  return (
    <>
      <Screen onRefresh={() => void Promise.all([people.reload(), obligations.reload()])}>
        <Nav
          title="Weekly rent"
          back={() => nav('/finance')}
          right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setPayFor(undefined); setPayOpen(true) }}>Payment</button>}
        />
        <div className="screen-inner">
          <div className="large-title">Weekly rent</div>
          <p className="subtitle">Monday to Sunday, Brisbane time.</p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <button className="btn" style={{ width: 40, minHeight: 36, padding: 0 }} onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week">
              ‹
            </button>
            <div style={{ flex: 1, textAlign: 'center', fontWeight: 600 }}>
              Week of {new Date(`${week}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
            <button className="btn" style={{ width: 40, minHeight: 36, padding: 0 }} onClick={() => setWeek(addDays(week, 7))} aria-label="Next week">
              ›
            </button>
          </div>

          <div
            style={{ display: 'flex', gap: 6, marginBottom: 10 }}
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
            onTouchEnd={(e) => {
              if (touchX.current === null) return
              const dx = e.changedTouches[0].clientX - touchX.current
              if (Math.abs(dx) > 60) setWeek(addDays(week, dx > 0 ? -7 : 7))
              touchX.current = null
            }}
          >
            <button className="btn" style={{ minHeight: 34, fontSize: 14, background: 'var(--accent)', color: 'var(--accent-fg)' }} onClick={() => nav('/finance/rent')}>
              Week
            </button>
            <button className="btn" style={{ minHeight: 34, fontSize: 14 }} onClick={() => nav('/finance/rent/table')}>
              Table
            </button>
            <button className="btn" style={{ minHeight: 34, fontSize: 14 }} onClick={() => nav('/finance/rent/people')}>
              People
            </button>
          </div>

          <div className="tiles">
            <Tile label="Expected" value={money(due)} note="This week" />
            <Tile label="Collected" value={money(paid)} note="This week" />
            <Tile label="Outstanding" value={money(outstanding)} note="This week" />
            <Tile label="Credit held" value={money((people.data ?? []).reduce((s, p) => s + Math.max(0, Number(p.credit_cents)), 0))} note="Paid ahead" />
          </div>

          <SectionTitle>This week</SectionTitle>
          {obligations.loading && !obligations.data && <Loading />}
          {obligations.error && <div className="form-error">{obligations.error}</div>}
          <Group>
            {rows.map((o) => (
              <Row
                key={o.id}
                label={nameOf(o.person_id)}
                sub={`${money(Number(o.rate_cents))} rate · ${money(Number(o.paid_cents))} paid`}
                value={Number(o.remaining_cents) > 0 ? money(Number(o.remaining_cents)) : '—'}
                onClick={() => nav(`/finance/rent/person/${o.person_id}`)}
                tag={statusLabel(o.status)}
              />
            ))}
            {!rows.length && !obligations.loading && (
              <Row label="No obligations this week" sub="Rent tracking starts 28 Dec 2026" />
            )}
          </Group>

          <SectionTitle>Status</SectionTitle>
          <Group>
            {(['paid', 'partial', 'outstanding', 'overdue'] as const).map((s) => (
              <Row key={s} label={statusLabel(s)} value={<Pill tone={statusTone(s)}>{s === 'outstanding' ? 'Due' : s === 'partial' ? 'Part' : s === 'overdue' ? 'Late' : 'Paid'}</Pill>} />
            ))}
          </Group>
        </div>
      </Screen>

      <PaySheet open={payOpen} onClose={() => setPayOpen(false)} people={people.data ?? []} defaultPersonId={payFor} onSaved={async () => { await people.reload(); await obligations.reload() }} />
    </>
  )
}
