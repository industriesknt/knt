import { useAuth } from '../state/auth'
import { SectionList } from './SectionList'

export function Finance() {
  const { refresh } = useAuth()
  return (
    <SectionList
      title="Finance"
      subtitle="Money in, money out, and what is committed."
      onRefresh={() => void refresh()}
      sections={[
        {
          heading: 'Money',
          items: [
            { label: 'Overview', sub: 'Balance, cash flow, obligations', stage: 'stage 2' },
            { label: 'Weekly rent', sub: 'Members, rates, allocations', stage: 'stage 3' },
            { label: 'Transactions', sub: 'Bank entries and reconciliation', stage: 'stage 2' },
            { label: 'Expenses', sub: 'Categorised spending', stage: 'stage 2' },
            { label: 'Reimbursements', sub: 'Money owed to members', stage: 'stage 2' },
          ],
        },
        {
          heading: 'Planning',
          items: [
            { label: 'Recurring bills', sub: 'Due dates and commitments', stage: 'stage 2' },
            { label: 'Savings', sub: 'Goals and allocations', stage: 'stage 2' },
            { label: 'Purchase approvals', sub: 'Proposed purchases', stage: 'stage 2' },
          ],
        },
        {
          heading: 'Output',
          items: [{ label: 'Financial reports', sub: 'CSV and PDF exports', stage: 'stage 9' }],
        },
      ]}
    />
  )
}
