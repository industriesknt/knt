import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listCollections, saveCollection, useData, type Collection } from '../lib/orders'
import { listProductRows } from '../lib/merch'
import { supabase } from '../lib/supabase'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, Sheet, TextField } from '../components/ui'

export function Collections() {
  const nav = useNavigate()
  const collections = useData(listCollections, [])
  const products = useData(listProductRows, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Collection | null>(null)
  const [attached, setAttached] = useState<string[]>([])
  const [name, setName] = useState('')
  const [release, setRelease] = useState('')
  const [budget, setBudget] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setErr('Name the drop.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveCollection({ name: name.trim(), release_date: release || null, production_budget_cents: Math.round(Number(budget || '0') * 100) })
      setOpen(false)
      setName(''); setRelease(''); setBudget('')
      await collections.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const openDetail = async (c: Collection) => {
    setDetail(c)
    const { data } = await supabase.from('collection_products').select('product_id').eq('collection_id', c.id)
    setAttached(((data ?? []) as { product_id: string }[]).map((r) => r.product_id))
  }

  const toggleProduct = async (productId: string) => {
    if (!detail) return
    if (attached.includes(productId)) {
      await supabase.from('collection_products').delete().eq('collection_id', detail.id).eq('product_id', productId)
      setAttached(attached.filter((x) => x !== productId))
    } else {
      await supabase.from('collection_products').insert({ collection_id: detail.id, product_id: productId })
      setAttached([...attached, productId])
    }
  }

  return (
    <>
      <Screen onRefresh={() => void collections.reload()}>
        <Nav title="Collections" back={() => nav('/merch')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Collections</div>
          <p className="subtitle">Drops like Street Sweeper, with their products.</p>
          {collections.loading && !collections.data && <Loading />}
          <Group>
            {(collections.data ?? []).map((c) => (
              <Row key={c.id} label={c.name} sub={c.release_date ? `Releases ${formatDay(c.release_date)}` : 'No release date'} value={money(Number(c.production_budget_cents))} onClick={() => void openDetail(c)} />
            ))}
            {!(collections.data ?? []).length && !collections.loading && (
              <Row label="No collections yet" sub="Street Sweeper Collection" onClick={() => setOpen(true)} />
            )}
          </Group>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New collection" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="Street Sweeper Collection" />
        <TextField label="Release date" value={release} onChange={setRelease} type="date" />
        <TextField label="Production budget (AUD)" value={budget} onChange={setBudget} inputMode="decimal" />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name} sub="Tap a product to add or remove it">
        <div className="group" style={{ margin: '0 16px' }}>
          {(products.data ?? []).map((p) => (
            <Row key={p.product_id} label={p.name} value={attached.includes(p.product_id) ? '✓' : '—'} onClick={() => void toggleProduct(p.product_id)} />
          ))}
          {!(products.data ?? []).length && <Row label="No products to attach yet" />}
        </div>
      </Sheet>
    </>
  )
}
