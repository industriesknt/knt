import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listProjects, saveProject, useData } from '../lib/jobs'
import { listVehicles } from '../lib/workshop'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

const statuses = [
  { value: 'planning', label: 'Planning' },
  { value: 'waiting_parts', label: 'Waiting for parts' },
  { value: 'ready', label: 'Ready to start' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'complete', label: 'Complete' },
]

export function Projects() {
  const nav = useNavigate()
  const projects = useData(listProjects, [])
  const vehicles = useData(listVehicles, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [status, setStatus] = useState('planning')
  const [budget, setBudget] = useState('')
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setErr('Give the project a name.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const created = await saveProject({
        name: name.trim(),
        vehicle_id: vehicleId || null,
        status,
        budget_cents: Math.round(Number(budget || '0') * 100),
        target_date: target || null,
      })
      setOpen(false)
      setName(''); setBudget(''); setTarget('')
      await projects.reload()
      nav(`/workshop/projects/${created.id}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const vehicleName = (id: string | null) => {
    const v = vehicles.data?.find((x) => x.id === id)
    return v ? v.nickname || [v.make, v.model].filter(Boolean).join(' ') : null
  }

  return (
    <>
      <Screen onRefresh={() => void projects.reload()}>
        <Nav title="Projects" back={() => nav('/workshop')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Projects</div>
          <p className="subtitle">Builds, jobs and what they are meant to cost.</p>
          {projects.loading && !projects.data && <Loading />}
          {statuses.map((s) => {
            const group = (projects.data ?? []).filter((p) => p.status === s.value)
            if (!group.length) return null
            return (
              <div key={s.value}>
                <div className="section-title">{s.label}</div>
                <Group>
                  {group.map((p) => (
                    <Row
                      key={p.id}
                      label={p.name}
                      sub={[vehicleName(p.vehicle_id), p.target_date ? `target ${p.target_date}` : null].filter(Boolean).join(' · ') || 'No vehicle'}
                      value={money(Number(p.budget_cents))}
                      onClick={() => nav(`/workshop/projects/${p.id}`)}
                    />
                  ))}
                </Group>
              </div>
            )
          })}
          {!(projects.data ?? []).length && !projects.loading && (
            <Group><Row label="No projects yet" sub="Barra swap, 1JZ conversion, wiring, suspension" onClick={() => setOpen(true)} /></Group>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New project" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="1JZ conversion" />
        <SelectField label="Vehicle" value={vehicleId} onChange={setVehicleId} options={[{ value: '', label: 'No vehicle' }, ...(vehicles.data ?? []).map((v) => ({ value: v.id, label: v.nickname || [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle' }))]} />
        <SelectField label="Status" value={status} onChange={setStatus} options={statuses} />
        <TextField label="Budget (AUD)" value={budget} onChange={setBudget} inputMode="decimal" placeholder="0.00" />
        <TextField label="Target date" value={target} onChange={setTarget} type="date" />
      </FormSheet>
    </>
  )
}
