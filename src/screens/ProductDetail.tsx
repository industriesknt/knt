import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { addVariant, getProduct, listVariants, setVariantStock, useData } from '../lib/merch'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, TextField } from '../components/ui'

export function ProductDetail() {
  const nav = useNavigate()
  const { id = '' } = useParams()
  const product = useData(() => getProduct(id), [id])
  const variants = useData(() => listVariants(id), [id])
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState('')
  const [colour, setColour] = useState('')
  const [stock, setStock] = useState('0')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    setBusy(true)
    setErr(null)
    try {
      await addVariant(id, size.trim(), colour.trim(), Number(stock || '0'))
      setOpen(false)
      setSize(''); setColour(''); setStock('0')
      await Promise.all([variants.reload(), product.reload()])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const adjust = async (variantId: string, next: number) => {
    await setVariantStock(variantId, Math.max(0, next))
    await Promise.all([variants.reload(), product.reload()])
  }

  const p = product.data

  return (
    <>
      <Screen onRefresh={() => void Promise.all([product.reload(), variants.reload()])}>
        <Nav title={p?.name ?? 'Product'} back={() => nav('/merch/products')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Variant</button>} />
        <div className="screen-inner">
          <div className="large-title">{p?.name ?? 'Product'}</div>
          <p className="subtitle">{p ? `${money(Number(p.price_cents))} · margin ${money(Number(p.price_cents) - Number(p.manufacturing_cents) - Number(p.packaging_cents))}` : ''}</p>
          {product.loading && !p && <Loading />}
          {err && <div className="form-error">{err}</div>}
          {p && (
            <Group>
              <Row label="Price" value={money(Number(p.price_cents))} />
              <Row label="Manufacturing" value={money(Number(p.manufacturing_cents))} />
              <Row label="Packaging" value={money(Number(p.packaging_cents))} />
              <Row label="Margin per unit" value={money(Number(p.price_cents) - Number(p.manufacturing_cents) - Number(p.packaging_cents))} strong />
            </Group>
          )}

          <SectionTitle>Stock by size and colour</SectionTitle>
          <Group>
            {(variants.data ?? []).map((v) => (
              <Row
                key={v.id}
                label={[v.size, v.colour].filter(Boolean).join(' / ') || 'Default'}
                sub={`${v.stock} in stock${v.min_stock ? ` · min ${v.min_stock}` : ''}`}
                value="+1"
                onClick={() => void adjust(v.id, Number(v.stock) + 1)}
              />
            ))}
            {!(variants.data ?? []).length && <Row label="No variants yet" sub="Add sizes and colours" onClick={() => setOpen(true)} />}
          </Group>
          <p className="hint">Tap a variant to add one to stock. Order handling and reserved stock arrive in the second half of stage 6.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add a variant" onSave={save} saving={busy} error={err}>
        <TextField label="Size" value={size} onChange={setSize} placeholder="M" />
        <TextField label="Colour" value={colour} onChange={setColour} placeholder="Black" />
        <TextField label="Stock" value={stock} onChange={setStock} inputMode="numeric" />
      </FormSheet>
    </>
  )
}
