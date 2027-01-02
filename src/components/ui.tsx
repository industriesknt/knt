import { useEffect, useRef, useState, type ReactNode } from 'react'
import { dmy } from '../lib/format'

export function Nav({ title, back, right }: { title?: string; back?: () => void; right?: ReactNode }) {
  return (
    <div className="nav">
      {back && (
        <button className="nav-back" onClick={back} aria-label="Back">
          <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden>
            <path d="M10 2L2 10l8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {title && <div className="nav-title">{title}</div>}
      <div style={{ flex: 1 }} />
      {right}
    </div>
  )
}

export function Screen({ children, onRefresh }: { children: ReactNode; onRefresh?: () => void }) {
  const [pull, setPull] = useState(0)
  const startY = useRef<number | null>(null)

  return (
    <div
      className="screen"
      onTouchStart={(e) => {
        if (!onRefresh) return
        if (e.currentTarget.scrollTop <= 0) startY.current = e.touches[0].clientY
      }}
      onTouchMove={(e) => {
        if (!onRefresh || startY.current === null) return
        const dy = e.touches[0].clientY - startY.current
        if (dy > 0) setPull(Math.min(dy * 0.45, 64))
      }}
      onTouchEnd={() => {
        if (!onRefresh) return
        if (pull > 48) onRefresh()
        setPull(0)
        startY.current = null
      }}
    >
      {onRefresh && pull > 0 && (
        <div className="ptr" style={{ height: pull }}>
          <span>{pull > 48 ? 'Release to refresh' : 'Pull to refresh'}</span>
        </div>
      )}
      {children}
    </div>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <div className="section-title">{children}</div>
}

export function Group({ children }: { children: ReactNode }) {
  return <div className="group">{children}</div>
}

export function Row({
  label,
  sub,
  value,
  tag,
  tone,
  onClick,
  disabled,
  strong,
  head,
}: {
  label: ReactNode
  sub?: ReactNode
  value?: ReactNode
  tag?: string
  tone?: 'ok' | 'warn' | 'bad' | 'neutral'
  onClick?: () => void
  disabled?: boolean
  strong?: boolean
  /** A section header: same row, tinted so it reads as the bar over the rows. */
  head?: boolean
}) {
  const content = (
    <>
      <div className="row-main">
        <div className="row-label">{label}</div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      {value !== undefined && <div className={`row-value${strong ? ' strong' : ''}`}>{value}</div>}
      {tag && (tone ? <Pill tone={tone}>{tag}</Pill> : <span className="tag">{tag}</span>)}
      {onClick && !disabled && (
        <svg className="chevron" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden>
          <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </>
  )
  if (onClick || disabled) {
    return (
      <button className={`row${head ? ' head' : ''}`} onClick={onClick} disabled={disabled}>
        {content}
      </button>
    )
  }
  return <div className="row">{content}</div>
}

// Swipe left on a row to reveal Delete, the way the phone's own lists work.
// Pointer events cover touch, mouse and pen in one path; vertical movement is
// left alone so the page still scrolls.
export function SwipeRow({ children, onDelete, label = 'Delete' }: { children: ReactNode; onDelete: () => void; label?: string }) {
  const [dx, setDx] = useState(0)
  const start = useRef<{ x: number; y: number; base: number } | null>(null)
  const axis = useRef<'none' | 'x' | 'y'>('none')
  const dragged = useRef(false)
  const WIDTH = 96

  const settle = () => {
    const open = dx <= -WIDTH / 2
    start.current = null
    setDx(open ? -WIDTH : 0)
  }

  return (
    <div className="swipe">
      <button className="swipe-delete" onClick={onDelete} aria-label={label}>
        {label}
      </button>
      <div
        className="swipe-body"
        style={{ transform: `translateX(${dx}px)`, transition: start.current ? 'none' : 'transform 0.18s ease' }}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY, base: dx }
          axis.current = 'none'
          dragged.current = false
        }}
        onPointerMove={(e) => {
          if (!start.current) return
          const mx = e.clientX - start.current.x
          const my = e.clientY - start.current.y
          if (axis.current === 'none') {
            if (Math.abs(mx) < 6 && Math.abs(my) < 6) return
            axis.current = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
          }
          if (axis.current !== 'x') return
          dragged.current = true
          setDx(Math.max(-WIDTH, Math.min(0, start.current.base + mx)))
        }}
        onPointerUp={settle}
        onPointerCancel={settle}
        onPointerLeave={() => {
          if (start.current) settle()
        }}
        onClickCapture={(e) => {
          // A swipe should not also open the row.
          if (dragged.current) {
            e.stopPropagation()
            e.preventDefault()
            dragged.current = false
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function UndoBar({ message, onUndo }: { message: string; onUndo: () => void }) {
  return (
    <div className="undo-bar" role="status">
      <span>{message}</span>
      <button onClick={onUndo}>Undo</button>
    </div>
  )
}

export function Tile({
  label,
  value,
  note,
  tag,
  tone,
  onClick,
  small,
}: {
  label: string
  value: ReactNode
  note?: string
  tag?: string
  tone?: 'ok' | 'warn' | 'bad' | 'neutral'
  onClick?: () => void
  small?: boolean
}) {
  return (
    <button className="tile" onClick={onClick}>
      <div className="tile-label">{label}</div>
      <div className={`tile-value${small ? ' small' : ''}`}>{value}</div>
      {(note || tag) && (
        <div className="tile-note">
          {note}
          {tag && tone && (
            <>
              {note ? ' · ' : ''}
              <Pill tone={tone}>{tag}</Pill>
            </>
          )}
        </div>
      )}
    </button>
  )
}

export function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'neutral'; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {body && <div className="empty-body">{body}</div>}
    </div>
  )
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="loading">
      <div className="spinner" aria-label={label} />
    </div>
  )
}

export function Sheet({
  open,
  onClose,
  title,
  sub,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  sub?: string
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet fade-in" role="dialog" aria-modal="true">
        <div className="sheet-handle" />
        {title && <div className="sheet-title">{title}</div>}
        {sub && <div className="sheet-sub">{sub}</div>}
        <div className="sheet-body">{children}</div>
      </div>
    </>
  )
}

/**
 * One folded section at a time, and tapping the open one shuts it.
 *
 * The screens that fold sections each had their own copy of "set the open one",
 * which could open a section but never close it. This is the only implementation,
 * so a section can never be open and refuse to close again.
 */
export function useFold<K extends string>() {
  const [open, setOpen] = useState<K | null>(null)
  return {
    open,
    isOpen: (key: K) => open === key,
    toggle: (key: K) => setOpen((current) => (current === key ? null : key)),
    close: () => setOpen(null),
  }
}

export function Field({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <label className="field" style={{ display: 'block' }}>
      {label && <div className="field-label">{label}</div>}
      {children}
    </label>
  )
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  inputMode,
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  inputMode?: 'text' | 'decimal' | 'numeric' | 'email'
}) {
  return (
    <Field label={label}>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type={type} inputMode={inputMode} />
    </Field>
  )
}

/**
 * A date the way he writes them: dd/mm/yyyy on the face of the field, whatever
 * the phone's locale says. The picker still does the picking - the phone's own
 * calendar sits invisibly over the text, because tapping a calendar is faster
 * than typing a date on a phone - but its month-first rendering never reaches
 * the screen. Blank stays blank: an empty field reads dd/mm/yyyy in grey.
 */
export function DateField({
  label,
  value,
  onChange,
  placeholder = 'dd/mm/yyyy',
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <Field label={label}>
      <div className="field-date">
        <span className={value ? undefined : 'field-date-empty'}>{value ? dmy(value) : placeholder}</span>
        <input
          type="date"
          aria-label={label ?? 'Date'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => {
            // Chrome and Safari open the calendar from a click; without this the
            // invisible input just takes focus and nothing appears.
            const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void }
            try {
              el.showPicker?.()
            } catch {
              // A picker that refuses to open leaves the field tappable anyway.
            }
          }}
        />
      </div>
    </Field>
  )
}

/**
 * Narrow a list of people to the ones he means: search by name, phone or email,
 * then tap a role. Used by every place that picks a person, so the filter is the
 * same everywhere and there is only one of it.
 */
export function PeopleFilter({
  search,
  onSearch,
  role,
  onRole,
  roles,
}: {
  search: string
  onSearch: (v: string) => void
  role: string
  onRole: (v: string) => void
  roles: { value: string; label: string }[]
}) {
  return (
    <div style={{ padding: '4px 16px 6px' }}>
      <TextField label="Search" value={search} onChange={onSearch} placeholder="Name, phone or email" />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 8 }}>
        {[{ value: 'all', label: 'Anyone' }, ...roles].map((r) => {
          const on = role === r.value
          return (
            <button
              key={r.value}
              type="button"
              className={on ? 'btn primary' : 'btn'}
              style={{ width: 'auto', minHeight: 30, fontSize: 13, padding: '0 12px' }}
              onClick={() => onRole(r.value)}
            >
              {r.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <Field label={label}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ appearance: 'none', background: 'transparent', padding: '2px 0' }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

export function FormSheet({
  open,
  onClose,
  title,
  sub,
  onSave,
  saving,
  error,
  children,
  saveLabel = 'Save',
  canSave,
  extra,
}: {
  open: boolean
  onClose: () => void
  title: string
  sub?: string
  onSave: () => void
  saving?: boolean
  error?: string | null
  children: ReactNode
  saveLabel?: string
  canSave?: boolean
  extra?: ReactNode
}) {
  const ready = canSave !== false
  return (
    <Sheet open={open} onClose={onClose} title={title} sub={sub}>
      <div className="group" style={{ margin: '0 16px' }}>{children}</div>
      {error && <div className="form-error">{error}</div>}
      <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
        <button
          className={`btn primary ${ready ? 'ready' : 'notready'}`}
          onClick={onSave}
          disabled={saving}
        >
          {saving ? 'Saving…' : saveLabel}
        </button>
        {extra}
      </div>
    </Sheet>
  )
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div style={{ height: 6, borderRadius: 3, background: 'var(--fill)', overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)' }} />
    </div>
  )
}
