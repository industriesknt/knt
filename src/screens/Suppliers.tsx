import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listQuotes, saveQuote, useData } from '../lib/orders'
import { listProductRows, listSuppliers, useData as useMerchData } from '../lib/merch'
import { supabase } from '../lib/supabase'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, TextField } from '../components/ui'

export function Suppliers() {
  const nav = useNavigate()
  const suppliers = useMerchData(listSuppliers, [])
  const quotes = useData(listQuotes, [])
  const products = useMerchData(listProductRows, [])
  const [open, setOpen] = useState(false)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [lead, setLead] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [supplierId, setSupplierId] = useState('')
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState('')
  const [unit, setUnit] = useState('')
  const [shipping, setShipping] = useState('')

  const saveSupplier = async () => {
    if (!name.trim()) {
      setErr('Name the supplier.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const { error } = await supabase.from('suppliers').insert({ name: name.trim(), email: email.trim() || null, lead_time_days: lead ? Number(lead) : null })
      if (error) throw new Error(error.message)
      setOpen(false)
      setName(''); setEmail(''); setLead('')
      await suppliers.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const saveQuoteForm = async () => {
    if (!supplierId || !qty) {
      setErr('Supplier and quantity are required.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveQuote({
        supplier_id: supplierId,
        product_id: productId || null,
        quantity: Number(qty),
        unit_cents: Math.round(Number(unit || '0') * 100),
        shipping_cents: Math.round(Number(shipping || '0') * 100),
        lead_time_days: null,
        quoted_on: new Date().toISOString().slice(0, 10),
      })
      setQuoteOpen(false)
      setQty(''); setUnit(''); setShipping('')
      await quotes.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([suppliers.reload(), quotes.reload()])}>
        <Nav title="Suppliers" back={() => nav('/merch')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Suppliers</div>
          <p className="subtitle">Who makes the stock, and what they quoted.</p>
          {err && <div className="form-error">{err}</div>}
          {suppliers.loading && !suppliers.data && <Loading />}
          <SectionTitle>Suppliers</SectionTitle>
          <Group>
            {(suppliers.data ?? []).map((s) => (
              <Row key={s.id} label={s.name} sub={[s.email, s.lead_time_days ? `${s.lead_time_days} day lead` : null].filter(Boolean).join(' · ') || 'No contact recorded'} />
            ))}
            {!(suppliers.data ?? []).length && !suppliers.loading && <Row label="No suppliers yet" onClick={() => setOpen(true)} />}
          </Group>

          <SectionTitle>Quotes</SectionTitle>
          <Group>
            {(quotes.data ?? []).map((q) => (
              <Row
                key={q.id}
                label={suppliers.data?.find((s) => s.id === q.supplier_id)?.name ?? 'Supplier'}
                sub={`${q.quantity} units · ${formatDay(q.quoted_on)}`}
                value={money(Number(q.unit_cents) * Number(q.quantity) + Number(q.shipping_cents))}
              />
            ))}
            {!(quotes.data ?? []).length && <Row label="No quotes yet" sub="Record what a supplier quoted" onClick={() => setQuoteOpen(true)} />}
          </Group>
          <div style={{ padding: '16px 0 0' }}>
            <button className="btn" onClick={() => { setErr(null); setQuoteOpen(true) }}>Record a quote</button>
          </div>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New supplier" onSave={saveSupplier} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} />
        <TextField label="Email" value={email} onChange={setEmail} type="email" />
        <TextField label="Lead time (days)" value={lead} onChange={setLead} inputMode="numeric" />
      </FormSheet>

      <FormSheet open={quoteOpen} onClose={() => setQuoteOpen(false)} title="Supplier quote" onSave={saveQuoteForm} saving={busy} error={err}>
        <SelectField label="Supplier" value={supplierId} onChange={setSupplierId} options={[{ value: '', label: 'Choose supplier' }, ...(suppliers.data ?? []).map((s) => ({ value: s.id, label: s.name }))]} />
        <SelectField label="Product" value={productId} onChange={setProductId} options={[{ value: '', label: 'No product' }, ...(products.data ?? []).map((p) => ({ value: p.product_id, label: p.name }))]} />
        <TextField label="Quantity" value={qty} onChange={setQty} inputMode="numeric" />
        <TextField label="Unit cost (AUD)" value={unit} onChange={setUnit} inputMode="decimal" />
        <TextField label="Shipping (AUD)" value={shipping} onChange={setShipping} inputMode="decimal" />
      </FormSheet>
    </>
  )
}
