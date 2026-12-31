import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listEvents, saveEvent, useData } from '../lib/extras'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

export function Events() {
  const nav = useNavigate()
  const events = useData(listEvents, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState('car_meet')
  const [starts, setStarts] = useState('')
  const [location, setLocation] = useState('')
  const [entry, setEntry] = useState('')
  const [budget, setBudget] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setErr('Name the event.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveEvent({
        name: name.trim(),
        kind,
        starts_at: starts ? new Date(starts).toISOString() : null,
        location: location.trim() || null,
        entry_cents: Math.round(Number(entry || '0') * 100),
        budget_cents: Math.round(Number(budget || '0') * 100),
      })
      setOpen(false)
      setName(''); setStarts(''); setLocation(''); setEntry(''); setBudget('')
      await events.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void events.reload()}>
        <Nav title="Events" back={() => nav('/more')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Events</div>
          <p className="subtitle">Track days, meets, filming days and their costs.</p>
          {events.loading && !events.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(events.data ?? []).map((e) => (
              <Row
                key={e.id}
                label={e.name}
                sub={[e.kind.replace('_', ' '), e.starts_at ? new Date(e.starts_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Brisbane' }) : null, e.location].filter(Boolean).join(' · ')}
                value={money(Number(e.budget_cents))}
              />
            ))}
            {!(events.data ?? []).length && !events.loading && (
              <Row label="No events yet" sub="Track day, car meet, filming day" onClick={() => setOpen(true)} />
            )}
          </Group>
          <p className="hint">Attendees, vehicles and checklists attach to events in the next build.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New event" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="Queensland Raceway track day" />
        <SelectField label="Type" value={kind} onChange={setKind} options={[
          { value: 'track_day', label: 'Track day' },
          { value: 'car_meet', label: 'Car meet' },
          { value: 'filming', label: 'Filming day' },
          { value: 'business', label: 'Business' },
          { value: 'other', label: 'Other' },
        ]} />
        <TextField label="Starts" value={starts} onChange={setStarts} type="datetime-local" />
        <TextField label="Location" value={location} onChange={setLocation} />
        <TextField label="Entry fee (AUD)" value={entry} onChange={setEntry} inputMode="decimal" />
        <TextField label="Budget (AUD)" value={budget} onChange={setBudget} inputMode="decimal" />
      </FormSheet>
    </>
  )
}
