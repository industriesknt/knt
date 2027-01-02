import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/auth'
import { listAccounts, listPurchases, listRecurring, listSavings, listTransactions, mondayOfWeek, useData } from '../lib/homeData'
import { addDays, money } from '../lib/finance'
import { Group, Nav, Row, Screen, SectionTitle, Tile } from '../components/ui'
import { formatDay } from '../lib/format'
import { listObligations, listRentPeople, statusLabel, statusTone, syncRent } from '../lib/rent'
import { listApprovals } from '../lib/tasks'
import { listProductRows } from '../lib/merch'
import { listBookings } from '../lib/jobs'

export function Home() {
  const nav = useNavigate()
  const { profile, refresh } = useAuth()
  const accounts = useData(listAccounts, [])
  const savings = useData(listSavings, [])
  const bills = useData(listRecurring, [])
  const purchases = useData(listPurchases, [])
  void purchases
  const week = mondayOfWeek()
  const txns = useData(() => listTransactions({ from: week, to: addDays(week, 6) }), [week])
  const rentPeople = useData(listRentPeople, [])
  // The week's rows are created by rent_sync. Home asks for them the same way the
  // rent screen does, so the list is never empty just because that screen has not
  // been opened yet this week.
  const rentWeek = useData(async () => {
    await syncRent()
    return listObligations({ week })
  }, [week])
  const approvals = useData(listApprovals, [])
  const products = useData(listProductRows, [])
  const bookings = useData(listBookings, [])

  const hour = Number(new Date().toLocaleString('en-US', { timeZone: 'Australia/Brisbane', hour: '2-digit', hour12: false }))
  const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  const balance = (accounts.data ?? []).filter((a) => !a.archived).reduce((s, a) => s + Number(a.balance_cents), 0)
  const allocated = (savings.data ?? []).reduce((s, g) => s + Number(g.allocated_cents), 0)
  const soon = addDays(week, 30)
  const committed = (bills.data ?? []).filter((b) => b.active && b.next_due_on <= soon).reduce((s, b) => s + Number(b.amount_cents), 0)
  const available = balance - allocated - committed
  const incomeWeek = (txns.data ?? []).filter((t) => t.direction === 'in').reduce((s, t) => s + Number(t.amount_cents), 0)
  const dueSoon = (bills.data ?? []).filter((b) => b.active && b.next_due_on <= addDays(week, 14))
  const rentOutstanding = (rentPeople.data ?? []).reduce((s, p) => s + Math.max(0, Number(p.outstanding_cents)), 0)
  const rentExpected = (rentWeek.data ?? []).reduce((s, o) => s + Number(o.amount_due_cents), 0)
  const rentRows = rentWeek.data ?? []
  const rentName = (id: string) => (rentPeople.data ?? []).find((p) => p.person_id === id)?.full_name ?? 'Person'
  const lowStock = (products.data ?? []).filter((p) => p.variant_count > 0 && p.available <= 0).length
  const todayIso = new Date().toISOString().slice(0, 10)
  const bookingsToday = (bookings.data ?? []).filter((b) => b.status === 'confirmed' && b.starts_at.slice(0, 10) === todayIso).length

  // Only what actually needs a decision or a payment. Anything at zero is noise,
  // and rent outstanding is already the headline tile, so it is not repeated here.
  const weekRows = [
    { label: 'Income received', value: incomeWeek, to: '/finance/transactions', money: true },
    { label: 'Upcoming expenses', value: dueSoon.reduce((s, b) => s + Number(b.amount_cents), 0), to: '/finance/recurring', money: true },
  ].filter((r) => r.value > 0)

  const attention = [
    { label: 'Bills due in 14 days', value: dueSoon.length, to: '/finance/recurring', money: false },
    { label: 'Waiting on a decision', value: (approvals.data ?? []).length, to: '/tasks', money: false },
    { label: 'Sold out stock', value: lowStock, to: '/merch/products', money: false },
    { label: 'Bookings today', value: bookingsToday, to: '/workshop/bookings', money: false },
  ].filter((r) => r.value > 0)

  return (
    <Screen onRefresh={() => void Promise.all([accounts.reload(), savings.reload(), bills.reload(), purchases.reload(), txns.reload(), rentPeople.reload(), rentWeek.reload(), approvals.reload(), products.reload(), bookings.reload(), refresh()])}>
      <Nav />
      <div className="screen-inner">
        <div className="large-title">
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </div>
        <p className="subtitle">Week of {formatDay(week)}</p>

        <div className="tiles">
          <Tile label="Bank balance" value={money(balance)} note={(accounts.data ?? []).length ? `${(accounts.data ?? []).length} account${(accounts.data ?? []).length === 1 ? '' : 's'}` : 'No accounts yet'} onClick={() => nav('/finance/accounts')} />
          <Tile label="Available to spend" value={money(available)} note="After savings and bills" onClick={() => nav('/finance/overview')} />
          <Tile label="Storage outstanding" value={money(rentOutstanding)} note="All members" onClick={() => nav('/finance/rent')} />
          <Tile label="Expected this week" value={money(rentExpected)} note="Storage due" onClick={() => nav('/finance/rent')} />
        </div>

        {(rentPeople.data ?? []).length > 0 && (
          <>
            <SectionTitle>Storage this week</SectionTitle>
            <Group>
              {rentRows.map((o) => (
                <Row
                  key={o.id}
                  label={rentName(o.person_id)}
                  sub={`${money(Number(o.rate_cents))} rate · ${money(Number(o.paid_cents))} paid`}
                  value={Number(o.remaining_cents) > 0 ? money(Number(o.remaining_cents)) : '—'}
                  tag={statusLabel(o.status)}
                  tone={statusTone(o.status)}
                  onClick={() => nav(`/finance/rent/person/${o.person_id}`)}
                />
              ))}
              {rentRows.length === 0 && (
                <Row label="Nothing billed this week" sub="Weeks run Monday to Sunday" />
              )}
            </Group>
          </>
        )}

        {weekRows.length > 0 && (
          <>
            <SectionTitle>This week</SectionTitle>
            <Group>
              {weekRows.map((r) => (
                <Row key={r.label} label={r.label} value={r.money ? money(r.value) : String(r.value)} onClick={() => nav(r.to)} />
              ))}
            </Group>
          </>
        )}

        <SectionTitle>Needs attention</SectionTitle>
        <Group>
          {attention.map((r) => (
            <Row key={r.label} label={r.label} value={r.money ? money(r.value) : String(r.value)} onClick={() => nav(r.to)} />
          ))}
          {attention.length === 0 && <Row label="Nothing needs attention" sub="Bills, approvals and bookings show up here when they do" />}
        </Group>

        {(txns.data ?? []).length > 0 && (
          <>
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
            </Group>
          </>
        )}
      </div>
    </Screen>
  )
}
