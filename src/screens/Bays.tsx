import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  listAreas, listBayBoard, listStorage, listStorageCustomers, setAreaStatus, setStorageSpace, useData, type BayRow,
} from '../lib/workshop'
import { Group, Loading, Nav, Row, Screen, SelectField, Sheet } from '../components/ui'

export function Bays() {
  const nav = useNavigate()
  const board = useData(listBayBoard, [])
  const areas = useData(listAreas, [])
  const storage = useData(listStorage, [])
  const customers = useData(listStorageCustomers, [])
  const [picked, setPicked] = useState<BayRow | null>(null)
  // A section at a time: the spaces stay folded until he opens Shed or Outside.
  const [openGroup, setOpenGroup] = useState<'Shed' | 'Outside' | 'Workshop' | null>(null)
  const [areaStatus, setAreaStat] = useState('available')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Who is in this space comes from the storage side, the same list the space
  // picker uses, so both screens say the same thing.
  const occupantOf = (areaId: string) => (storage.data ?? []).find((s) => s.area_id === areaId && s.active)
  const rowsFor = (customerId: string) => (storage.data ?? []).filter((s) => s.customer_id === customerId && s.active)

  const open = (b: BayRow) => {
    setPicked(b)
    setAreaStat(b.area_status ?? 'available')
    setErr(null)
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
      await Promise.all([board.reload(), storage.reload(), areas.reload()])
      setPicked(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const clearSpace = async () => {
    if (!picked) return
    const occupant = occupantOf(picked.area_id)
    if (!occupant) return
    setSaving(true)
    setErr(null)
    try {
      await setStorageSpace(occupant.id, null)
      await Promise.all([board.reload(), storage.reload(), areas.reload()])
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

  return (
    <>
      <Screen onRefresh={() => void Promise.all([board.reload(), storage.reload(), customers.reload(), areas.reload()])}>
        <Nav back={() => nav('/workshop')} />
        <div className="screen-inner">
          <div className="large-title">Bays</div>
          <p className="subtitle">Tap a space to say which customer is in it.</p>
          {board.loading && !board.data && <Loading />}
          {[
            { title: 'Shed' as const, list: (board.data ?? []).filter((b) => b.kind === 'bay') },
            { title: 'Outside' as const, list: (board.data ?? []).filter((b) => b.kind === 'outside') },
            { title: 'Workshop' as const, list: (board.data ?? []).filter((b) => b.kind !== 'bay' && b.kind !== 'outside') },
          ].filter((g) => g.list.length).map((group) => {
            const isOpen = openGroup === group.title
            const free = group.list.filter((b) => !b.vehicle_id && b.area_status !== 'occupied').length
            return (
            <div key={group.title}>
              <Group>
                <Row
                  label={group.title}
                  sub={`${group.list.length} spaces · ${free} free`}
                  value={isOpen ? 'Showing' : 'Show'}
                  onClick={() => setOpenGroup(group.title)}
                />
              </Group>
              {isOpen && (
                <Group>
                  {group.list.map((b) => (
                    <Row
                      key={b.area_id}
                      label={b.area_name}
                      sub={occupantOf(b.area_id) ? (occupantOf(b.area_id)!.billed === false ? `${occupantOf(b.area_id)!.customer_name} · no charge` : occupantOf(b.area_id)!.customer_name) : b.area_status}
                      value={occupantOf(b.area_id) ? 'Occupied' : 'Empty'}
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

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked?.area_name} sub="Which customer is in this space?">
        <Group>
          {(customers.data ?? []).map((c) => {
            const rows = rowsFor(c.id)
            const here = rows.some((r) => r.area_id === picked?.area_id)
            const elsewhere = rows.find((r) => r.area_id && r.area_id !== picked?.area_id)
            const spaceName = elsewhere ? (areas.data ?? []).find((a) => a.id === elsewhere.area_id)?.name : null
            return (
              <Row
                key={c.id}
                label={c.name}
                sub={!rows.length ? 'No agreement yet' : here ? 'In this space' : spaceName ? `In ${spaceName}` : 'No space yet'}
                value={here ? 'Here' : 'Put here'}
                onClick={() => !here && void assign(c.id)}
              />
            )
          })}
          {!(customers.data ?? []).length && <Row label="No customers yet" sub="Add one in Vehicle storage" />}
        </Group>
        {occupantOf(picked?.area_id ?? '') && (
          <div style={{ padding: '12px 16px 0' }}>
            <button className="btn" onClick={() => void clearSpace()} disabled={saving}>Take them out of this space</button>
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
