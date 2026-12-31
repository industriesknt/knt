import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAreas, listVehicles, saveVehicle, useData } from '../lib/workshop'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

export function Vehicles() {
  const nav = useNavigate()
  const vehicles = useData(listVehicles, [])
  const areas = useData(listAreas, [])
  const [open, setOpen] = useState(false)
  const [nickname, setNickname] = useState('')
  const [make, setMake] = useState('')
  const [model, setModel] = useState('')
  const [year, setYear] = useState('')
  const [rego, setRego] = useState('')
  const [engine, setEngine] = useState('')
  const [ownership, setOwnership] = useState<'personal' | 'knt' | 'customer'>('knt')
  const [areaId, setAreaId] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!nickname.trim() && !make.trim()) {
      setErr('Give the car a name or at least a make.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      const created = await saveVehicle({
        nickname: nickname.trim() || null,
        make: make.trim() || null,
        model: model.trim() || null,
        year: year ? Number(year) : null,
        rego: rego.trim() || null,
        engine: engine.trim() || null,
        ownership_type: ownership,
        area_id: areaId || null,
      })
      setOpen(false)
      setNickname(''); setMake(''); setModel(''); setYear(''); setRego(''); setEngine(''); setAreaId('')
      await vehicles.reload()
      nav(`/workshop/vehicles/${created.id}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const areaName = (id: string | null) => areas.data?.find((a) => a.id === id)?.name ?? 'Not placed'

  return (
    <>
      <Screen onRefresh={() => void vehicles.reload()}>
        <Nav title="Vehicles" back={() => nav('/workshop')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Vehicles</div>
          <p className="subtitle">Every car KNT knows about.</p>
          {vehicles.loading && !vehicles.data && <Loading />}
          <Group>
            {(vehicles.data ?? []).map((v) => (
              <Row
                key={v.id}
                label={v.nickname || [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle'}
                sub={[v.rego, areaName(v.area_id), v.ownership_type === 'customer' ? 'Customer car' : v.ownership_type === 'personal' ? 'Personal' : 'KNT'].filter(Boolean).join(' · ')}
                value={(v.status ?? '').replace('_', ' ')}
                onClick={() => nav(`/workshop/vehicles/${v.id}`)}
              />
            ))}
            {!(vehicles.data ?? []).length && !vehicles.loading && (
              <Row label="No vehicles yet" sub="Add the first car" onClick={() => setOpen(true)} />
            )}
          </Group>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add a vehicle" onSave={save} saving={saving} error={err} saveLabel="Add vehicle">
        <TextField label="Name" value={nickname} onChange={setNickname} placeholder="S14" />
        <TextField label="Make" value={make} onChange={setMake} placeholder="Nissan" />
        <TextField label="Model" value={model} onChange={setModel} placeholder="Silvia" />
        <TextField label="Year" value={year} onChange={setYear} inputMode="numeric" placeholder="1997" />
        <TextField label="Registration" value={rego} onChange={setRego} />
        <TextField label="Engine" value={engine} onChange={setEngine} placeholder="1JZ-GTE" />
        <SelectField
          label="Ownership"
          value={ownership}
          onChange={(v) => setOwnership(v as 'personal' | 'knt' | 'customer')}
          options={[
            { value: 'knt', label: 'KNT owned' },
            { value: 'personal', label: 'Personally owned' },
            { value: 'customer', label: 'Customer car' },
          ]}
        />
        <SelectField
          label="Where it is"
          value={areaId}
          onChange={setAreaId}
          options={[{ value: '', label: 'Not placed' }, ...(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))]}
        />
      </FormSheet>
    </>
  )
}
