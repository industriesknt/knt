import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createProduct, listProductRows, listSuppliers, useData } from '../lib/merch'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField, Tile } from '../components/ui'

export function Products() {
  const nav = useNavigate()
  const products = useData(listProductRows, [])
  const suppliers = useData(listSuppliers, [])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [cost, setCost] = useState('')
  const [pack, setPack] = useState('')
  const [price, setPrice] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const stockValue = (products.data ?? []).reduce((s, p) => s + Number(p.stock_value_cents), 0)

  const save = async () => {
    if (!name.trim()) {
      setErr('Give the product a name.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const id = await createProduct({
        name: name.trim(),
        brand: 'SiKNT',
        description: null,
        manufacturing_cents: Math.round(Number(cost || '0') * 100),
        packaging_cents: Math.round(Number(pack || '0') * 100),
        price_cents: Math.round(Number(price || '0') * 100),
        supplier_id: supplierId || null,
      })
      setOpen(false)
      setName(''); setCost(''); setPack(''); setPrice('')
      await products.reload()
      nav(`/merch/products/${id}`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void products.reload()}>
        <Nav title="Products" back={() => nav('/merch')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Products</div>
          <p className="subtitle">Everything KNT sells, with real margins.</p>
          <div className="tiles">
            <Tile label="Products" value={String((products.data ?? []).length)} note="Active lines" />
            <Tile label="Stock at cost" value={money(stockValue)} note="What is on the shelf" />
          </div>
          {products.loading && !products.data && <Loading />}
          <Group>
            {(products.data ?? []).map((p) => (
              <Row
                key={p.product_id}
                label={p.name}
                sub={`${money(Number(p.price_cents))} · margin ${money(Number(p.margin_cents))} · ${p.available} available`}
                value={`${p.stock} in stock`}
                onClick={() => nav(`/merch/products/${p.product_id}`)}
              />
            ))}
            {!(products.data ?? []).length && !products.loading && (
              <Row label="No products yet" sub="Street Sweeper tee, SiKNT stickers, banners" onClick={() => setOpen(true)} />
            )}
          </Group>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New product" onSave={save} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="Street Sweeper Tee" />
        <TextField label="Manufacturing cost (AUD)" value={cost} onChange={setCost} inputMode="decimal" />
        <TextField label="Packaging cost (AUD)" value={pack} onChange={setPack} inputMode="decimal" />
        <TextField label="Selling price (AUD)" value={price} onChange={setPrice} inputMode="decimal" placeholder="45.00" />
        <SelectField label="Supplier" value={supplierId} onChange={setSupplierId} options={[{ value: '', label: 'No supplier' }, ...(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))]} />
      </FormSheet>
    </>
  )
}
