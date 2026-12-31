import { useState } from 'react'
import { Sheet } from './ui'

const items = [
  { label: 'Payment', sub: 'Rent, storage or merch money in', stage: 'stage 3' },
  { label: 'Expense', sub: 'Something KNT paid for', stage: 'stage 2' },
  { label: 'Vehicle', sub: 'Add a car to the register', stage: 'stage 5' },
  { label: 'Task', sub: 'Something that needs doing', stage: 'stage 7' },
  { label: 'Product', sub: 'A merch item or variant', stage: 'stage 6' },
  { label: 'Order', sub: 'A merch sale', stage: 'stage 6' },
  { label: 'Booking', sub: 'Bay, hoist or equipment time', stage: 'stage 5' },
]

export function QuickAdd() {
  const [open, setOpen] = useState(false)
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
            <button key={i.label} className="row" disabled>
              <div className="row-main">
                <div className="row-label">{i.label}</div>
                <div className="row-sub">{i.sub}</div>
              </div>
              <span className="tag">{i.stage}</span>
            </button>
          ))}
        </div>
        <div className="hint" style={{ padding: '12px 20px 4px' }}>
          Each of these becomes live as its stage lands. Nothing here records anything yet.
        </div>
      </Sheet>
    </>
  )
}
