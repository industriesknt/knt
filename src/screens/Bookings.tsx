import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cancelBooking, createBooking, listBookings, listEquipment, useData } from '../lib/jobs'
import { listAreas } from '../lib/workshop'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

function toIso(local: string): string {
  return new Date(local).toISOString()
}

export function Bookings() {
  const nav = useNavigate()
  const bookings = useData(listBookings, [])
  const areas = useData(listAreas, [])
  const equipment = useData(listEquipment, [])
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [areaId, setAreaId] = useState('')
  const [equipmentId, setEquipmentId] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!title.trim() || !start || !end || (!areaId && !equipmentId)) {
      setErr('Title, start, end and a bay or piece of equipment are required.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await createBooking({
        title: title.trim(),
        area_id: areaId || null,
        equipment_id: equipmentId || null,
        starts_at: toIso(start),
        ends_at: toIso(end),
        notes: null,
      })
      setOpen(false)
      setTitle(''); setStart(''); setEnd('')
      await bookings.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const resource = (area: string | null, eq: string | null) =>
    area ? areas.data?.find((a) => a.id === area)?.name ?? 'Bay' : equipment.data?.find((e) => e.id === eq)?.name ?? 'Equipment'

  return (
    <>
      <Screen onRefresh={() => void bookings.reload()}>
        <Nav title="Bookings" back={() => nav('/workshop')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Book</button>} />
        <div className="screen-inner">
          <div className="large-title">Bookings</div>
          <p className="subtitle">Bays, the hoist, the tyre machine. Two confirmed bookings cannot overlap.</p>
          {bookings.loading && !bookings.data && <Loading />}
          <Group>
            {(bookings.data ?? []).map((b) => (
              <Row
                key={b.id}
                label={b.title}
                sub={`${resource(b.area_id, b.equipment_id)} · ${new Date(b.starts_at).toLocaleString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Brisbane' })}`}
                value={b.status === 'cancelled' ? 'Cancelled' : 'Confirmed'}
                onClick={() => b.status === 'confirmed' ? void cancelBooking(b.id).then(() => bookings.reload()) : undefined}
                tag={b.status === 'cancelled' ? 'off' : undefined}
              />
            ))}
            {!(bookings.data ?? []).length && !bookings.loading && <Row label="No bookings yet" sub="Book a bay or the hoist" onClick={() => setOpen(true)} />}
          </Group>
          <p className="hint">Tap a confirmed booking to cancel it. Cancellations are kept in the history.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New booking" onSave={save} saving={busy} error={err} saveLabel="Book it">
        <TextField label="What for" value={title} onChange={setTitle} placeholder="Hoist for the S14" />
        <SelectField label="Bay or area" value={areaId} onChange={setAreaId} options={[{ value: '', label: 'None' }, ...(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))]} />
        <SelectField label="Equipment" value={equipmentId} onChange={setEquipmentId} options={[{ value: '', label: 'None' }, ...(equipment.data ?? []).map((e) => ({ value: e.id, label: e.name }))]} />
        <TextField label="Starts" value={start} onChange={setStart} type="datetime-local" />
        <TextField label="Ends" value={end} onChange={setEnd} type="datetime-local" />
      </FormSheet>
    </>
  )
}
