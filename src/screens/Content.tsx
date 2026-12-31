import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listContent, saveContent, useData, type ContentItem } from '../lib/extras'
import { formatDay } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, Sheet, TextField } from '../components/ui'

export function Content() {
  const nav = useNavigate()
  const items = useData(listContent, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<ContentItem | null>(null)
  const [title, setTitle] = useState('')
  const [hook, setHook] = useState('')
  const [caption, setCaption] = useState('')
  const [postOn, setPostOn] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [metrics, setMetrics] = useState({ views: '', likes: '', comments: '', shares: '', saves: '', reach: '', watch: '' })

  const save = async () => {
    if (!title.trim()) {
      setErr('Name the idea.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveContent({ title: title.trim(), hook: hook.trim() || null, caption: caption.trim() || null, post_on: postOn || null })
      setOpen(false)
      setTitle(''); setHook(''); setCaption(''); setPostOn('')
      await items.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const saveMetrics = async () => {
    if (!detail) return
    setBusy(true)
    try {
      await saveContent({
        id: detail.id,
        views: Number(metrics.views || detail.views),
        likes: Number(metrics.likes || detail.likes),
        comments: Number(metrics.comments || detail.comments),
        shares: Number(metrics.shares || detail.shares),
        saves: Number(metrics.saves || detail.saves),
        reach: Number(metrics.reach || detail.reach),
        watch_seconds: Number(metrics.watch || detail.watch_seconds),
      })
      setDetail(null)
      await items.reload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void items.reload()}>
        <Nav title="Content" back={() => nav('/more')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Content</div>
          <p className="subtitle">Reels, hooks and how they went.</p>
          {items.loading && !items.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(items.data ?? []).map((c) => (
              <Row
                key={c.id}
                label={c.title}
                sub={[c.post_on ? formatDay(c.post_on) : 'Not scheduled', c.published ? 'Published' : 'Idea', `${c.views} views`].join(' · ')}
                value={c.likes ? `${c.likes} likes` : '—'}
                onClick={() => { setDetail(c); setMetrics({ views: '', likes: '', comments: '', shares: '', saves: '', reach: '', watch: '' }) }}
              />
            ))}
            {!(items.data ?? []).length && !items.loading && (
              <Row label="No content planned" sub="Reel idea, hook, caption" onClick={() => setOpen(true)} />
            )}
          </Group>
          <p className="hint">Metrics are entered by hand for now; authorised social integrations come later.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Content idea" onSave={save} saving={busy} error={err}>
        <TextField label="Title" value={title} onChange={setTitle} placeholder="S14 first start" />
        <TextField label="Hook" value={hook} onChange={setHook} placeholder="First 2 seconds" />
        <TextField label="Caption" value={caption} onChange={setCaption} />
        <TextField label="Post on" value={postOn} onChange={setPostOn} type="date" />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.title} sub="Enter the numbers after it goes up">
        {detail && (
          <>
            <div className="group" style={{ margin: '0 16px' }}>
              <TextField label="Views" value={metrics.views} onChange={(v) => setMetrics({ ...metrics, views: v })} inputMode="numeric" placeholder={String(detail.views)} />
              <TextField label="Likes" value={metrics.likes} onChange={(v) => setMetrics({ ...metrics, likes: v })} inputMode="numeric" placeholder={String(detail.likes)} />
              <TextField label="Comments" value={metrics.comments} onChange={(v) => setMetrics({ ...metrics, comments: v })} inputMode="numeric" placeholder={String(detail.comments)} />
              <TextField label="Shares" value={metrics.shares} onChange={(v) => setMetrics({ ...metrics, shares: v })} inputMode="numeric" placeholder={String(detail.shares)} />
              <TextField label="Saves" value={metrics.saves} onChange={(v) => setMetrics({ ...metrics, saves: v })} inputMode="numeric" placeholder={String(detail.saves)} />
            </div>
            <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
              <button className="btn primary" onClick={() => void saveMetrics()} disabled={busy}>{busy ? 'Saving…' : 'Save numbers'}</button>
              <button className="btn" onClick={() => void saveContent({ id: detail.id, published: !detail.published }).then(() => { setDetail(null); return items.reload() })}>
                {detail.published ? 'Mark as idea' : 'Mark as published'}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
