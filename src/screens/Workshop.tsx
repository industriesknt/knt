import { useNavigate } from 'react-router-dom'
import { listBayBoard, listStorage, useData } from '../lib/workshop'
import { money } from '../lib/format'
import { Group, Loading, Nav, Row, Screen, SectionTitle, Sheet, Tile } from '../components/ui'
import { useState } from 'react'

export function Workshop() {
  const nav = useNavigate()
  const board = useData(listBayBoard, [])
  const storage = useData(listStorage, [])
  const [plan, setPlan] = useState<string | null>(null)

  const bays = (board.data ?? []).filter((b) => b.kind === 'bay')
  const occupied = bays.filter((b) => b.vehicle_id).length
  const storageWeekly = (storage.data ?? []).filter((s) => s.active).reduce((sum, s) => sum + Number(s.rate_cents), 0)

  return (
    <>
      <Screen onRefresh={() => void Promise.all([board.reload(), storage.reload()])}>
        <Nav title="Workshop" />
        <div className="screen-inner">
          <div className="large-title">Workshop</div>
          <p className="subtitle">Bays, cars and what is stored.</p>

          <div className="tiles">
            <Tile label="Bays in use" value={`${occupied} of ${bays.length || 6}`} note="Current" onClick={() => nav('/workshop/bays')} />
            <Tile label="Storage income" value={money(storageWeekly)} note="Per week" onClick={() => nav('/workshop/storage')} />
          </div>

          {board.loading && !board.data && <Loading />}

          <SectionTitle>Bays</SectionTitle>
          <Group>
            {bays.map((b) => (
              <Row
                key={b.area_id}
                label={b.area_name}
                sub={b.vehicle_id ? [b.vehicle_name, b.rego, b.vehicle_owner].filter(Boolean).join(' · ') : 'Empty'}
                value={b.vehicle_id ? (b.vehicle_status ?? '').replace('_', ' ') : '—'}
                onClick={() => nav('/workshop/bays')}
              />
            ))}
            {!bays.length && !board.loading && <Row label="No bays yet" sub="Six bays are seeded on first load" onClick={() => nav('/workshop/bays')} />}
          </Group>

          <SectionTitle>Cars and storage</SectionTitle>
          <Group>
            <Row label="Vehicles" sub="Every car and its history" onClick={() => nav('/workshop/vehicles')} />
            <Row label="Vehicle storage" sub="Paying storage customers" onClick={() => nav('/workshop/storage')} />
          </Group>

          <SectionTitle>Not built yet</SectionTitle>
          <Group>
            <Row label="Projects and jobs" tag="S5b" onClick={() => setPlan('Projects and jobs land in the second half of stage 5.')} />
            <Row label="Equipment" tag="S5b" onClick={() => setPlan('Equipment and tools land in the second half of stage 5.')} />
            <Row label="Tools" tag="S5b" onClick={() => setPlan('Borrowed tools and who has them land in the second half of stage 5.')} />
            <Row label="Parts inventory" tag="S5b" onClick={() => setPlan('Parts inventory lands in the second half of stage 5.')} />
            <Row label="Bookings" tag="S5b" onClick={() => setPlan('The bookings calendar lands in the second half of stage 5.')} />
            <Row label="Maintenance" tag="S5b" onClick={() => setPlan('Maintenance history lands in the second half of stage 5.')} />
          </Group>
        </div>
      </Screen>

      <Sheet open={!!plan} onClose={() => setPlan(null)} title="Not built yet">
        <div className="hint" style={{ padding: '0 16px 8px' }}>{plan}</div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPlan(null)}>Close</button>
        </div>
      </Sheet>
    </>
  )
}
