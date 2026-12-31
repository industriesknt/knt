import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listObligations, listRentPeople, statusTone, useData } from '../lib/rent'
import { money } from '../lib/format'
import { Loading, Nav, Screen } from '../components/ui'
import { PaySheet } from '../components/PaySheet'

const toneColour: Record<string, string> = {
  ok: 'var(--green)',
  warn: 'var(--amber)',
  bad: 'var(--red)',
  neutral: 'var(--text-3)',
}

export function RentTable() {
  const nav = useNavigate()
  const people = useData(listRentPeople, [])
  const obligations = useData(() => listObligations({}), [])
  const [payOpen, setPayOpen] = useState(false)
  const [payFor, setPayFor] = useState<string | undefined>(undefined)

  const rows = obligations.data ?? []
  const weeks = Array.from(new Set(rows.map((r) => r.week_start))).sort().reverse()
  const peopleSorted = (people.data ?? []).slice().sort((a, b) => a.full_name.localeCompare(b.full_name))
  const cellFor = (personId: string, week: string) => rows.find((r) => r.person_id === personId && r.week_start === week)

  return (
    <>
      <Screen onRefresh={() => void Promise.all([people.reload(), obligations.reload()])}>
        <Nav title="Rent table" back={() => nav('/finance/rent')} />
        <div className="screen-inner">
          <div className="large-title">Rent table</div>
          <p className="subtitle">Every week, every person. Tap a cell to record a payment.</p>
          {obligations.loading && !obligations.data && <Loading />}
          <div style={{ overflowX: 'auto', border: '0.5px solid var(--sep)', borderRadius: 12, background: 'var(--bg-grouped)' }}>
            <table style={{ borderCollapse: 'separate', borderSpacing: 0, fontSize: 13, minWidth: 120 + peopleSorted.length * 92 }}>
              <thead>
                <tr>
                  <th style={{ position: 'sticky', left: 0, zIndex: 3, background: 'var(--bg-grouped)', textAlign: 'left', padding: '10px 12px', borderBottom: '0.5px solid var(--sep)', minWidth: 110 }}>
                    Week
                  </th>
                  {peopleSorted.map((p) => (
                    <th key={p.person_id} style={{ position: 'sticky', top: 0, background: 'var(--bg-grouped)', padding: '10px 6px', borderBottom: '0.5px solid var(--sep)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {p.full_name}
                    </th>
                  ))}
                  <th style={{ position: 'sticky', top: 0, background: 'var(--bg-grouped)', padding: '10px 8px', borderBottom: '0.5px solid var(--sep)', fontWeight: 600 }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((w) => {
                  const total = peopleSorted.reduce((s, p) => {
                    const c = cellFor(p.person_id, w)
                    return s + (c ? Number(c.paid_cents) : 0)
                  }, 0)
                  const expected = peopleSorted.reduce((s, p) => {
                    const c = cellFor(p.person_id, w)
                    return s + (c ? Number(c.amount_due_cents) : 0)
                  }, 0)
                  return (
                    <tr key={w}>
                      <td style={{ position: 'sticky', left: 0, zIndex: 2, background: 'var(--bg-grouped)', padding: '10px 12px', borderBottom: '0.5px solid var(--sep)', whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {new Date(`${w}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}
                      </td>
                      {peopleSorted.map((p) => {
                        const c = cellFor(p.person_id, w)
                        const tone = c ? statusTone(c.status) : 'neutral'
                        return (
                          <td
                            key={p.person_id}
                            onClick={() => { setPayFor(p.person_id); setPayOpen(true) }}
                            style={{ padding: '10px 6px', borderBottom: '0.5px solid var(--sep)', textAlign: 'center', color: toneColour[tone], fontWeight: 600, cursor: 'pointer' }}
                          >
                            {c ? (Number(c.remaining_cents) > 0 ? money(Number(c.remaining_cents)) : '✓') : '—'}
                          </td>
                        )
                      })}
                      <td style={{ padding: '10px 8px', borderBottom: '0.5px solid var(--sep)', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                        {money(total)} / {money(expected)}
                      </td>
                    </tr>
                  )
                })}
                {!weeks.length && (
                  <tr>
                    <td colSpan={peopleSorted.length + 2} style={{ padding: 18, textAlign: 'center', color: 'var(--text-2)' }}>
                      No weeks yet. Rent tracking starts 28 Dec 2026.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="hint">Green is paid, amber part paid, red overdue. The Total column is collected against expected for that week.</p>
        </div>
      </Screen>

      <PaySheet open={payOpen} onClose={() => setPayOpen(false)} people={people.data ?? []} defaultPersonId={payFor} onSaved={async () => { await people.reload(); await obligations.reload() }} />
    </>
  )
}
