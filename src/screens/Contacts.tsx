import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../state/auth'
import {
  CHOSEN_ROLES, DERIVED_ROLES, FILTER_ROLES, ROLE_LABEL, archiveContact, contactLinks, createContact, getContact, listContacts, roleInUse,
  setChosenRoles, similarContacts, updateContact, isDerived,
  type Contact, type ContactRole,
} from '../lib/contacts'
import { useData } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, PeopleFilter, Row, Screen, SectionTitle, Sheet, TextField } from '../components/ui'

export function Contacts() {
  const nav = useNavigate()
  // Another screen can send him straight to one person, so an order can open
  // the buyer it was sold to.
  const { id: routeId } = useParams()
  const { profile } = useAuth()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('all')
  const contacts = useData(() => listContacts({ search, role: role === 'all' ? undefined : (role as ContactRole) }), [search, role])
  const [detail, setDetail] = useState<Contact | null>(null)
  const [links, setLinks] = useState<{ orders: { id: string; label: string; placed_on: string; status: string; total_cents: number }[]; storage: { id: string; area_name: string | null; rate_cents: number; billed: boolean; active: boolean }[]; vehicles: { id: string; label: string; rego: string | null; area_name: string | null }[]; rentWeeks: { outstanding_cents: number; paid_cents: number; billed_cents: number } | null } | null>(null)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [dupes, setDupes] = useState<Contact[]>([])
  const [confirmArchive, setConfirmArchive] = useState(false)
  // What he says this contact is. Unticking a chip never detaches anything the
  // app has worked out for itself; it only clears his own label.
  const [chosen, setChosen] = useState<ContactRole[]>([])
  const [roleNote, setRoleNote] = useState<string | null>(null)

  const canEdit = profile?.role === 'owner' || profile?.role === 'admin'

  const openContact = async (c: Contact) => {
    setDetail(c)
    setEditing(false)
    setConfirmArchive(false)
    setErr(null)
    setName(c.full_name)
    setPhone(c.phone ?? '')
    setEmail(c.email ?? '')
    setNotes(c.notes ?? '')
    setChosen(c.roles.filter((r) => !isDerived(r)))
    setRoleNote(null)
    setLinks(null)
    try {
      setLinks(await contactLinks(c.id))
    } catch {
      setLinks(null)
    }
  }

  useEffect(() => {
    if (!routeId) {
      setDetail(null)
      return
    }
    let alive = true
    void (async () => {
      try {
        const c = await getContact(routeId)
        if (alive && c) await openContact(c)
      } catch {
        /* a missing contact just leaves the list */
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId])

  const startAdd = () => {
    setName('')
    setPhone('')
    setEmail('')
    setNotes('')
    setDupes([])
    setChosen([])
    setRoleNote(null)
    setErr(null)
    setAdding(true)
  }

  // Before a new contact is made, look for one that already looks like them.
  const checkDupes = async () => {
    if (!name.trim()) return
    try {
      setDupes((await similarContacts(name, phone, email)).filter((c) => c.full_name.toLowerCase() !== name.trim().toLowerCase() || (phone && c.phone === phone)))
    } catch {
      setDupes([])
    }
  }

  const saveNew = async () => {
    setSaving(true)
    setErr(null)
    try {
      const created = await createContact({ full_name: name, phone, email, notes, roles: chosen })
      setAdding(false)
      await contacts.reload()
      await openContact(created)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const saveEdit = async () => {
    if (!detail) return
    setSaving(true)
    setErr(null)
    try {
      await updateContact(detail.id, {
        full_name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        notes: notes.trim() || null,
      })
      await setChosenRoles(detail.id, chosen)
      await contacts.reload()
      setDetail({ ...detail, full_name: name.trim(), phone: phone.trim() || null, email: email.trim() || null, notes: notes.trim() || null })
      setEditing(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const archive = async () => {
    if (!detail) return
    setSaving(true)
    setErr(null)
    try {
      await archiveContact(detail.id, !detail.archived)
      await contacts.reload()
      setDetail({ ...detail, archived: !detail.archived })
      setConfirmArchive(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const toggleRole = async (role: ContactRole) => {
    const on = chosen.includes(role)
    setChosen(on ? chosen.filter((r) => r !== role) : [...chosen, role])
    if (on && detail) {
      try {
        setRoleNote(await roleInUse(detail.id, role))
      } catch {
        setRoleNote(null)
      }
    } else {
      setRoleNote(null)
    }
  }

  // The chips: what he says the contact is. The roles the app works out for
  // itself sit beside them as plain labels, never as tick boxes.
  const roleChips = (
    <>
      <div className="field" style={{ paddingBottom: 4 }}>
        <div className="field-label">What are they?</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
          {CHOSEN_ROLES.map((role) => {
            const on = chosen.includes(role)
            return (
              <button
                key={role}
                type="button"
                className={on ? 'btn primary' : 'btn'}
                style={{ width: 'auto', minHeight: 32, fontSize: 14, padding: '0 14px' }}
                onClick={() => void toggleRole(role)}
              >
                {ROLE_LABEL[role]}
              </button>
            )
          })}
        </div>
      </div>
      {detail && detail.roles.some((r) => DERIVED_ROLES.includes(r)) && (
        <div className="field" style={{ paddingTop: 0 }}>
          <div className="field-label">The app also has them as</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
            {detail.roles.filter((r) => DERIVED_ROLES.includes(r)).map((r) => (
              <span key={r} className="pill neutral">{ROLE_LABEL[r]}</span>
            ))}
          </div>
        </div>
      )}
      {roleNote && <p className="hint" style={{ padding: '0 16px' }}>{roleNote}</p>}
    </>
  )

  return (
    <>
      <Screen onRefresh={() => void contacts.reload()}>
        <Nav
          back={() => nav('/more')}
          right={canEdit ? <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={startAdd}>Add</button> : undefined}
        />
        <div className="screen-inner">
          <div className="large-title">Contacts</div>
          <p className="subtitle">One record per person, with every hat they wear.</p>

          <div style={{ marginBottom: 12 }}>
            <PeopleFilter
              search={search}
              onSearch={setSearch}
              role={role}
              onRole={setRole}
              roles={FILTER_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
            />
          </div>

          {contacts.loading && !contacts.data && <Loading />}
          {contacts.error && <div className="form-error">{contacts.error}</div>}
          <Group>
            {(contacts.data ?? []).map((c) => (
              <Row
                key={c.id}
                label={c.full_name}
                sub={
                  c.roles.length
                    ? c.roles.map((r) => ROLE_LABEL[r]).join(' · ')
                    : c.phone || c.email || 'No roles yet'
                }
                value={c.archived ? 'Archived' : undefined}
                onClick={() => void openContact(c)}
              />
            ))}
            {!(contacts.data ?? []).length && !contacts.loading && (
              <Row
                label={search ? 'Nobody matches that' : 'No contacts yet'}
                sub={search ? 'Try part of a name, a phone number or an email' : 'They are created as you add members, storage customers and suppliers'}
              />
            )}
          </Group>
          {!canEdit && <p className="hint">Only an owner or administrator can change contacts.</p>}
        </div>
      </Screen>

      <Sheet open={!!detail} onClose={() => { setDetail(null); if (routeId) nav('/more/contacts') }} title={detail?.full_name} sub={detail?.roles.map((r) => ROLE_LABEL[r]).join(' · ') || undefined}>
        {detail && !editing && (
          <>
            <Group>
              <Row label="Phone" value={detail.phone ?? '—'} />
              <Row label="Email" value={detail.email ?? '—'} />
              {detail.notes && <Row label="Notes" value={detail.notes} />}
              <Row label="Status" value={detail.archived ? 'Archived' : 'Active'} />
            </Group>

            <SectionTitle>What they are attached to</SectionTitle>
            <Group>
              {links === null && <Row label="Loading" />}
              {links && links.storage.map((s) => (
                <Row
                  key={s.id}
                  label={s.area_name ?? 'No space'}
                  sub={s.billed ? `${money(s.rate_cents)} a week` : 'No charge'}
                  value={s.active ? 'Holding' : 'Ended'}
                  onClick={() => nav('/workshop/storage')}
                />
              ))}
              {links && links.vehicles.map((v) => (
                <Row
                  key={v.id}
                  label={v.label}
                  sub={[v.rego, v.area_name].filter(Boolean).join(' · ') || 'No space'}
                  onClick={() => nav(`/workshop/vehicles/${v.id}`)}
                />
              ))}
              {links?.rentWeeks && (
                <Row
                  label="Storage ledger"
                  sub={`${money(links.rentWeeks.billed_cents)} billed · ${money(links.rentWeeks.paid_cents)} paid`}
                  value={links.rentWeeks.outstanding_cents > 0 ? money(links.rentWeeks.outstanding_cents) : 'Square'}
                  onClick={() => nav('/finance/rent')}
                />
              )}
              {links?.orders.map((o) => (
                <Row
                  key={o.id}
                  label={o.label}
                  sub={`${formatDay(o.placed_on)} · ${o.status.replace(/_/g, ' ')}`}
                  value={money(o.total_cents)}
                  onClick={() => nav('/merch/orders')}
                />
              ))}
              {links && !links.storage.length && !links.vehicles.length && !links.rentWeeks && !links.orders.length && (
                <Row label="Nothing attached yet" sub="Agreements, vehicles and orders appear here as they are added" />
              )}
            </Group>

            {canEdit && (
              <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
                <button className="btn" onClick={() => setEditing(true)}>Edit details</button>
                {!confirmArchive ? (
                  <button className="btn" onClick={() => setConfirmArchive(true)}>{detail.archived ? 'Bring back' : 'Archive'}</button>
                ) : (
                  <button className="btn danger" disabled={saving} onClick={() => void archive()}>
                    {saving ? 'Saving…' : detail.archived ? 'Bring this contact back' : 'Archive this contact'}
                  </button>
                )}
                {detail.archived === false && confirmArchive && (
                  <p className="hint">Archiving hides them from pickers. Their agreements, vehicles and history stay exactly where they are.</p>
                )}
              </div>
            )}
            {err && <div className="form-error">{err}</div>}
          </>
        )}

        {detail && editing && (
          <>
            <TextField label="Name" value={name} onChange={setName} />
            <TextField label="Phone" value={phone} onChange={setPhone} inputMode="numeric" />
            <TextField label="Email" value={email} onChange={setEmail} type="email" inputMode="email" />
            {roleChips}
            <TextField label="Notes" value={notes} onChange={setNotes} />
            {err && <div className="form-error">{err}</div>}
            <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
              <button className="btn primary" disabled={saving} onClick={() => void saveEdit()}>{saving ? 'Saving…' : 'Save'}</button>
              <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            <p className="hint" style={{ padding: '10px 16px 0' }}>Changing a name here changes it everywhere, because everything points at this record.</p>
          </>
        )}
      </Sheet>

      <FormSheet open={adding} onClose={() => setAdding(false)} title="Add a contact" sub="Only a name is needed." onSave={saveNew} saving={saving} error={err} saveLabel="Create contact">
        <TextField label="Name" value={name} onChange={setName} />
        <TextField label="Phone" value={phone} onChange={(v) => { setPhone(v); setDupes([]) }} inputMode="numeric" />
        <TextField label="Email" value={email} onChange={(v) => { setEmail(v); setDupes([]) }} type="email" inputMode="email" />
        {roleChips}
        <TextField label="Notes" value={notes} onChange={setNotes} />
        <div style={{ padding: '10px 16px 0' }}>
          <button className="btn" onClick={() => void checkDupes()} disabled={!name.trim()}>Check for an existing contact</button>
        </div>
        {dupes.length > 0 && (
          <Group>
            {dupes.map((d) => (
              <Row
                key={d.id}
                label={d.full_name}
                sub={[d.phone, d.email].filter(Boolean).join(' · ') || 'Already in contacts'}
                value="Use this"
                onClick={() => {
                  setAdding(false)
                  void openContact(d)
                }}
              />
            ))}
          </Group>
        )}
      </FormSheet>
    </>
  )
}
