import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { listMemberProfiles, updateMember, useData } from '../lib/members'
import { ROLE_LABEL, ROLE_ORDER, type Role } from '../lib/roles'
import { useAuth } from '../state/auth'
import { dmy } from '../lib/format'
import { DateField, FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, TextField } from '../components/ui'

export function MemberDetail() {
  const nav = useNavigate()
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const members = useData(listMemberProfiles, [])
  const member = members.data?.find((m) => m.id === id)
  const canEdit = profile?.role === 'owner' || profile?.role === 'admin'

  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [joined, setJoined] = useState('')
  const [contribution, setContribution] = useState('')
  const [ownership, setOwnership] = useState('')
  const [notes, setNotes] = useState('')
  const [active, setActive] = useState('true')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (!member) return
    setName(member.full_name)
    setPhone(member.phone ?? '')
    setRole(member.role)
    setJoined(member.joined_on ?? '')
    setContribution(member.contribution ?? '')
    setOwnership(member.ownership_pct === null ? '' : String(member.ownership_pct))
    setNotes(member.notes ?? '')
    setActive(member.active ? 'true' : 'false')
  }, [member])

  const save = async () => {
    setSaving(true)
    setErr(null)
    try {
      await updateMember(id, {
        full_name: name.trim(),
        phone: phone.trim() || null,
        role,
        joined_on: joined || null,
        contribution: contribution.trim() || null,
        ownership_pct: ownership ? Number(ownership) : null,
        notes: notes.trim() || null,
        active: active === 'true',
      })
      setOpen(false)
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
        <Nav back={() => nav('/more/members')} right={canEdit ? <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Edit</button> : undefined} />
        <div className="screen-inner">
          <div className="large-title">{member?.full_name ?? 'Member'}</div>
          <p className="subtitle">{member ? ROLE_LABEL[member.role] : ''}</p>
          {members.loading && !member && <Loading />}
          {member && (
            <>
              <SectionTitle>Account</SectionTitle>
              <Group>
                <Row label="Email" value={member.email ?? '—'} />
                <Row label="Phone" value={member.phone ?? '—'} />
                <Row label="Role" value={ROLE_LABEL[member.role]} />
                <Row label="Joined" value={member.joined_on ? dmy(member.joined_on) : '—'} />
                <Row label="Status" value={member.active ? 'Active' : 'Inactive'} />
              </Group>
              <SectionTitle>Agreement</SectionTitle>
              <Group>
                <Row label="Ownership" value={member.ownership_pct === null ? '—' : `${member.ownership_pct}%`} />
                <Row label="Contribution" sub={member.contribution ?? 'Not recorded'} />
                <Row label="Notes" sub={member.notes ?? 'None'} />
              </Group>
              <p className="hint">Ownership percentages and contribution agreements are set by an owner or administrator and do not change anyone's permissions on their own.</p>
            </>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Edit member" onSave={save} saving={saving} error={err}>
        <TextField label="Full name" value={name} onChange={setName} />
        <TextField label="Phone" value={phone} onChange={setPhone} inputMode="numeric" />
        <SelectField label="Role" value={role} onChange={(v) => setRole(v as Role)} options={ROLE_ORDER.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
        <DateField label="Joined" value={joined} onChange={setJoined} />
        <TextField label="Ownership %" value={ownership} onChange={setOwnership} inputMode="decimal" placeholder="e.g. 16.67" />
        <TextField label="Contribution agreement" value={contribution} onChange={setContribution} placeholder="What they put in" />
        <TextField label="Notes" value={notes} onChange={setNotes} />
        <SelectField label="Status" value={active} onChange={setActive} options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} />
      </FormSheet>
    </>
  )
}
