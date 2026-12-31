import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { adjustPartQty, listParts, savePart, useData, type Part } from '../lib/jobs'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, Sheet, TextField } from '../components/ui'

export function Parts() {
  const nav = useNavigate()
  const parts = useData(listParts, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Part | null>(null)
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [minQty, setMinQty] = useState('0')
  const [cost, setCost] = useState('')
  const [location, setLocation] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const low = (parts.data ?? []).filter((p) => p.quantity <= p.min_quantity)

  const save = async () => {
    if (!name.trim()) {
      setErr('Give the part a name.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await savePart({
        name: name.trim(),
        quantity: Number(qty || '0'),
        min_quantity: Number(minQty || '0'),
        cost_cents: Math.round(Number(cost || '0') * 100),
        location: location.trim() || null,
      })
      setOpen(false)
      setName(''); setQty('1'); setMinQty('0'); setCost(''); setLocation('')
      await parts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const change = async (p: Part, delta: number) => {
    const next = Math.max(0, Number(p.quantity) + delta)
    await adjustPartQty(p.id, next)
    await parts.reload()
    setDetail({ ...p, quantity: next })
  }

  return (
    <>
      <Screen onRefresh={() => void parts.reload()}>
        <Nav title="Parts" back={() => nav('/workshop')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Parts inventory</div>
          <p className="subtitle">{low.length ? `${low.length} at or below the minimum` : 'Stock levels and consumables.'}</p>
          {err && <div className="form-error">{err}</div>}
          {parts.loading && !parts.data && <Loading />}
          <Group>
            {(parts.data ?? []).map((p) => (
              <Row
                key={p.id}
                label={p.name}
                sub={[`${p.quantity} in stock`, p.location].filter(Boolean).join(' · ')}
                value={p.quantity <= p.min_quantity ? 'Low' : money(Number(p.cost_cents))}
                onClick={() => setDetail(p)}
              />
            ))}
            {!(parts.data ?? []).length && !parts.loading && <Row label="No parts yet" sub="Add gaskets, bolts, consumables" onClick={() => setOpen(true)} />}
          </Group>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add a part" onSave={save} saving={busy} error={err}>
        <TextField label="Part" value={name} onChange={setName} placeholder="RB25 oil filter" />
        <TextField label="Quantity" value={qty} onChange={setQty} inputMode="numeric" />
        <TextField label="Minimum stock" value={minQty} onChange={setMinQty} inputMode="numeric" />
        <TextField label="Unit cost (AUD)" value={cost} onChange={setCost} inputMode="decimal" />
        <TextField label="Location" value={location} onChange={setLocation} placeholder="Parts storage, shelf 2" />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name} sub={detail ? `${detail.quantity} in stock` : undefined}>
        {detail && (
          <div style={{ padding: '8px 16px 0', display: 'grid', gap: 10 }}>
            <button className="btn primary" onClick={() => void change(detail, 1)}>Add one</button>
            <button className="btn" onClick={() => void change(detail, -1)}>Take one out</button>
          </div>
        )}
      </Sheet>
    </>
  )
}
