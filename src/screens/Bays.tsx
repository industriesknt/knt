import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  clearBay, listAreas, listBayBoard, listStorage, listStorageCustomers, listVehicles, setAreaStatus, setBayVehicle,
  setStorageSpace, useData, type BayRow,
} from '../lib/workshop'
import { Group, Loading, Nav, PeopleFilter, Row, Screen, SelectField, Sheet, useFold } from '../components/ui'
import { listContacts, CHOSEN_ROLES, ROLE_LABEL, type ContactRole } from '../lib/contacts'

export function Bays() {
  const nav = useNavigate()
  const board = useData(listBayBoard, [])
  const areas = useData(listAreas, [])
  const storage = useData(listStorage, [])
  const customers = useData(listStorageCustomers, [])
  const vehicles = useData(listVehicles, [])
  const [picked, setPicked] = useState<BayRow | null>(null)
  // A section at a time: opening one folds the others, and tapping the open one
  // folds it away again.
  const fold = useFold<'Shed' | 'Outside' | 'Workshop'>()
  const [areaStatus, setAreaStat] = useState('available')
  // A space is held by a customer or by a vehicle. Either one alone is a complete
  // answer, and nobody is asked for the other.
  const [mode, setMode] = useState<'customer' | 'vehicle'>('customer')
  const [saving, setSaving] = useState(false)
  // Narrow the customer list to who he means, without leaving the sheet.
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('all')
  const contacts = useData(listContacts, [])
  const rolesOf = (customerId: string) => {
    const c = (customers.data ?? []).find((x) => x.id === customerId)
    const contact = (contacts.data ?? []).find((x) => x.id === c?.contact_id)
    return contact?.roles ?? []
  }
  const shownCustomers = (customers.data ?? []).filter((c) => {
    const s = search.trim().toLowerCase()
    const matchesText = !s || c.name.toLowerCase().includes(s) || (c.phone ?? '').toLowerCase().includes(s) || (c.email ?? '').toLowerCase().includes(s)
    const matchesRole = role === 'all' || rolesOf(c.id).includes(role as ContactRole)
    return matchesText && matchesRole
  })
  const [err, setErr] = useState<string | null>(null)

  // Billing detail for the customer holding a space comes from the storage side,
  // the same list the space picker uses.
  const storageOf = (areaId: string) => (storage.data ?? []).find((s) => s.area_id === areaId && s.active)
  const rowsFor = (customerId: string) => (storage.data ?? []).filter((s) => s.customer_id === customerId && s.active)

  // What to write on the row: the board already knows who or what holds the
  // space, so the customer name and the vehicle name can never disagree.
  const occupantText = (b: BayRow) => {
    if (!b.occupant_kind) return null
    const label = b.occupant_label ?? (b.occupant_kind === 'vehicle' ? 'Vehicle' : 'Customer')
    const row = b.occupant_kind === 'customer' ? storageOf(b.area_id) : undefined
    if (row && row.billed === false) return `${label} · no charge`
    return label
  }

  const open = (b: BayRow) => {
    setPicked(b)
    setAreaStat(b.area_status ?? 'available')
    setMode(b.occupant_kind === 'vehicle' ? 'vehicle' : 'customer')
    setErr(null)
  }

  const refresh = async () => {
    await Promise.all([board.reload(), storage.reload(), customers.reload(), vehicles.reload(), areas.reload()])
  }

  // Put a customer in this space. Their agreement follows them, so moving someone
  // frees the space they were in.
  const assign = async (customerId: string) => {
    if (!picked) return
    const rows = rowsFor(customerId)
    const row = rows.find((r) => !r.area_id) ?? rows[0]
    if (!row) {
      setErr('That customer has no storage agreement yet. Add one in Vehicle storage first.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await setStorageSpace(row.id, picked.area_id)
      await refresh()
      setPicked(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  // Put a vehicle in this space on its own: no customer named, no charge raised.
  const assignVehicle = async (vehicleId: string) => {
    if (!picked) return
    setSaving(true)
    setErr(null)
    try {
      await setBayVehicle(picked.area_id, vehicleId)
      await refresh()
      setPicked(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const clearSpace = async () => {
    if (!picked) return
    setSaving(true)
    setErr(null)
    try {
      if (picked.occupant_kind === 'vehicle') await clearBay(picked.area_id)
      else if (picked.agreement_id) await setStorageSpace(picked.agreement_id, null)
      await refresh()
      setPicked(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const save = async () => {
    if (!picked) return
    setSaving(true)
    setErr(null)
    try {
      await setAreaStatus(picked.area_id, areaStatus)
      await Promise.all([board.reload(), areas.reload()])
      setPicked(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const hereElsewhere = (areaId: string | null) => (areas.data ?? []).find((a) => a.id === areaId)?.name ?? null

  return (
    <>
      <Screen onRefresh={() => void refresh()}>
        <Nav back={() => nav('/workshop')} />
        <div className="screen-inner">
          <div className="large-title">Bays</div>
          <p className="subtitle">Tap a space to say who or what is in it.</p>
          {board.loading && !board.data && <Loading />}
          {[
            { title: 'Shed' as const, list: (board.data ?? []).filter((b) => b.kind === 'bay') },
            { title: 'Outside' as const, list: (board.data ?? []).filter((b) => b.kind === 'outside') },
            { title: 'Workshop' as const, list: (board.data ?? []).filter((b) => b.kind !== 'bay' && b.kind !== 'outside') },
          ].filter((g) => g.list.length).map((group) => {
            const isOpen = fold.isOpen(group.title)
            const free = group.list.filter((b) => !b.agreement_id && !b.vehicle_id).length
            return (
            <div key={group.title} className="fold-section">
              <Group>
                <Row
                  head
                  label={group.title}
                  sub={`${group.list.length} spaces · ${free} free`}
                  value={isOpen ? 'Showing' : 'Show'}
                  onClick={() => fold.toggle(group.title)}
                />
              </Group>
              {isOpen && (
                <Group>
                  {group.list.map((b) => (
                    <Row
                      key={b.area_id}
                      label={b.area_name}
                      sub={occupantText(b) ?? undefined}
                      // The status wears the same colours as the storage ledger
                      // chips: green for a free space, red for one in use, amber
                      // for one he marked by hand.
                      tag={b.occupant_kind ? 'Occupied' : b.area_status === 'available' ? 'Available' : 'Marked occupied'}
                      tone={b.occupant_kind ? 'bad' : b.area_status === 'available' ? 'ok' : 'warn'}
                      onClick={() => open(b)}
                    />
                  ))}
                </Group>
              )}
            </div>
            )
          })}
        </div>
      </Screen>

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked?.area_name} sub="Who or what is in this space?">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, padding: '0 16px 10px' }}>
          <button
            className={mode === 'customer' ? 'btn primary' : 'btn'}
            style={{ minWidth: 0, minHeight: 34, fontSize: 15 }}
            onClick={() => setMode('customer')}
          >
            A customer
          </button>
          <button
            className={mode === 'vehicle' ? 'btn primary' : 'btn'}
            style={{ minWidth: 0, minHeight: 34, fontSize: 15 }}
            onClick={() => setMode('vehicle')}
          >
            A vehicle
          </button>
        </div>

        {mode === 'customer' && (
          <PeopleFilter
            search={search}
            onSearch={setSearch}
            role={role}
            onRole={setRole}
            roles={CHOSEN_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
          />
        )}

        {mode === 'customer' && (
          <Group>
            {shownCustomers.map((c) => {
              const rows = rowsFor(c.id)
              const here = rows.some((r) => r.area_id === picked?.area_id)
              const elsewhere = rows.find((r) => r.area_id && r.area_id !== picked?.area_id)
              const spaceName = elsewhere ? hereElsewhere(elsewhere.area_id) : null
              return (
                <Row
                  key={c.id}
                  label={c.name}
                  sub={undefined}
                  tag={here ? 'In this space' : spaceName ? `In ${spaceName}` : !rows.length ? 'No agreement yet' : 'No space yet'}
                  tone={here ? 'neutral' : spaceName ? 'warn' : 'neutral'}
                  onClick={() => !here && void assign(c.id)}
                />
              )
            })}
            {!shownCustomers.length && (
              <Row
                label={(customers.data ?? []).length ? 'Nobody matches that' : 'No customers yet'}
                sub={(customers.data ?? []).length ? 'Try another name or another role' : 'Add one in Vehicle storage'}
              />
            )}
          </Group>
        )}

        {mode === 'vehicle' && (
          <Group>
            {(vehicles.data ?? []).map((v) => {
              const here = v.area_id === picked?.area_id
              const elsewhere = v.area_id && v.area_id !== picked?.area_id ? hereElsewhere(v.area_id) : null
              return (
                <Row
                  key={v.id}
                  label={v.nickname || [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}
                  sub={v.rego ?? undefined}
                  tag={here ? 'In this space' : elsewhere ? `In ${elsewhere}` : 'No space yet'}
                  tone={here ? 'neutral' : elsewhere ? 'warn' : 'neutral'}
                  onClick={() => !here && void assignVehicle(v.id)}
                />
              )
            })}
            {!(vehicles.data ?? []).length && <Row label="No vehicles yet" sub="Add one in Vehicles" />}
          </Group>
        )}

        {picked?.occupant_kind && (
          <div style={{ padding: '12px 16px 0' }}>
            <button className="btn" onClick={() => void clearSpace()} disabled={saving}>
              {picked.occupant_kind === 'vehicle' ? 'Take the vehicle out of this space' : 'Take them out of this space'}
            </button>
          </div>
        )}
        <div className="group" style={{ margin: '12px 16px 0' }}>
          <SelectField
            label="Area status"
            value={areaStatus}
            onChange={setAreaStat}
            options={[
              { value: 'available', label: 'Available' },
              { value: 'occupied', label: 'Occupied' },
              { value: 'reserved', label: 'Reserved' },
              { value: 'maintenance', label: 'Under maintenance' },
            ]}
          />
        </div>
        {err && <div className="form-error">{err}</div>}
        <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
          <button className="btn primary" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save status'}</button>
          <button className="btn" onClick={() => setPicked(null)}>Cancel</button>
        </div>
      </Sheet>
    </>
  )
}
