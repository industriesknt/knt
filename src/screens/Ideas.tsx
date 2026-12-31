import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addIdea, listIdeas, setIdeaStatus, voteIdea, useData } from '../lib/merch'
import { useAuth } from '../state/auth'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, TextField } from '../components/ui'

export function Ideas() {
  const nav = useNavigate()
  const { profile } = useAuth()
  const ideas = useData(listIdeas, [])
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [cost, setCost] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!title.trim()) {
      setErr('Give the idea a name.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await addIdea({
        title: title.trim(),
        description: description.trim() || null,
        suggested_price_cents: price ? Math.round(Number(price) * 100) : null,
        est_cost_cents: cost ? Math.round(Number(cost) * 100) : null,
      })
      setOpen(false)
      setTitle(''); setDescription(''); setPrice(''); setCost('')
      await ideas.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const nextStatus: Record<string, string> = {
    idea: 'research',
    research: 'design',
    design: 'sampling',
    sampling: 'approved',
    approved: 'production',
    production: 'released',
  }

  return (
    <>
      <Screen onRefresh={() => void ideas.reload()}>
        <Nav title="Ideas" back={() => nav('/merch')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Product ideas</div>
          <p className="subtitle">Anything worth making, with votes.</p>
          {ideas.loading && !ideas.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(ideas.data ?? []).map((i) => (
              <Row
                key={i.id}
                label={i.title}
                sub={[i.status, i.suggested_price_cents ? money(Number(i.suggested_price_cents)) : null, `${i.votes} votes`].filter(Boolean).join(' · ')}
                value={nextStatus[i.status] ?? '—'}
                onClick={() => {
                  if (profile) void voteIdea(i.id, profile.id).then(() => ideas.reload())
                }}
                tag={i.status}
              />
            ))}
            {!(ideas.data ?? []).length && !ideas.loading && (
              <Row label="No ideas yet" sub="Jet tag, windscreen banner, hoodie" onClick={() => setOpen(true)} />
            )}
          </Group>
          <p className="hint">Tap an idea to vote for it. Moving an idea through research, design, sampling and production happens in the second half of stage 6.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New idea" onSave={save} saving={busy} error={err}>
        <TextField label="Idea" value={title} onChange={setTitle} placeholder="Windscreen banner" />
        <TextField label="Description" value={description} onChange={setDescription} />
        <TextField label="Suggested price (AUD)" value={price} onChange={setPrice} inputMode="decimal" />
        <TextField label="Estimated cost (AUD)" value={cost} onChange={setCost} inputMode="decimal" />
      </FormSheet>
    </>
  )
}
