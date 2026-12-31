import { useAuth } from '../state/auth'
import { SectionList } from './SectionList'

export function Merch() {
  const { refresh } = useAuth()
  return (
    <SectionList
      title="Merch"
      subtitle="Products, drops, orders and what they actually make."
      onRefresh={() => void refresh()}
      sections={[
        {
          heading: 'Selling',
          items: [
            { label: 'Merch dashboard', sub: 'Sales, stock, profit', stage: 'stage 6' },
            { label: 'Products', sub: 'Sizes, colours, variants', stage: 'stage 6' },
            { label: 'Inventory', sub: 'Stock per variant', stage: 'stage 6' },
            { label: 'Orders', sub: 'Paid, packed, shipped', stage: 'stage 6' },
            { label: 'Preorders', sub: 'Confirmed preorder quantities', stage: 'stage 6' },
          ],
        },
        {
          heading: 'Making',
          items: [
            { label: 'Product ideas', sub: 'Concepts and votes', stage: 'stage 6' },
            { label: 'Collections and drops', sub: 'Street Sweeper and others', stage: 'stage 6' },
            { label: 'Production', sub: 'Runs and timelines', stage: 'stage 6' },
            { label: 'Suppliers', sub: 'Quotes and lead times', stage: 'stage 6' },
            { label: 'Artwork', sub: 'Print files and versions', stage: 'stage 6' },
          ],
        },
        {
          heading: 'Money',
          items: [{ label: 'Merchandise financials', sub: 'Margin and break-even', stage: 'stage 6' }],
        },
      ]}
    />
  )
}
