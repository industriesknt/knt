import { NavLink } from 'react-router-dom'

const icons: Record<string, JSX.Element> = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M3 10.5L12 3l9 7.5V21a1 1 0 01-1 1h-5v-7H9v7H4a1 1 0 01-1-1V10.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  ),
  finance: (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  workshop: (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M14.7 6.3a4 4 0 105.1 5.1L21 12l-9 9-3-3 9-9-.3-.7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M6 18l-2 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ),
  merch: (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M20.6 12.6l-8 8a1.6 1.6 0 01-2.3 0l-6.9-6.9a1.6 1.6 0 01-.4-1.4l1-5.6a1.6 1.6 0 011.3-1.3l5.6-1a1.6 1.6 0 011.4.4l6.9 6.9a1.6 1.6 0 010 2.3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="9" cy="9" r="1.4" fill="currentColor" />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="5" cy="12" r="1.7" fill="currentColor" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" />
      <circle cx="19" cy="12" r="1.7" fill="currentColor" />
    </svg>
  ),
}

const tabs = [
  { to: '/home', label: 'Home', icon: 'home' },
  { to: '/finance', label: 'Finance', icon: 'finance' },
  { to: '/workshop', label: 'Workshop', icon: 'workshop' },
  { to: '/merch', label: 'Merch', icon: 'merch' },
  { to: '/more', label: 'More', icon: 'more' },
]

export function TabBar() {
  return (
    <nav className="tabbar">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          {icons[t.icon]}
          <span>{t.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
