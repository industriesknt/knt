import { useEffect, useRef, useState, type ReactNode } from 'react'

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
      {onRefresh && (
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
  onClick,
  disabled,
  strong,
}: {
  label: ReactNode
  sub?: ReactNode
  value?: ReactNode
  tag?: string
  onClick?: () => void
  disabled?: boolean
  strong?: boolean
}) {
  const content = (
    <>
      <div className="row-main">
        <div className="row-label">{label}</div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      {value !== undefined && <div className={`row-value${strong ? ' strong' : ''}`}>{value}</div>}
      {tag && <span className="tag">{tag}</span>}
      {onClick && !disabled && (
        <svg className="chevron" width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden>
          <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </>
  )
  if (onClick || disabled) {
    return (
      <button className="row" onClick={onClick} disabled={disabled}>
        {content}
      </button>
    )
  }
  return <div className="row">{content}</div>
}

export function Tile({
  label,
  value,
  note,
  onClick,
  small,
}: {
  label: string
  value: ReactNode
  note?: string
  onClick?: () => void
  small?: boolean
}) {
  return (
    <button className="tile" onClick={onClick}>
      <div className="tile-label">{label}</div>
      <div className={`tile-value${small ? ' small' : ''}`}>{value}</div>
      {note && <div className="tile-note">{note}</div>}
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
