import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listDocs, saveDoc, uploadDoc, useData } from '../lib/extras'
import { formatDay } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, TextField } from '../components/ui'

export function Documents() {
  const nav = useNavigate()
  const docs = useData(listDocs, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [folder, setFolder] = useState('')
  const [expires, setExpires] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setErr('Name the document.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const path = file ? await uploadDoc(file) : null
      await saveDoc({ name: name.trim(), folder: folder.trim() || null, expires_on: expires || null, file_path: path })
      setOpen(false)
      setName(''); setFolder(''); setExpires(''); setFile(null)
      await docs.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void docs.reload()}>
        <Nav title="Documents" back={() => nav('/more')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Documents</div>
          <p className="subtitle">Agreements, receipts, manuals and warranties.</p>
          {docs.loading && !docs.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(docs.data ?? []).map((d) => (
              <Row
                key={d.id}
                label={d.name}
                sub={[d.folder, d.expires_on ? `expires ${formatDay(d.expires_on)}` : null, d.file_path ? 'file attached' : 'no file'].filter(Boolean).join(' · ')}
              />
            ))}
            {!(docs.data ?? []).length && !docs.loading && (
              <Row label="No documents yet" sub="Storage agreement, hoist manual, insurance" onClick={() => setOpen(true)} />
            )}
          </Group>
          <p className="hint">Files are stored in the private bucket, readable only by signed-in members.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add a document" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} />
        <TextField label="Folder" value={folder} onChange={setFolder} placeholder="Agreements" />
        <TextField label="Expires" value={expires} onChange={setExpires} type="date" />
        <label className="field" style={{ display: 'block' }}>
          <div className="field-label">File</div>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      </FormSheet>
    </>
  )
}
