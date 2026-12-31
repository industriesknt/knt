import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listArtwork, saveArtwork, useData } from '../lib/orders'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

export function Artwork() {
  const nav = useNavigate()
  const artwork = useData(listArtwork, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [kind, setKind] = useState('original')
  const [version, setVersion] = useState('')
  const [dimensions, setDimensions] = useState('')
  const [location, setLocation] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setErr('Name the file.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveArtwork({
        name: name.trim(),
        kind,
        version: version.trim() || null,
        print_dimensions: dimensions.trim() || null,
        print_location: location.trim() || null,
        approved: false,
      })
      setOpen(false)
      setName(''); setVersion(''); setDimensions(''); setLocation('')
      await artwork.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void artwork.reload()}>
        <Nav title="Artwork" back={() => nav('/merch')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Artwork</div>
          <p className="subtitle">Print files, mockups and branding, with versions.</p>
          {artwork.loading && !artwork.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(artwork.data ?? []).map((a) => (
              <Row
                key={a.id}
                label={a.name}
                sub={[a.kind.replace('_', ' '), a.version, a.print_dimensions].filter(Boolean).join(' · ')}
                value={a.approved ? 'Approved' : 'Draft'}
                onClick={() => void saveArtwork({ id: a.id, approved: !a.approved }).then(() => artwork.reload())}
              />
            ))}
            {!(artwork.data ?? []).length && !artwork.loading && (
              <Row label="No artwork logged" sub="Street Sweeper print file, SiKNT logo" onClick={() => setOpen(true)} />
            )}
          </Group>
          <p className="hint">Tap a file to mark it approved or back to draft. File uploads land with documents in stage 8.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add artwork" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="Street Sweeper front print" />
        <SelectField label="Kind" value={kind} onChange={setKind} options={[
          { value: 'original', label: 'Original' },
          { value: 'print_ready', label: 'Print ready' },
          { value: 'mockup', label: 'Mockup' },
          { value: 'branding', label: 'Branding' },
        ]} />
        <TextField label="Version" value={version} onChange={setVersion} placeholder="v3" />
        <TextField label="Print dimensions" value={dimensions} onChange={setDimensions} placeholder="40 x 10 cm" />
        <TextField label="Print location" value={location} onChange={setLocation} placeholder="Front chest, 7cm below collar" />
      </FormSheet>
    </>
  )
}
