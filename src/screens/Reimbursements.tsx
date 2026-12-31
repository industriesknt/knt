import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listMembers, listReimbursements, saveReimbursement, todayIso, useData, type Reimbursement } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Pill, Row, Screen, SelectField, Sheet, TextField } from '../components/ui'

export function Reimbursements() {
  const nav = useNavigate()
  const { data, loading, error, reload } = useData(listReimbursements, [])
  const members = useData(listMembers, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Reimbursement | null>(null)
  const [memberId, setMemberId] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [paidOn, setPaidOn] = useState(todayIso())
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const outstanding = (data ?? []).filter((r) => r.status === 'approved' || r.status === 'pending').reduce((s, r) => s + (Number(r.amount_cents) - Number(r.reimbursed_cents)), 0)

  const save = async () => {
    if (!memberId || !description.trim() || !amount) {
      setErr('Member, description and amount are required.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await saveReimbursement({
        member_id: memberId,
        description: description.trim(),
        amount_cents: Math.round(Number(amount) * 100),
        paid_on: paidOn,
      })
      setOpen(false)
      await reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const setStatus = async (r: Reimbursement, status: 'approved' | 'paid' | 'rejected') => {
    const patch: Partial<Reimbursement> & { member_id: string; description: string; amount_cents: number; paid_on: string } = {
      id: r.id,
      member_id: r.member_id,
      description: r.description,
      amount_cents: Number(r.amount_cents),
      paid_on: r.paid_on,
      status,
    }
    if (status === 'paid') {
      patch.reimbursed_cents = Number(r.amount_cents)
      patch.reimbursed_on = todayIso()
    }
    await saveReimbursement(patch)
    setDetail(null)
    await reload()
  }

  const tone = (s: string) => (s === 'paid' ? 'ok' : s === 'rejected' ? 'bad' : s === 'approved' ? 'warn' : 'neutral')

  return (
    <>
      <Screen onRefresh={() => void reload()}>
        <Nav title="Reimbursements" back={() => nav('/finance')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Reimbursements</div>
          <p className="subtitle">{money(outstanding)} still owed to members</p>
          {error && <div className="form-error">{error}</div>}
          {loading && !data && <Loading />}
          {data && data.length === 0 && (
            <Group><Row label="Nobody is owed anything" sub="When someone buys for KNT with their own money, record it here" onClick={() => setOpen(true)} /></Group>
          )}
          {data && data.length > 0 && (
            <Group>
              {data.map((r) => (
                <Row
                  key={r.id}
                  label={r.description}
                  sub={`${members.data?.find((m) => m.id === r.member_id)?.full_name ?? 'Member'} · ${formatDay(r.paid_on)}`}
                  value={money(Number(r.amount_cents) - Number(r.reimbursed_cents))}
                  onClick={() => setDetail(r)}
                  tag={r.status}
                />
              ))}
            </Group>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Money a member spent" onSave={save} saving={saving} error={err} saveLabel="Record">
        <SelectField label="Who paid" value={memberId} onChange={setMemberId} options={[{ value: '', label: 'Choose member' }, ...(members.data ?? []).map((m) => ({ value: m.id, label: m.full_name }))]} />
        <TextField label="What they bought" value={description} onChange={setDescription} />
        <TextField label="Amount (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="0.00" />
        <TextField label="Date paid" value={paidOn} onChange={setPaidOn} type="date" />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.description} sub={detail ? money(Number(detail.amount_cents)) : undefined}>
        {detail && (
          <>
            <div className="group" style={{ margin: '0 16px' }}>
              <Row label="Status" value={<Pill tone={tone(detail.status) as 'ok' | 'warn' | 'bad' | 'neutral'}>{detail.status}</Pill>} />
              <Row label="Member" value={members.data?.find((m) => m.id === detail.member_id)?.full_name ?? 'Member'} />
              <Row label="Reimbursed" value={money(Number(detail.reimbursed_cents))} />
              {detail.reimbursed_on && <Row label="Reimbursed on" value={formatDay(detail.reimbursed_on)} />}
            </div>
            <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
              {detail.status !== 'paid' && (
                <button className="btn primary" onClick={() => void setStatus(detail, 'paid')}>Mark reimbursed in full</button>
              )}
              {detail.status === 'pending' && (
                <button className="btn" onClick={() => void setStatus(detail, 'approved')}>Approve</button>
              )}
              {detail.status !== 'paid' && detail.status !== 'rejected' && (
                <button className="btn danger" onClick={() => void setStatus(detail, 'rejected')}>Reject</button>
              )}
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
