import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/auth'
import { useTheme, type ThemeChoice } from '../state/theme'
import { Group, Nav, Row, Screen, SectionTitle, Sheet } from '../components/ui'
import { ROLE_LABEL } from '../lib/roles'
import { APP_VERSION } from '../lib/version'

const themeOptions: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'Match iPhone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function More() {
  const nav = useNavigate()
  const { profile, settings, refresh, signOut } = useAuth()
  const { choice, setChoice } = useTheme()
  const [themeOpen, setThemeOpen] = useState(false)
  const [plan, setPlan] = useState<{ title: string; stage: string } | null>(null)

  return (
    <>
      <Screen onRefresh={() => void refresh()}>
        <Nav title="More" />
        <div className="screen-inner">
          <div className="large-title">More</div>
          <p className="subtitle">{settings?.business_name ?? 'KNT Industries'}</p>

          <SectionTitle>You</SectionTitle>
          <Group>
            <Row label={profile?.full_name || 'Account'} sub={profile?.email ?? ''} value={profile ? ROLE_LABEL[profile.role] : ''} />
          </Group>

          <SectionTitle>Business</SectionTitle>
          <Group>
            <Row label="Members" sub="Accounts, roles and contributions" onClick={() => nav('/more/members')} />
            <Row label="Permissions" sub="What each role can do" onClick={() => nav('/more/permissions')} />
            <Row label="Audit log" sub="Who changed what" onClick={() => nav('/more/audit')} />
            <Row label="Tasks" sub="Shared and personal" tag="S7" onClick={() => setPlan({ title: 'Tasks', stage: 'stage 7' })} />
            <Row label="Content" sub="Reels, hooks and performance" tag="S8" onClick={() => setPlan({ title: 'Content', stage: 'stage 8' })} />
            <Row label="Events" sub="Track days, meets, filming" tag="S8" onClick={() => setPlan({ title: 'Events', stage: 'stage 8' })} />
            <Row label="Documents" sub="Agreements, receipts, manuals" tag="S8" onClick={() => setPlan({ title: 'Documents', stage: 'stage 8' })} />
            <Row label="Business planning" sub="Ideas and expansion" tag="S8" onClick={() => setPlan({ title: 'Business planning', stage: 'stage 8' })} />
            <Row label="Reporting" sub="CSV and PDF exports" tag="S9" onClick={() => setPlan({ title: 'Reporting', stage: 'stage 9' })} />
          </Group>

          <SectionTitle>App</SectionTitle>
          <Group>
            <Row
              label="Appearance"
              value={themeOptions.find((t) => t.value === choice)?.label}
              onClick={() => setThemeOpen(true)}
            />
            <Row label="Brand accent" value={settings?.accent_colour ?? '—'} sub="Set in onboarding" />
            <Row label="Notifications" sub="Overdue rent, bills, low stock" tag="S9" onClick={() => setPlan({ title: 'Notifications', stage: 'stage 9' })} />
            <Row label="Version" value={APP_VERSION} />
          </Group>

          <div style={{ padding: '22px 0 0' }}>
            <button className="btn danger" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>

          <div className="footer-version">
            KNT Industries · v{APP_VERSION}
          </div>
        </div>
      </Screen>

      <Sheet open={themeOpen} onClose={() => setThemeOpen(false)} title="Appearance">
        <div className="group" style={{ margin: '0 16px' }}>
          {themeOptions.map((t) => (
            <button
              key={t.value}
              className="row"
              onClick={() => {
                setChoice(t.value)
                setThemeOpen(false)
              }}
            >
              <div className="row-main">
                <div className="row-label">{t.label}</div>
              </div>
              {choice === t.value && <span style={{ color: 'var(--accent)', fontSize: 17 }}>✓</span>}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={!!plan} onClose={() => setPlan(null)} title={plan?.title} sub={`Built in ${plan?.stage}.`}>
        <div className="hint" style={{ padding: '0 16px 8px' }}>
          Not built yet. It lands in {plan?.stage}, tested before it comes to you.
        </div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPlan(null)}>
            Close
          </button>
        </div>
      </Sheet>
    </>
  )
}
