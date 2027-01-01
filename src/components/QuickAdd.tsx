import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sheet } from './ui'

type Item = { label: string; sub: string; to: string; area: string }

// The + does the obvious thing for the screen you are on, and offers everything
// else underneath. Area is matched against the route.
const items: Item[] = [
  { label: 'Storage payment', sub: 'Money in from a customer', to: '/finance/rent', area: 'finance' },
  { label: 'Expense', sub: 'Something KNT paid for', to: '/finance/expenses', area: 'finance' },
  { label: 'Money in or out', sub: 'Any other transaction', to: '/finance/transactions', area: 'finance' },
  { label: 'Vehicle', sub: 'Add a car to the register', to: '/workshop/vehicles', area: 'workshop' },
  { label: 'Booking', sub: 'Bay, hoist or equipment time', to: '/workshop/bookings', area: 'workshop' },
  { label: 'Job', sub: 'A build or a repair', to: '/workshop/projects', area: 'workshop' },
  { label: 'Product', sub: 'A merch item or variant', to: '/merch/products', area: 'merch' },
  { label: 'Order', sub: 'A merch sale', to: '/merch/orders', area: 'merch' },
  { label: 'Task', sub: 'Something that needs doing', to: '/tasks', area: 'more' },
  { label: 'Document', sub: 'An agreement or manual', to: '/documents', area: 'more' },
]

const areaOf = (path: string) => {
  if (path.startsWith('/finance')) return 'finance'
  if (path.startsWith('/workshop')) return 'workshop'
  if (path.startsWith('/merch')) return 'merch'
  return 'more'
}

export function QuickAdd() {
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const { pathname } = useLocation()
  const area = areaOf(pathname)
  const here = items.filter((i) => i.area === area)
  const elsewhere = items.filter((i) => i.area !== area)
  return (
    <>
      <button className="quick-add" onClick={() => setOpen(true)} aria-label="Quick add">
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
          <path d="M11 4v14M4 11h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Quick add">
        <div className="group" style={{ margin: '0 16px' }}>
          {here.map((i) => (
            <button
              key={i.label}
              className="row"
              onClick={() => {
                setOpen(false)
                nav(i.to)
              }}
            >
              <div className="row-main">
                <div className="row-label">{i.label}</div>
                <div className="row-sub">{i.sub}</div>
              </div>
              <svg className="chevron" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden>
                <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
        <div className="hint" style={{ padding: '12px 20px 4px' }}>
          Everything else
        </div>
        <div className="group" style={{ margin: '0 16px' }}>
          {elsewhere.map((i) => (
            <button
              key={i.label}
              className="row"
              onClick={() => {
                setOpen(false)
                nav(i.to)
              }}
            >
              <div className="row-main">
                <div className="row-label">{i.label}</div>
                <div className="row-sub">{i.sub}</div>
              </div>
              <svg className="chevron" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden>
                <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
