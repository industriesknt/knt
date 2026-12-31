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
        <Nav />
        <div className="screen-inner">
          <div className="large-title">Merch</div>

          <div className="tiles">
            <Tile label="Stock at cost" value={money(stockValue)} note={`${units} units`} onClick={() => nav('/merch/products')} />
            <Tile label="Sold out" value={String(low.length)} note="Products with no stock" onClick={() => nav('/merch/products')} />
          </div>

          <SectionTitle>Selling</SectionTitle>
          <Group>
            <Row label="Products and inventory" onClick={() => nav('/merch/products')} />
            <Row label="Orders and preorders" onClick={() => nav('/merch/orders')} />
            <Row label="Collections and drops" onClick={() => nav('/merch/collections')} />
          </Group>

          <SectionTitle>Development</SectionTitle>
          <Group>
            <Row label="Artwork" onClick={() => nav('/merch/artwork')} />
            <Row label="Suppliers" onClick={() => nav('/merch/suppliers')} />
            <Row label="Product ideas" onClick={() => nav('/merch/ideas')} />
          </Group>

          <SectionTitle>Money</SectionTitle>
          <Group>
            <Row label="Financials" onClick={() => nav('/merch/financials')} />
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
