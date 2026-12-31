import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createMember, listMemberProfiles, useData } from '../lib/members'
import { ROLE_LABEL, ROLE_ORDER, type Role } from '../lib/roles'
import { useAuth } from '../state/auth'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

export function Members() {
  const nav = useNavigate()
  const { profile } = useAuth()
  const members = useData(listMemberProfiles, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const canEdit = profile?.role === 'owner' || profile?.role === 'admin'

  const save = async () => {
    if (!name.trim() || !email.trim() || password.length < 8) {
      setErr('Name, email and a password of at least 8 characters are required.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await createMember({ email: email.trim(), password, fullName: name.trim(), role })
      setOpen(false)
      setName('')
      setEmail('')
      setPassword('')
      setRole('member')
      await members.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void members.reload()}>
        <Nav title="Members" back={() => nav('/more')} right={canEdit ? <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button> : undefined} />
        <div className="screen-inner">
          <div className="large-title">Members</div>
          <p className="subtitle">Everyone with an account, their role and their share.</p>
          {members.loading && !members.data && <Loading />}
          {members.error && <div className="form-error">{members.error}</div>}
          <Group>
            {(members.data ?? []).map((m) => (
              <Row
                key={m.id}
                label={m.full_name || m.email || 'Member'}
                sub={`${ROLE_LABEL[m.role]}${m.ownership_pct ? ` · ${m.ownership_pct}%` : ''}${m.active ? '' : ' · inactive'}`}
                onClick={() => nav(`/more/members/${m.id}`)}
              />
            ))}
            {!(members.data ?? []).length && !members.loading && <Row label="No members yet" />}
          </Group>
          {!canEdit && <p className="hint">Only an owner or administrator can add members.</p>}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add a member" sub="Creates their account straight away." onSave={save} saving={saving} error={err} saveLabel="Create account">
        <TextField label="Full name" value={name} onChange={setName} />
        <TextField label="Email" value={email} onChange={setEmail} type="email" inputMode="email" placeholder="name@example.com" />
        <TextField label="Temporary password" value={password} onChange={setPassword} placeholder="At least 8 characters" />
        <SelectField
          label="Role"
          value={role}
          onChange={(v) => setRole(v as Role)}
          options={ROLE_ORDER.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
        />
        <div className="hint" style={{ padding: '10px 16px 0' }}>
          Give them the password in person and they can change it later. Members see only what their role allows.
        </div>
      </FormSheet>
    </>
  )
}
