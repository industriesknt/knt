import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listPurchases, savePurchase, setPurchaseStatus, useData, votePurchase, type Purchase } from '../lib/api'
import { money } from '../lib/format'
import { useAuth } from '../state/auth'
import { FormSheet, Group, Loading, Nav, Pill, Row, Screen, SelectField, Sheet, TextField } from '../components/ui'

const statusTone: Record<string, 'ok' | 'warn' | 'bad' | 'neutral'> = {
  proposed: 'neutral',
  awaiting_approval: 'warn',
  approved: 'ok',
  ordered: 'warn',
  collected: 'warn',
  completed: 'ok',
  rejected: 'bad',
}

export function Approvals() {
  const nav = useNavigate()
  const { profile, settings } = useAuth()
  const { data, loading, error, reload } = useData(listPurchases, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Purchase | null>(null)
  const [title, setTitle] = useState('')
  const [cost, setCost] = useState('')
  const [supplier, setSupplier] = useState('')
  const [purpose, setPurpose] = useState('')
  const [priority, setPriority] = useState('normal')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!title.trim() || !cost) {
      setErr('Item and cost are required.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await savePurchase({
        title: title.trim(),
        estimated_cents: Math.round(Number(cost) * 100),
        supplier: supplier.trim() || null,
        purpose: purpose.trim() || null,
        priority,
        status: 'awaiting_approval',
        required_approvals: settings?.approval_threshold ?? 3,
      })
      setOpen(false)
      await reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const vote = async (p: Purchase, v: 'approve' | 'reject') => {
    if (!profile) return
    await votePurchase(p.id, profile.id, v)
    await reload()
    setDetail(null)
  }

  const changeStatus = async (p: Purchase, status: string) => {
    await setPurchaseStatus(p.id, status)
    await reload()
    setDetail(null)
  }

  return (
    <>
      <Screen onRefresh={() => void reload()}>
        <Nav title="Purchase approvals" back={() => nav('/finance')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Purchase approvals</div>
          <p className="subtitle">Needs {settings?.approval_threshold ?? 3} approvals to go ahead</p>
          {error && <div className="form-error">{error}</div>}
          {loading && !data && <Loading />}
          {data && data.length === 0 && (
            <Group><Row label="Nothing proposed" sub="Put a purchase up for approval" onClick={() => setOpen(true)} /></Group>
          )}
          {data && data.length > 0 && (
            <Group>
              {data.map((p) => (
                <Row
                  key={p.id}
                  label={p.title}
                  sub={`${money(Number(p.estimated_cents))} · ${p.approvals}/${p.required_approvals} approved${p.rejections ? ` · ${p.rejections} rejected` : ''}`}
                  value={<Pill tone={statusTone[p.status] ?? 'neutral'}>{p.status.replace('_', ' ')}</Pill>}
                  onClick={() => setDetail(p)}
                />
              ))}
            </Group>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Propose a purchase" onSave={save} saving={saving} error={err} saveLabel="Submit">
        <TextField label="Item" value={title} onChange={setTitle} placeholder="Tyre machine" />
        <TextField label="Estimated cost (AUD)" value={cost} onChange={setCost} inputMode="decimal" placeholder="0.00" />
        <TextField label="Supplier" value={supplier} onChange={setSupplier} />
        <TextField label="Why" value={purpose} onChange={setPurpose} placeholder="Needed for the S14 build" />
        <SelectField label="Priority" value={priority} onChange={setPriority} options={[
          { value: 'low', label: 'Low' },
          { value: 'normal', label: 'Normal' },
          { value: 'high', label: 'High' },
          { value: 'urgent', label: 'Urgent' },
        ]} />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.title} sub={detail ? money(Number(detail.estimated_cents)) : undefined}>
        {detail && (
          <>
            <div className="group" style={{ margin: '0 16px' }}>
              <Row label="Status" value={<Pill tone={statusTone[detail.status] ?? 'neutral'}>{detail.status.replace('_', ' ')}</Pill>} />
              <Row label="Approvals" value={`${detail.approvals} of ${detail.required_approvals}`} />
              <Row label="Supplier" value={detail.supplier ?? '—'} />
              <Row label="Why" value={detail.purpose ?? '—'} />
            </div>
            <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
              <button className="btn primary" onClick={() => void vote(detail, 'approve')}>Approve</button>
              <button className="btn" onClick={() => void vote(detail, 'reject')}>Reject</button>
              {detail.status === 'approved' && (
                <button className="btn" onClick={() => void changeStatus(detail, 'ordered')}>Mark ordered</button>
              )}
              {detail.status === 'ordered' && (
                <button className="btn" onClick={() => void changeStatus(detail, 'collected')}>Mark collected</button>
              )}
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
