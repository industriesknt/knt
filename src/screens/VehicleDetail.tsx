import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { listAreas, listVehicles, saveVehicle, signedUrl, uploadVehiclePhoto, useData } from '../lib/workshop'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, TextField } from '../components/ui'

export function VehicleDetail() {
  const nav = useNavigate()
  const { id = '' } = useParams()
  const vehicles = useData(listVehicles, [])
  const areas = useData(listAreas, [])
  const vehicle = vehicles.data?.find((v) => v.id === id)
  const [open, setOpen] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [f, setF] = useState({
    nickname: '', make: '', model: '', year: '', rego: '', vin: '', engine: '', transmission: '',
    modifications: '', notes: '', ownership_type: 'knt', status: 'in_workshop', area_id: '',
  })

  useEffect(() => {
    if (!vehicle) return
    setF({
      nickname: vehicle.nickname ?? '',
      make: vehicle.make ?? '',
      model: vehicle.model ?? '',
      year: vehicle.year ? String(vehicle.year) : '',
      rego: vehicle.rego ?? '',
      vin: vehicle.vin ?? '',
      engine: vehicle.engine ?? '',
      transmission: vehicle.transmission ?? '',
      modifications: vehicle.modifications ?? '',
      notes: vehicle.notes ?? '',
      ownership_type: vehicle.ownership_type,
      status: vehicle.status,
      area_id: vehicle.area_id ?? '',
    })
    if (vehicle.photo_path) {
      void signedUrl(vehicle.photo_path).then(setPhoto)
    }
  }, [vehicle])

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await saveVehicle({
        id,
        nickname: f.nickname.trim() || null,
        make: f.make.trim() || null,
        model: f.model.trim() || null,
        year: f.year ? Number(f.year) : null,
        rego: f.rego.trim() || null,
        vin: f.vin.trim() || null,
        engine: f.engine.trim() || null,
        transmission: f.transmission.trim() || null,
        modifications: f.modifications.trim() || null,
        notes: f.notes.trim() || null,
        ownership_type: f.ownership_type as 'personal' | 'knt' | 'customer',
        status: f.status,
        area_id: f.area_id || null,
      })
      setOpen(false)
      await vehicles.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const addPhoto = async (file: File) => {
    setBusy(true)
    setErr(null)
    try {
      const path = await uploadVehiclePhoto(id, file)
      await saveVehicle({ id, photo_path: path })
      await vehicles.reload()
      setPhoto(await signedUrl(path))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const areaName = (aid: string | null) => areas.data?.find((a) => a.id === aid)?.name ?? 'Not placed'

  return (
    <>
      <Screen onRefresh={() => void vehicles.reload()}>
        <Nav title={vehicle?.nickname ?? 'Vehicle'} back={() => nav('/workshop/vehicles')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Edit</button>} />
        <div className="screen-inner">
          <div className="large-title">{vehicle?.nickname || [vehicle?.make, vehicle?.model].filter(Boolean).join(' ') || 'Vehicle'}</div>
          <p className="subtitle">{[vehicle?.make, vehicle?.model, vehicle?.year].filter(Boolean).join(' ')}</p>
          {vehicles.loading && !vehicle && <Loading />}
          {err && <div className="form-error">{err}</div>}

          {photo && <img src={photo} alt="Vehicle" style={{ width: '100%', borderRadius: 14, marginBottom: 12 }} />}

          {vehicle && (
            <>
              <SectionTitle>Details</SectionTitle>
              <Group>
                <Row label="Registration" value={vehicle.rego ?? '—'} />
                <Row label="VIN" value={vehicle.vin ?? '—'} />
                <Row label="Engine" value={vehicle.engine ?? '—'} />
                <Row label="Transmission" value={vehicle.transmission ?? '—'} />
                <Row label="Location" value={areaName(vehicle.area_id)} />
                <Row label="Status" value={vehicle.status.replace('_', ' ')} />
                <Row label="Ownership" value={vehicle.ownership_type === 'customer' ? 'Customer car' : vehicle.ownership_type === 'personal' ? 'Personal' : 'KNT owned'} />
              </Group>
              <SectionTitle>Work and notes</SectionTitle>
              <Group>
                <Row label="Modifications" sub={vehicle.modifications ?? 'None recorded'} />
                <Row label="Notes" sub={vehicle.notes ?? 'None'} />
              </Group>
              <SectionTitle>Photo</SectionTitle>
              <Group>
                <label className="row" style={{ cursor: 'pointer' }}>
                  <div className="row-main">
                    <div className="row-label">{busy ? 'Uploading…' : vehicle.photo_path ? 'Replace photo' : 'Add a photo'}</div>
                    <div className="row-sub">Stored privately, only members with access can see it</div>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void addPhoto(file)
                    }}
                  />
                </label>
              </Group>
              <p className="hint">Projects, parts and maintenance for this car arrive in the second half of stage 5.</p>
            </>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Edit vehicle" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={f.nickname} onChange={(v) => setF({ ...f, nickname: v })} />
        <TextField label="Make" value={f.make} onChange={(v) => setF({ ...f, make: v })} />
        <TextField label="Model" value={f.model} onChange={(v) => setF({ ...f, model: v })} />
        <TextField label="Year" value={f.year} onChange={(v) => setF({ ...f, year: v })} inputMode="numeric" />
        <TextField label="Registration" value={f.rego} onChange={(v) => setF({ ...f, rego: v })} />
        <TextField label="VIN" value={f.vin} onChange={(v) => setF({ ...f, vin: v })} />
        <TextField label="Engine" value={f.engine} onChange={(v) => setF({ ...f, engine: v })} />
        <TextField label="Transmission" value={f.transmission} onChange={(v) => setF({ ...f, transmission: v })} />
        <TextField label="Modifications" value={f.modifications} onChange={(v) => setF({ ...f, modifications: v })} />
        <TextField label="Notes" value={f.notes} onChange={(v) => setF({ ...f, notes: v })} />
        <SelectField
          label="Ownership"
          value={f.ownership_type}
          onChange={(v) => setF({ ...f, ownership_type: v })}
          options={[
            { value: 'knt', label: 'KNT owned' },
            { value: 'personal', label: 'Personally owned' },
            { value: 'customer', label: 'Customer car' },
          ]}
        />
        <SelectField
          label="Status"
          value={f.status}
          onChange={(v) => setF({ ...f, status: v })}
          options={[
            { value: 'in_workshop', label: 'In workshop' },
            { value: 'stored', label: 'In storage' },
            { value: 'waiting_parts', label: 'Waiting for parts' },
            { value: 'in_progress', label: 'In progress' },
            { value: 'complete', label: 'Complete' },
            { value: 'sold', label: 'Sold' },
            { value: 'gone', label: 'Gone' },
          ]}
        />
        <SelectField
          label="Location"
          value={f.area_id}
          onChange={(v) => setF({ ...f, area_id: v })}
          options={[{ value: '', label: 'Not placed' }, ...(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))]}
        />
      </FormSheet>
    </>
  )
}
