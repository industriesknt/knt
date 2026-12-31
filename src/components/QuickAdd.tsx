import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from './ui'

const items = [
  { label: 'Payment', sub: 'Rent money in', to: '/finance/rent' },
  { label: 'Expense', sub: 'Something KNT paid for', to: '/finance/expenses' },
  { label: 'Vehicle', sub: 'Add a car to the register', to: '/workshop/vehicles' },
  { label: 'Task', sub: 'Something that needs doing', to: '/tasks' },
  { label: 'Product', sub: 'A merch item or variant', to: '/merch/products' },
  { label: 'Order', sub: 'A merch sale', to: '/merch/orders' },
  { label: 'Booking', sub: 'Bay, hoist or equipment time', to: '/workshop/bookings' },
]

export function QuickAdd() {
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  return (
    <>
      <button className="quick-add" onClick={() => setOpen(true)} aria-label="Quick add">
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
          <path d="M11 4v14M4 11h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Quick add" sub="Record something without hunting for the screen.">
        <div className="group" style={{ margin: '0 16px' }}>
          {items.map((i) => (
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
          Each one opens the screen where you record it.
        </div>
      </Sheet>
    </>
  )
}
