import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSettings, onboardingState, saveSettings, uploadLogo, useData } from '../lib/settings'
import { useAuth } from '../state/auth'
import { applyAccentTokens } from '../lib/accent'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, TextField } from '../components/ui'

export function Settings() {
  const nav = useNavigate()
  const { profile, refresh } = useAuth()
  const settings = useData(getSettings, [])
  const onboarding = useData(onboardingState, [])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const [business, setBusiness] = useState('')
  const [accent, setAccent] = useState('#111111')
  const [threshold, setThreshold] = useState('3')
  const [dueDay, setDueDay] = useState('7')
  const [grace, setGrace] = useState('0')
  const [trackingStart, setTrackingStart] = useState('')

  const canEdit = profile?.role === 'owner' || profile?.role === 'admin'

  useEffect(() => {
    if (!settings.data) return
    setBusiness(settings.data.business_name)
    setAccent(settings.data.accent_colour)
    setThreshold(String(settings.data.approval_threshold))
    setDueDay(String(settings.data.rent_due_weekday))
    setGrace(String(settings.data.rent_grace_days))
    setTrackingStart(settings.data.rent_tracking_starts_on)
  }, [settings.data])

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await saveSettings({
        business_name: business.trim() || 'KNT Industries',
        accent_colour: accent,
        approval_threshold: Number(threshold || '3'),
        rent_due_weekday: Number(dueDay || '7'),
        rent_grace_days: Number(grace || '0'),
        rent_tracking_starts_on: trackingStart,
      })
      applyAccentTokens(accent)
      setOpen(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
      await Promise.all([settings.reload(), refresh()])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const addLogo = async (file: File) => {
    setBusy(true)
    setErr(null)
    try {
      const path = await uploadLogo(file)
      await saveSettings({ logo_path: path })
      await settings.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const checks = [
    { label: 'A bank account', done: (onboarding.data?.accounts ?? 0) > 0, to: '/finance/accounts' },
    { label: 'More than one member', done: (onboarding.data?.members ?? 0) > 1, to: '/more/members' },
    { label: 'At least one vehicle', done: (onboarding.data?.vehicles ?? 0) > 0, to: '/workshop/vehicles' },
    { label: 'Equipment registered', done: (onboarding.data?.equipment ?? 0) > 0, to: '/workshop/equipment' },
    { label: 'A product to sell', done: (onboarding.data?.products ?? 0) > 0, to: '/merch/products' },
    { label: 'A storage agreement', done: (onboarding.data?.storage ?? 0) > 0, to: '/workshop/storage' },
  ]

  return (
    <>
      <Screen onRefresh={() => void Promise.all([settings.reload(), onboarding.reload()])}>
        <Nav title="Settings" back={() => nav('/more')} right={canEdit ? <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Edit</button> : undefined} />
        <div className="screen-inner">
          <div className="large-title">Settings</div>
          <p className="subtitle">How the business and the app are set up.</p>
          {settings.loading && !settings.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          {saved && <div className="hint" style={{ color: 'var(--green)' }}>Saved.</div>}

          {settings.data && (
            <>
              <SectionTitle>Business</SectionTitle>
              <Group>
                <Row label="Name" value={settings.data.business_name} />
                <Row label="Brand accent" value={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ width: 16, height: 16, borderRadius: 4, background: settings.data.accent_colour, display: 'inline-block' }} />{settings.data.accent_colour}</span>} />
                <Row label="Logo" value={settings.data.logo_path ? 'Uploaded' : 'Not set'} sub="Tap Edit to upload" />
                <Row label="Purchase approvals" value={`${settings.data.approval_threshold} approvals`} />
              </Group>

              <SectionTitle>Rent rules</SectionTitle>
              <Group>
                <Row label="Due day" value={['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][Math.max(0, Math.min(6, settings.data.rent_due_weekday - 1))]} />
                <Row label="Grace period" value={`${settings.data.rent_grace_days} days`} />
                <Row label="Tracking starts" value={settings.data.rent_tracking_starts_on} />
              </Group>
            </>
          )}

          <SectionTitle>Access</SectionTitle>
          <Group>
            <Row label="Permissions" value="By role" onClick={() => nav('/more/permissions')} />
            <Row label="Audit log" onClick={() => nav('/more/audit')} />
          </Group>

          <SectionTitle>Onboarding</SectionTitle>
          <Group>
            {checks.map((c) => (
              <Row key={c.label} label={c.label} value={c.done ? 'Done' : 'To do'} onClick={() => nav(c.to)} />
            ))}
          </Group>

          <SectionTitle>Keep alive</SectionTitle>
          <Group>
            <Row label="Database heartbeat" sub="A daily job pings the database so the free project never pauses" value="Daily" />
          </Group>
          <p className="hint">Only an owner or administrator can change these.</p>
        </div>
      </Screen>

      <FormSheet
        open={open}
        onClose={() => {
          setOpen(false)
          // Cancel the preview: put the saved accent back.
          if (settings.data?.accent_colour) applyAccentTokens(settings.data.accent_colour)
        }}
        title="Settings"
        onSave={save}
        saving={busy}
        error={err}
      >
        <TextField label="Business name" value={business} onChange={setBusiness} />
        <label className="field" style={{ display: 'block' }}>
          <div className="field-label">Brand accent colour</div>
          <input
            type="color"
            value={accent}
            onChange={(e) => {
              setAccent(e.target.value)
              applyAccentTokens(e.target.value)
            }}
            style={{ width: 56, height: 36, padding: 0, border: 'none', background: 'transparent' }}
          />
        </label>
        <label className="field" style={{ display: 'block' }}>
          <div className="field-label">Logo</div>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void addLogo(file)
            }}
          />
        </label>
        <TextField label="Approvals needed for a purchase" value={threshold} onChange={setThreshold} inputMode="numeric" />
        <SelectField
          label="Rent due day"
          value={dueDay}
          onChange={setDueDay}
          options={[
            { value: '1', label: 'Monday' },
            { value: '2', label: 'Tuesday' },
            { value: '3', label: 'Wednesday' },
            { value: '4', label: 'Thursday' },
            { value: '5', label: 'Friday' },
            { value: '6', label: 'Saturday' },
            { value: '7', label: 'Sunday' },
          ]}
        />
        <TextField label="Grace days before overdue" value={grace} onChange={setGrace} inputMode="numeric" />
        <TextField label="Rent tracking starts" value={trackingStart} onChange={setTrackingStart} type="date" />
      </FormSheet>
    </>
  )
}
