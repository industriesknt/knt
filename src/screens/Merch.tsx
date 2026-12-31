import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listProductRows, listSuppliers, useData } from '../lib/merch'
import { money } from '../lib/format'
import { Group, Nav, Row, Screen, SectionTitle, Sheet, Tile } from '../components/ui'

export function Merch() {
  const nav = useNavigate()
  const products = useData(listProductRows, [])
  const suppliers = useData(listSuppliers, [])
  const [plan, setPlan] = useState<string | null>(null)

  const stockValue = (products.data ?? []).reduce((s, p) => s + Number(p.stock_value_cents), 0)
  const units = (products.data ?? []).reduce((s, p) => s + Number(p.stock), 0)
  const low = (products.data ?? []).filter((p) => p.stock <= 0 && p.variant_count > 0)

  return (
    <>
      <Screen onRefresh={() => void Promise.all([products.reload(), suppliers.reload()])}>
        <Nav title="Merch" />
        <div className="screen-inner">
          <div className="large-title">Merch</div>
          <p className="subtitle">Products, stock and what they make.</p>

          <div className="tiles">
            <Tile label="Stock at cost" value={money(stockValue)} note={`${units} units`} onClick={() => nav('/merch/products')} />
            <Tile label="Sold out" value={String(low.length)} note="Products with no stock" onClick={() => nav('/merch/products')} />
          </div>

          <SectionTitle>Selling</SectionTitle>
          <Group>
            <Row label="Products" sub="Price, cost, margin, stock" onClick={() => nav('/merch/products')} />
            <Row label="Inventory" sub="By size and colour" onClick={() => nav('/merch/products')} />
            <Row label="Orders" sub="Paid, packed, shipped" tag="S6b" onClick={() => setPlan('Orders and preorders land in the second half of stage 6.')} />
            <Row label="Preorders" sub="Confirmed quantities per size" tag="S6b" onClick={() => setPlan('Preorders land in the second half of stage 6.')} />
          </Group>

          <SectionTitle>Making</SectionTitle>
          <Group>
            <Row label="Product ideas" sub="Concepts and votes" onClick={() => nav('/merch/ideas')} />
            <Row label="Collections and drops" sub="Street Sweeper and others" tag="S6b" onClick={() => setPlan('Collections and drops land in the second half of stage 6.')} />
            <Row label="Suppliers" sub="Quotes and lead times" tag="S6b" onClick={() => setPlan('The supplier list lands in the second half of stage 6.')} />
            <Row label="Artwork" sub="Print files and versions" tag="S6b" onClick={() => setPlan('The artwork library lands in the second half of stage 6, with documents.')} />
          </Group>

          <SectionTitle>Money</SectionTitle>
          <Group>
            <Row label="Merchandise financials" sub="Margin, break-even, profit" tag="S6b" onClick={() => setPlan('Merch financials land in the second half of stage 6, once orders exist.')} />
          </Group>
        </div>
      </Screen>

      <Sheet open={!!plan} onClose={() => setPlan(null)} title="Not built yet">
        <div className="hint" style={{ padding: '0 16px 8px' }}>{plan}</div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPlan(null)}>Close</button>
        </div>
      </Sheet>
    </>
  )
}
