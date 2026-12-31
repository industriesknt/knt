import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listPermissions, setPermission, useData } from '../lib/members'
import { ROLE_LABEL, ROLE_ORDER, type Role } from '../lib/roles'
import { useAuth } from '../state/auth'
import { Group, Loading, Nav, Row, Screen, SelectField } from '../components/ui'

const PERMISSIONS: { key: string; label: string }[] = [
  { key: 'finance.view', label: 'See finance' },
  { key: 'finance.edit', label: 'Record and edit finance' },
  { key: 'finance.approve', label: 'Approve spending' },
  { key: 'rent.view', label: 'See rent' },
  { key: 'rent.edit', label: 'Record rent payments' },
  { key: 'workshop.view', label: 'See workshop' },
  { key: 'workshop.edit', label: 'Edit workshop' },
  { key: 'merch.view', label: 'See merch' },
  { key: 'merch.edit', label: 'Edit merch' },
  { key: 'members.view', label: 'See members' },
  { key: 'members.edit', label: 'Manage members' },
  { key: 'records.delete', label: 'Delete records' },
  { key: 'settings.edit', label: 'Change settings' },
]

export function Permissions() {
  const nav = useNavigate()
  const { profile } = useAuth()
  const perms = useData(listPermissions, [])
  const [role, setRole] = useState<Role>('member')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const has = (key: string) => (perms.data ?? []).some((p) => p.role === role && p.permission === key)

  const toggle = async (key: string) => {
    if (profile?.role !== 'owner' && profile?.role !== 'admin') {
      setErr('Only an owner or administrator can change permissions.')
      return
    }
    setBusy(key)
    setErr(null)
    try {
      await setPermission(role, key, !has(key))
      await perms.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Screen onRefresh={() => void perms.reload()}>
      <Nav title="Permissions" back={() => nav('/more')} />
      <div className="screen-inner">
        <div className="large-title">Permissions</div>
        <p className="subtitle">What each role can do. Enforced in the database, not just hidden in the app.</p>
        <Group>
          <SelectField label="Role" value={role} onChange={(v) => setRole(v as Role)} options={ROLE_ORDER.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
        </Group>
        {perms.loading && !perms.data && <Loading />}
        {err && <div className="form-error">{err}</div>}
        <Group>
          {PERMISSIONS.map((p) => (
            <Row
              key={p.key}
              label={p.label}
              value={busy === p.key ? '…' : has(p.key) ? '✓' : '—'}
              onClick={() => void toggle(p.key)}
            />
          ))}
        </Group>
        <p className="hint">The owner role is the account that created the business. Removing a permission from the role you are using takes effect immediately.</p>
      </div>
    </Screen>
  )
}
