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
  // A bay is in use when a customer or a vehicle holds it. Reading only the
  // vehicle would count a paying customer's bay as free.
  const occupied = bays.filter((b) => b.occupant_kind).length
  const storageWeekly = (storage.data ?? []).filter((s) => s.active).reduce((sum, s) => sum + Number(s.rate_cents), 0)

  return (
    <>
      <Screen onRefresh={() => void Promise.all([board.reload(), storage.reload()])}>
        <Nav />
        <div className="screen-inner">
          <div className="large-title">Workshop</div>

          <div className="tiles">
            <Tile
            label="Bays in use"
            value={`${occupied} of ${bays.length || 6}`}
            note="Current"
            tag={occupied >= (bays.length || 6) ? 'Full' : `${(bays.length || 6) - occupied} free`}
            tone={occupied >= (bays.length || 6) ? 'bad' : 'ok'}
            onClick={() => nav('/workshop/bays')}
          />
            <Tile label="Storage income" value={money(storageWeekly)} note="Per week" onClick={() => nav('/workshop/storage')} />
          </div>

          {board.loading && !board.data && <Loading />}

          <SectionTitle>Bays</SectionTitle>
          <Group>
            <Row
              label="Bay Management"
              tag={occupied >= (bays.length || 6) ? 'Full' : `${(bays.length || 6) - occupied} free`}
              tone={occupied >= (bays.length || 6) ? 'bad' : 'ok'}
              onClick={() => nav('/workshop/bays')}
            />
          </Group>

          <SectionTitle>Vehicles and storage</SectionTitle>
          <Group>
            <Row label="Vehicles" onClick={() => nav('/workshop/vehicles')} />
            <Row label="Storage" value={money(storageWeekly)} onClick={() => nav('/workshop/storage')} />
          </Group>

          <SectionTitle>Work</SectionTitle>
          <Group>
            <Row label="Jobs" onClick={() => nav('/workshop/projects')} />
            <Row label="Bookings" onClick={() => nav('/workshop/bookings')} />
          </Group>

          <SectionTitle>Equipment</SectionTitle>
          <Group>
            <Row label="Equipment and maintenance" onClick={() => nav('/workshop/equipment')} />
            <Row label="Parts" onClick={() => nav('/workshop/parts')} />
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
