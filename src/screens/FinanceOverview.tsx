import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAccounts, listPurchases, listRecurring, listSavings, listTransactions, periodRange, useData, type PeriodKey } from '../lib/api'
import { addDays, formatDay, money, todayLabel } from '../lib/finance'
import { Group, Loading, Nav, Row, Screen, SectionTitle, Tile } from '../components/ui'

const periods: { key: PeriodKey; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'quarter', label: 'Quarter' },
  { key: 'fy', label: 'Fin year' },
]

export function FinanceOverview() {
  const nav = useNavigate()
  const [period, setPeriod] = useState<PeriodKey>('month')
  const range = periodRange(period)
  const accounts = useData(listAccounts, [])
  const txns = useData(() => listTransactions({ from: range.from, to: range.to }), [range.from, range.to])
  const bills = useData(listRecurring, [])
  const savings = useData(listSavings, [])
  const purchases = useData(listPurchases, [])

  const balance = (accounts.data ?? []).filter((a) => !a.archived).reduce((s, a) => s + Number(a.balance_cents), 0)
  const income = (txns.data ?? []).filter((t) => t.direction === 'in').reduce((s, t) => s + Number(t.amount_cents), 0)
  const expenses = (txns.data ?? []).filter((t) => t.direction === 'out').reduce((s, t) => s + Number(t.amount_cents), 0)
  const net = income - expenses
  const allocated = (savings.data ?? []).reduce((s, g) => s + Number(g.allocated_cents), 0)
  const soon = addDays(todayLabel(), 30)
  const committedBills = (bills.data ?? []).filter((b) => b.active && b.next_due_on <= soon).reduce((s, b) => s + Number(b.amount_cents), 0)
  const committedPurchases = (purchases.data ?? [])
    .filter((p) => p.status === 'approved' || p.status === 'awaiting_approval')
    .reduce((s, p) => s + Number(p.estimated_cents), 0)
  const committed = committedBills + committedPurchases
  const available = balance - allocated - committed
  const loading = accounts.loading || txns.loading

  return (
    <Screen onRefresh={() => void Promise.all([accounts.reload(), txns.reload(), bills.reload(), savings.reload(), purchases.reload()])}>
      <Nav title="Finance" back={() => nav('/home')} />
      <div className="screen-inner">
        <div className="large-title">Finance</div>
        <p className="subtitle">{range.label}</p>

        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {periods.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className="btn"
              style={{
                width: 'auto',
                minHeight: 34,
                padding: '0 14px',
                fontSize: 14,
                background: period === p.key ? 'var(--accent)' : 'var(--fill)',
                color: period === p.key ? 'var(--accent-fg)' : 'var(--text)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {loading && !accounts.data && <Loading />}
        {(accounts.error || txns.error) && <div className="form-error">{accounts.error ?? txns.error}</div>}

        <div className="tiles" style={{ marginTop: 12 }}>
          <Tile label="Total balance" value={money(balance)} note="All accounts" onClick={() => nav('/finance/accounts')} />
          <Tile label="Available to spend" value={money(available)} note="After savings and commitments" onClick={() => nav('/finance/savings')} />
          <Tile label="Money in" value={money(income)} note={range.label} onClick={() => nav('/finance/transactions')} />
          <Tile label="Money out" value={money(expenses)} note={range.label} onClick={() => nav('/finance/transactions')} />
          <Tile label="Net cash flow" value={money(net)} note={net >= 0 ? 'Positive' : 'Negative'} />
          <Tile label="Committed" value={money(committed)} note="Bills and approved buys" onClick={() => nav('/finance/recurring')} />
        </div>

        <SectionTitle>Upcoming</SectionTitle>
        <Group>
          {(bills.data ?? []).filter((b) => b.active).slice(0, 5).map((b) => (
            <Row key={b.id} label={b.name} sub={formatDay(b.next_due_on)} value={money(Number(b.amount_cents))} onClick={() => nav('/finance/recurring')} />
          ))}
          {!(bills.data ?? []).length && <Row label="No bills recorded" sub="Add rent, power, internet, subscriptions" onClick={() => nav('/finance/recurring')} />}
        </Group>

        <SectionTitle>Recent</SectionTitle>
        <Group>
          {(txns.data ?? []).slice(0, 6).map((t) => (
            <Row
              key={t.id}
              label={t.description}
              sub={formatDay(t.occurred_on)}
              value={`${t.direction === 'in' ? '+' : '−'}${money(Number(t.amount_cents))}`}
              onClick={() => nav('/finance/transactions')}
            />
          ))}
          {!(txns.data ?? []).length && <Row label="Nothing in this period" sub="Record a payment or an expense" onClick={() => nav('/finance/transactions')} />}
        </Group>
      </div>
    </Screen>
  )
}
