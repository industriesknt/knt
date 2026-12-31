import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/auth'
import { Group, Nav, Row, Screen, SectionTitle, Sheet } from '../components/ui'

export function Finance() {
  const nav = useNavigate()
  const { refresh } = useAuth()
  const [plan, setPlan] = useState<string | null>(null)

  return (
    <>
      <Screen onRefresh={() => void refresh()}>
        <Nav title="Finance" />
        <div className="screen-inner">
          <div className="large-title">Finance</div>
          <p className="subtitle">Money in, money out, and what is committed.</p>

          <SectionTitle>Money</SectionTitle>
          <Group>
            <Row label="Overview" sub="Balance, cash flow, commitments" onClick={() => nav('/finance/overview')} />
            <Row label="Weekly rent" sub="Members, rates, allocations" onClick={() => nav('/finance/rent')} />
            <Row label="Accounts" sub="Bank and cash balances" onClick={() => nav('/finance/accounts')} />
            <Row label="Transactions" sub="Everything that moved" onClick={() => nav('/finance/transactions')} />
            <Row label="Expenses" sub="Categorised spending" onClick={() => nav('/finance/expenses')} />
            <Row label="Reimbursements" sub="Money owed to members" onClick={() => nav('/finance/reimbursements')} />
          </Group>

          <SectionTitle>Planning</SectionTitle>
          <Group>
            <Row label="Recurring bills" sub="Due dates and commitments" onClick={() => nav('/finance/recurring')} />
            <Row label="Savings" sub="Goals and allocations" onClick={() => nav('/finance/savings')} />
            <Row label="Purchase approvals" sub="Proposed purchases and votes" onClick={() => nav('/finance/approvals')} />
          </Group>

          <SectionTitle>Output</SectionTitle>
          <Group>
            <Row label="Financial reports" sub="CSV exports and printable summary" onClick={() => nav('/reports')} />
            <Row label="Bank import" sub="Commonwealth Bank CSV" onClick={() => nav('/reports/import')} />
          </Group>
        </div>
      </Screen>

      <Sheet open={!!plan} onClose={() => setPlan(null)} title="Not built yet">
        <div className="hint" style={{ padding: '0 16px 8px' }}>{plan}</div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPlan(null)}>Close</button>
        </div>
      </Sheet>
    </>
  )
}
