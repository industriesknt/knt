import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAreas, listBayBoard, listVehicles, moveVehicle, setAreaStatus, useData, type BayRow } from '../lib/workshop'
import { Group, Loading, Nav, Row, Screen, SelectField, Sheet } from '../components/ui'

export function Bays() {
  const nav = useNavigate()
  const board = useData(listBayBoard, [])
  const areas = useData(listAreas, [])
  const vehicles = useData(listVehicles, [])
  const [picked, setPicked] = useState<BayRow | null>(null)
  // A section at a time: the spaces stay folded until he opens Shed or Outside.
  const [openGroup, setOpenGroup] = useState<'Shed' | 'Outside' | 'Workshop' | null>(null)
  const [vehicleId, setVehicleId] = useState('')
  const [areaStatus, setAreaStat] = useState('available')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const open = (b: BayRow) => {
    setPicked(b)
    setVehicleId(b.vehicle_id ?? '')
    setAreaStat(b.area_status ?? 'available')
    setErr(null)
  }

  const save = async () => {
    if (!picked) return
    setSaving(true)
    setErr(null)
    try {
      if (vehicleId) {
        await moveVehicle(vehicleId, picked.area_id, 'in_workshop')
      } else if (picked.vehicle_id) {
        await moveVehicle(picked.vehicle_id, null)
      }
      await setAreaStatus(picked.area_id, areaStatus)
      await Promise.all([board.reload(), vehicles.reload()])
      setPicked(null)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([board.reload(), vehicles.reload(), areas.reload()])}>
        <Nav back={() => nav('/workshop')} />
        <div className="screen-inner">
          <div className="large-title">Bays</div>
          <p className="subtitle">Tap an area to put a car in it or free it up.</p>
          {board.loading && !board.data && <Loading />}
          {[
            { title: 'Shed' as const, list: (board.data ?? []).filter((b) => b.kind === 'bay') },
            { title: 'Outside' as const, list: (board.data ?? []).filter((b) => b.kind === 'outside') },
            { title: 'Workshop' as const, list: (board.data ?? []).filter((b) => b.kind !== 'bay' && b.kind !== 'outside') },
          ].filter((g) => g.list.length).map((group) => {
            const open = openGroup === group.title
            const free = group.list.filter((b) => !b.vehicle_id && b.area_status !== 'occupied').length
            return (
            <div key={group.title}>
              <Group>
                <Row
                  label={group.title}
                  sub={`${group.list.length} spaces · ${free} free`}
                  value={open ? 'Hide' : 'Show'}
                  onClick={() => setOpenGroup(open ? null : group.title)}
                />
              </Group>
              {open && (
                <Group>
                  {group.list.map((b) => (
                    <Row
                      key={b.area_id}
                      label={b.area_name}
                      sub={b.vehicle_id ? [b.vehicle_name, b.rego, b.vehicle_owner].filter(Boolean).join(' · ') : b.area_status}
                      value={b.vehicle_id ? (b.vehicle_status ?? '').replace('_', ' ') : 'Empty'}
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

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked?.area_name} sub="Assign a vehicle or change the area status">
        <div className="group" style={{ margin: '0 16px' }}>
          <SelectField
            label="Vehicle in this area"
            value={vehicleId}
            onChange={setVehicleId}
            options={[{ value: '', label: 'Empty' }, ...(vehicles.data ?? []).map((v) => ({
              value: v.id,
              label: v.nickname || [v.make, v.model, v.rego].filter(Boolean).join(' ') || 'Vehicle',
            }))]}
          />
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
          <button className="btn primary" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          <button className="btn" onClick={() => setPicked(null)}>Cancel</button>
        </div>
      </Sheet>
    </>
  )
}
