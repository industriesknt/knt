import { useNavigate } from 'react-router-dom'
import { merchFinancials, useData } from '../lib/orders'
import { listRentPeople, listObligations, useData as useRent } from '../lib/rent'
import { listAccounts, listTransactions, periodRange, useData as useFin } from '../lib/api'
import { listStorage, useData as useShop } from '../lib/workshop'
import { money } from '../lib/format'
import { Loading, Nav, Screen } from '../components/ui'

export function ReportPrint() {
  const nav = useNavigate()
  const range = periodRange('month')
  const accounts = useFin(listAccounts, [])
  const txns = useFin(() => listTransactions({ from: range.from, to: range.to }), [range.from, range.to])
  const people = useRent(listRentPeople, [])
  const obligations = useRent(() => listObligations({}), [])
  const storage = useShop(listStorage, [])
  const merch = useData(merchFinancials, [])

  const balance = (accounts.data ?? []).filter((a) => !a.archived).reduce((s, a) => s + Number(a.balance_cents), 0)
  const income = (txns.data ?? []).filter((t) => t.direction === 'in').reduce((s, t) => s + Number(t.amount_cents), 0)
  const expenses = (txns.data ?? []).filter((t) => t.direction === 'out').reduce((s, t) => s + Number(t.amount_cents), 0)
  const rentOutstanding = (people.data ?? []).reduce((s, p) => s + Math.max(0, Number(p.outstanding_cents)), 0)
  const rentCollected = (obligations.data ?? []).reduce((s, o) => s + Number(o.paid_cents), 0)
  const storageWeekly = (storage.data ?? []).filter((s) => s.active).reduce((s, x) => s + Number(x.rate_cents), 0)
  const unpaid = (obligations.data ?? []).filter((o) => Number(o.remaining_cents) > 0 && o.status !== 'exempt').slice(0, 12)

  const loading = accounts.loading || txns.loading || people.loading

  return (
    <Screen>
      <Nav title="Summary" back={() => nav('/reports')} />
      <div className="screen-inner">
        <div className="large-title">KNT Industries</div>
        <p className="subtitle">
          Summary for {range.label} · printed {new Date().toLocaleDateString('en-AU', { timeZone: 'Australia/Brisbane' })}
        </p>
        {loading && <Loading />}

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <tbody>
            {[
              ['Bank balance', money(balance)],
              ['Money in this month', money(income)],
              ['Money out this month', money(expenses)],
              ['Net this month', money(income - expenses)],
              ['Rent collected to date', money(rentCollected)],
              ['Rent outstanding', money(rentOutstanding)],
              ['Storage income per week', money(storageWeekly)],
              ['Merch revenue', money(Number(merch.data?.revenue_cents ?? 0))],
              ['Merch net profit', money(Number(merch.data?.net_profit_cents ?? 0))],
            ].map(([label, value]) => (
              <tr key={label}>
                <td style={{ padding: '8px 0', borderBottom: '0.5px solid var(--sep)' }}>{label}</td>
                <td style={{ padding: '8px 0', borderBottom: '0.5px solid var(--sep)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {unpaid.length > 0 && (
          <>
            <h3 style={{ marginTop: 24 }}>Unpaid rent weeks</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <tbody>
                {unpaid.map((o) => (
                  <tr key={o.id}>
                    <td style={{ padding: '6px 0', borderBottom: '0.5px solid var(--sep)' }}>
                      {people.data?.find((p) => p.person_id === o.person_id)?.full_name ?? 'Person'}
                    </td>
                    <td style={{ padding: '6px 0', borderBottom: '0.5px solid var(--sep)' }}>{o.week_start}</td>
                    <td style={{ padding: '6px 0', borderBottom: '0.5px solid var(--sep)', textAlign: 'right' }}>{money(Number(o.remaining_cents))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <div style={{ padding: '24px 0 0' }}>
          <button className="btn primary" onClick={() => window.print()}>Print or save as PDF</button>
        </div>
      </div>
    </Screen>
  )
}
