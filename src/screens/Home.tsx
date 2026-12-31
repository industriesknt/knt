import { useState } from 'react'
import { useAuth } from '../state/auth'
import { Group, Nav, Row, Screen, SectionTitle, Tile } from '../components/ui'
import { Sheet } from '../components/ui'
import { mondayOf, weekRangeLabel } from '../lib/format'

export function Home() {
  const { profile, refresh } = useAuth()
  const [plan, setPlan] = useState<{ title: string; stage: string } | null>(null)

  const hour = Number(
    new Date().toLocaleString('en-US', { timeZone: 'Australia/Brisbane', hour: '2-digit', hour12: false }),
  )
  const greeting = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening'
  const firstName = profile?.full_name?.split(' ')[0] ?? ''

  return (
    <>
      <Screen onRefresh={() => void refresh()}>
        <Nav title="Home" />
        <div className="screen-inner">
          <div className="large-title">
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </div>
          <p className="subtitle">{weekRangeLabel(mondayOf())}</p>

          <div className="tiles">
            <Tile label="Bank balance" value="—" note="No accounts yet" onClick={() => setPlan({ title: 'Bank accounts', stage: 'stage 2, finance' })} />
            <Tile label="Available to spend" value="—" note="After commitments" onClick={() => setPlan({ title: 'Available funds', stage: 'stage 2, finance' })} />
            <Tile label="Rent outstanding" value="—" note="All members" onClick={() => setPlan({ title: 'Weekly rent', stage: 'stage 3, rent' })} />
            <Tile label="Expected this week" value="—" note="Rent plus storage" onClick={() => setPlan({ title: 'Expected income', stage: 'stage 3, rent' })} />
          </div>

          <SectionTitle>This week</SectionTitle>
          <Group>
            <Row label="Income received" value="—" onClick={() => setPlan({ title: 'Income received', stage: 'stage 2, finance' })} />
            <Row label="Upcoming expenses" value="—" onClick={() => setPlan({ title: 'Upcoming expenses', stage: 'stage 2, finance' })} />
          </Group>

          <SectionTitle>Needs attention</SectionTitle>
          <Group>
            <Row label="Important tasks" value="—" onClick={() => setPlan({ title: 'Tasks', stage: 'stage 7, tasks' })} />
            <Row label="Workshop bookings" value="—" onClick={() => setPlan({ title: 'Bookings', stage: 'stage 5, workshop' })} />
            <Row label="Pending approvals" value="—" onClick={() => setPlan({ title: 'Purchase approvals', stage: 'stage 2, finance' })} />
            <Row label="Merch orders to fulfil" value="—" onClick={() => setPlan({ title: 'Merch orders', stage: 'stage 6, merch' })} />
          </Group>

          <SectionTitle>Recent activity</SectionTitle>
          <Group>
            <Row label="Nothing recorded yet" sub="Payments, expenses and jobs will appear here" />
          </Group>
        </div>
      </Screen>

      <Sheet open={!!plan} onClose={() => setPlan(null)} title={plan?.title} sub={`Built in ${plan?.stage}.`}>
        <div className="hint" style={{ padding: '0 16px 8px' }}>
          This screen is part of the foundation build. The working version lands in {plan?.stage}, tested before it comes to you.
        </div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPlan(null)}>
            Close
          </button>
        </div>
      </Sheet>
    </>
  )
}
