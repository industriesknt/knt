import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addOrderItem, createOrder, listOrderItems, listOrders, setOrderStatus, useData, type OrderRow } from '../lib/orders'
import { listProductRows, listVariants } from '../lib/merch'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, Sheet, TextField } from '../components/ui'

const nextStatus: Record<string, string> = {
  awaiting_payment: 'paid',
  paid: 'in_production',
  in_production: 'ready_to_pack',
  ready_to_pack: 'ready_for_collection',
  ready_for_collection: 'shipped',
  shipped: 'completed',
}

export function Orders() {
  const nav = useNavigate()
  const orders = useData(listOrders, [])
  const products = useData(listProductRows, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<OrderRow | null>(null)
  const items = useData(() => (detail ? listOrderItems(detail.id) : Promise.resolve([])), [detail?.id])
  const [variants, setVariants] = useState<{ id: string; product_id: string; size: string | null; colour: string | null }[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const [customer, setCustomer] = useState('')
  const [email, setEmail] = useState('')
  const [delivery, setDelivery] = useState('pickup')
  const [address, setAddress] = useState('')
  const [productId, setProductId] = useState('')
  const [variantId, setVariantId] = useState('')
  const [qty, setQty] = useState('1')

  const loadVariants = async (pid: string) => {
    setProductId(pid)
    setVariantId('')
    if (!pid) return
    const rows = await listVariants(pid)
    setVariants(rows.map((v) => ({ id: v.id, product_id: v.product_id, size: v.size, colour: v.colour })))
  }

  const save = async () => {
    if (!customer.trim()) {
      setErr('Who is the order for?')
      return
    }
    if (!variantId) {
      setErr('Pick the product and the size.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const price = products.data?.find((p) => p.product_id === productId)?.price_cents ?? 0
      const orderId = await createOrder({
        customer_name: customer.trim(),
        email: email.trim() || null,
        phone: null,
        delivery_method: delivery,
        address: address.trim() || null,
        is_comp: false,
        notes: null,
      })
      await addOrderItem({ order_id: orderId, variant_id: variantId, product_id: productId, quantity: Number(qty || '1'), unit_price_cents: Number(price) })
      setOpen(false)
      setCustomer(''); setEmail(''); setAddress(''); setQty('1'); setProductId(''); setVariantId('')
      await orders.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const advance = async (o: OrderRow) => {
    const next = nextStatus[o.status]
    if (!next) return
    await setOrderStatus(o.id, next)
    setDetail(null)
    await orders.reload()
  }

  return (
    <>
      <Screen onRefresh={() => void orders.reload()}>
        <Nav title="Orders" back={() => nav('/merch')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Orders</div>
          <Group>
            <Row label="Preorders" sub="What suppliers need to make, by size and colour" onClick={() => nav('/merch/preorders')} />
          </Group>
          {orders.loading && !orders.data && <Loading />}
          {err && <div className="form-error">{err}</div>}
          <Group>
            {(orders.data ?? []).map((o) => (
              <Row
                key={o.id}
                label={o.customer_name}
                sub={`${o.units} item${o.units === 1 ? '' : 's'} · ${o.delivery_method} · ${formatDay(o.placed_on)}`}
                value={money(Number(o.total_cents))}
                tag={o.status.replace(/_/g, ' ')}
                onClick={() => setDetail(o)}
              />
            ))}
            {!(orders.data ?? []).length && !orders.loading && (
              <Row label="No orders yet" sub="Record a sale or a preorder" onClick={() => setOpen(true)} />
            )}
          </Group>
        </div>
      </Screen>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.customer_name} sub={detail ? `${money(Number(detail.total_cents))} · ${detail.status.replace(/_/g, ' ')}` : undefined}>
        {detail && (
          <>
            <div className="group" style={{ margin: '0 16px' }}>
              {(items.data ?? []).map((i) => (
                <Row key={i.id} label={`${i.quantity} × item`} sub={i.reserved ? 'Stock held' : 'Not held'} value={money(Number(i.unit_price_cents) * Number(i.quantity))} />
              ))}
              <Row label="Delivery" value={detail.delivery_method === 'post' ? 'Postage' : 'Pickup'} />
            </div>
            <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
              {nextStatus[detail.status] && (
                <button className="btn primary" onClick={() => void advance(detail)}>
                  Move to {nextStatus[detail.status].replace(/_/g, ' ')}
                </button>
              )}
              {detail.status !== 'refunded' && detail.status !== 'completed' && (
                <button className="btn danger" onClick={() => void setOrderStatus(detail.id, 'refunded').then(() => { setDetail(null); return orders.reload() })}>Refund</button>
              )}
            </div>
          </>
        )}
      </Sheet>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New order" onSave={save} saving={busy} error={err}>
        <TextField label="Customer" value={customer} onChange={setCustomer} />
        <TextField label="Email or phone" value={email} onChange={setEmail} />
        <SelectField label="Product" value={productId} onChange={(v) => void loadVariants(v)} options={[{ value: '', label: 'Choose product' }, ...(products.data ?? []).map((p) => ({ value: p.product_id, label: p.name }))]} />
        <SelectField label="Size and colour" value={variantId} onChange={setVariantId} options={[{ value: '', label: 'Choose variant' }, ...variants.map((v) => ({ value: v.id, label: [v.size, v.colour].filter(Boolean).join(' / ') || 'Default' }))]} />
        <TextField label="Quantity" value={qty} onChange={setQty} inputMode="numeric" />
        <SelectField label="Delivery" value={delivery} onChange={setDelivery} options={[{ value: 'pickup', label: 'Workshop pickup' }, { value: 'post', label: 'Postage' }]} />
        <TextField label="Address" value={address} onChange={setAddress} />
      </FormSheet>
    </>
  )
}
