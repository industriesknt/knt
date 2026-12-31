import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/auth'
import { listAccounts, listPurchases, listRecurring, listSavings, listTransactions, mondayOfWeek, useData } from '../lib/homeData'
import { addDays, money } from '../lib/finance'
import { Group, Nav, Row, Screen, SectionTitle, Tile } from '../components/ui'
import { formatDay } from '../lib/format'

export function Home() {
  const nav = useNavigate()
  const { profile, refresh } = useAuth()
  const accounts = useData(listAccounts, [])
  const savings = useData(listSavings, [])
  const bills = useData(listRecurring, [])
  const purchases = useData(listPurchases, [])
  const week = mondayOfWeek()
  const txns = useData(() => listTransactions({ from: week, to: addDays(week, 6) }), [week])

  const hour = Number(new Date().toLocaleString('en-US', { timeZone: 'Australia/Brisbane', hour: '2-digit', hour12: false }))
  const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  const balance = (accounts.data ?? []).filter((a) => !a.archived).reduce((s, a) => s + Number(a.balance_cents), 0)
  const allocated = (savings.data ?? []).reduce((s, g) => s + Number(g.allocated_cents), 0)
  const soon = addDays(week, 30)
  const committed = (bills.data ?? []).filter((b) => b.active && b.next_due_on <= soon).reduce((s, b) => s + Number(b.amount_cents), 0)
  const available = balance - allocated - committed
  const incomeWeek = (txns.data ?? []).filter((t) => t.direction === 'in').reduce((s, t) => s + Number(t.amount_cents), 0)
  const pending = (purchases.data ?? []).filter((p) => p.status === 'awaiting_approval' || p.status === 'proposed').length
  const dueSoon = (bills.data ?? []).filter((b) => b.active && b.next_due_on <= addDays(week, 14))

  return (
    <Screen onRefresh={() => void Promise.all([accounts.reload(), savings.reload(), bills.reload(), purchases.reload(), txns.reload(), refresh()])}>
      <Nav title="Home" />
      <div className="screen-inner">
        <div className="large-title">
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </div>
        <p className="subtitle">Week of {formatDay(week)}</p>

        <div className="tiles">
          <Tile label="Bank balance" value={money(balance)} note={(accounts.data ?? []).length ? `${(accounts.data ?? []).length} account${(accounts.data ?? []).length === 1 ? '' : 's'}` : 'No accounts yet'} onClick={() => nav('/finance/accounts')} />
          <Tile label="Available to spend" value={money(available)} note="After savings and bills" onClick={() => nav('/finance/overview')} />
          <Tile label="Rent outstanding" value="—" note="Stage 3" onClick={() => nav('/finance')} />
          <Tile label="Expected this week" value="—" note="Stage 3" onClick={() => nav('/finance')} />
        </div>

        <SectionTitle>This week</SectionTitle>
        <Group>
          <Row label="Income received" value={money(incomeWeek)} onClick={() => nav('/finance/transactions')} />
          <Row label="Upcoming expenses" value={money(dueSoon.reduce((s, b) => s + Number(b.amount_cents), 0))} onClick={() => nav('/finance/recurring')} />
        </Group>

        <SectionTitle>Needs attention</SectionTitle>
        <Group>
          <Row label="Pending approvals" value={pending ? String(pending) : '—'} onClick={() => nav('/finance/approvals')} />
          <Row label="Bills due in 14 days" value={dueSoon.length ? String(dueSoon.length) : '—'} onClick={() => nav('/finance/recurring')} />
          <Row label="Important tasks" value="—" tag="S7" onClick={() => nav('/more')} />
          <Row label="Merch orders to fulfil" value="—" tag="S6" onClick={() => nav('/merch')} />
        </Group>

        <SectionTitle>Recent activity</SectionTitle>
        <Group>
          {(txns.data ?? []).slice(0, 4).map((t) => (
            <Row
              key={t.id}
              label={t.description}
              sub={formatDay(t.occurred_on)}
              value={`${t.direction === 'in' ? '+' : '−'}${money(Number(t.amount_cents))}`}
              onClick={() => nav('/finance/transactions')}
            />
          ))}
          {!(txns.data ?? []).length && <Row label="Nothing recorded this week" sub="Payments and expenses show up here" onClick={() => nav('/finance/transactions')} />}
        </Group>
      </div>
    </Screen>
  )
}
