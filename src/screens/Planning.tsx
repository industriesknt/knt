import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { convertIdea, listBizIdeas, saveBizIdea, useData, type BizIdea } from '../lib/extras'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, Sheet, TextField } from '../components/ui'

export function Planning() {
  const nav = useNavigate()
  const ideas = useData(listBizIdeas, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<BizIdea | null>(null)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('service')
  const [cost, setCost] = useState('')
  const [income, setIncome] = useState('')
  const [research, setResearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!title.trim()) {
      setErr('Name the opportunity.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveBizIdea({
        title: title.trim(),
        kind,
        est_cost_cents: Math.round(Number(cost || '0') * 100),
        expected_income_cents: Math.round(Number(income || '0') * 100),
        research: research.trim() || null,
      })
      setOpen(false)
      setTitle(''); setCost(''); setIncome(''); setResearch('')
      await ideas.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const convert = async (idea: BizIdea, target: 'project' | 'goal') => {
    setBusy(true)
    try {
      await convertIdea(idea.id, target)
      setDetail(null)
      await ideas.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void ideas.reload()}>
        <Nav title="Planning" back={() => nav('/more')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Business planning</div>
          <p className="subtitle">Where KNT could go next, with the numbers.</p>
          {ideas.loading && !ideas.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(ideas.data ?? []).map((i) => (
              <Row
                key={i.id}
                label={i.title}
                sub={[i.kind, `${i.votes} votes`, i.expected_income_cents ? `expects ${money(Number(i.expected_income_cents))}` : null].filter(Boolean).join(' · ')}
                value={money(Number(i.est_cost_cents))}
                tag={i.status}
                onClick={() => setDetail(i)}
              />
            ))}
            {!(ideas.data ?? []).length && !ideas.loading && (
              <Row label="No opportunities recorded" sub="New workshop, detailing service, equipment" onClick={() => setOpen(true)} />
            )}
          </Group>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New opportunity" onSave={save} saving={busy} error={err}>
        <TextField label="Idea" value={title} onChange={setTitle} placeholder="Mobile detailing service" />
        <SelectField label="Type" value={kind} onChange={setKind} options={[
          { value: 'service', label: 'Service' },
          { value: 'investment', label: 'Investment' },
          { value: 'equipment', label: 'Equipment' },
          { value: 'premises', label: 'Workshop premises' },
          { value: 'property', label: 'Property' },
          { value: 'other', label: 'Other' },
        ]} />
        <TextField label="Estimated cost (AUD)" value={cost} onChange={setCost} inputMode="decimal" />
        <TextField label="Expected income (AUD)" value={income} onChange={setIncome} inputMode="decimal" />
        <TextField label="Research" value={research} onChange={setResearch} />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.title} sub={detail ? money(Number(detail.est_cost_cents)) + ' estimated cost' : undefined}>
        {detail && (
          <div style={{ padding: '8px 16px 0', display: 'grid', gap: 10 }}>
            <button className="btn primary" onClick={() => void convert(detail, 'project')} disabled={busy}>Turn into a project</button>
            <button className="btn" onClick={() => void convert(detail, 'goal')} disabled={busy}>Turn into a savings goal</button>
          </div>
        )}
      </Sheet>
    </>
  )
}
