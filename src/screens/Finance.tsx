import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/auth'
import { listRentPeople } from '../lib/rent'
import { useData } from '../lib/api'
import { PaySheet } from '../components/PaySheet'
import { Group, Nav, Row, Screen, SectionTitle, Sheet } from '../components/ui'

export function Finance() {
  const nav = useNavigate()
  const { refresh } = useAuth()
  const [plan, setPlan] = useState<string | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const people = useData(listRentPeople, [])

  return (
    <>
      <Screen onRefresh={() => void refresh()}>
        <Nav />
        <div className="screen-inner">
          <div className="large-title">Finance</div>
          <p className="subtitle">Money in, money out, and what is committed.</p>

          <div style={{ padding: '4px 0 0' }}>
            <button className="btn primary" onClick={() => setPayOpen(true)}>Quick rent payment</button>
          </div>

          <SectionTitle>Money</SectionTitle>
          <Group>
            <Row label="Overview" onClick={() => nav('/finance/overview')} />
            <Row label="Weekly rent" onClick={() => nav('/finance/rent')} />
            <Row label="Accounts" onClick={() => nav('/finance/accounts')} />
            <Row label="Transactions" onClick={() => nav('/finance/transactions')} />
            <Row label="Expenses" onClick={() => nav('/finance/expenses')} />
            <Row label="Reimbursements" onClick={() => nav('/finance/reimbursements')} />
            <Row label="Receipts" onClick={() => nav('/finance/receipts')} />
          </Group>

          <SectionTitle>Planning</SectionTitle>
          <Group>
            <Row label="Recurring bills" onClick={() => nav('/finance/recurring')} />
            <Row label="Savings" onClick={() => nav('/finance/savings')} />
            <Row label="Purchase approvals" onClick={() => nav('/finance/approvals')} />
          </Group>

          <SectionTitle>Output</SectionTitle>
          <Group>
            <Row label="Financial reports" onClick={() => nav('/reports')} />
            <Row label="Bank import" onClick={() => nav('/reports/import')} />
          </Group>
        </div>
      </Screen>

      <PaySheet
        open={payOpen}
        onClose={() => setPayOpen(false)}
        people={people.data ?? []}
        onSaved={async () => {
          await people.reload()
          await refresh()
        }}
      />

      <Sheet open={!!plan} onClose={() => setPlan(null)} title="Not built yet">
        <div className="hint" style={{ padding: '0 16px 8px' }}>{plan}</div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPlan(null)}>Close</button>
        </div>
      </Sheet>
    </>
  )
}
