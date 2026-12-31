import { useNavigate } from 'react-router-dom'
import { merchFinancials, useData } from '../lib/orders'
import { money } from '../lib/format'
import { Group, Loading, Nav, Row, Screen, SectionTitle, Tile } from '../components/ui'

export function MerchFinancials() {
  const nav = useNavigate()
  const fin = useData(merchFinancials, [])
  const f = fin.data

  return (
    <Screen onRefresh={() => void fin.reload()}>
      <Nav title="Merch financials" back={() => nav('/merch')} />
      <div className="screen-inner">
        <div className="large-title">Merch financials</div>
        <p className="subtitle">Calculated from orders, stock and the finance records.</p>
        {fin.loading && !f && <Loading />}
        {f && (
          <>
            <div className="tiles">
              <Tile label="Revenue" value={money(Number(f.revenue_cents))} note={`${f.units} units sold`} />
              <Tile label="Gross profit" value={money(Number(f.gross_profit_cents))} note="After making costs" />
              <Tile label="Net profit" value={money(Number(f.net_profit_cents))} note="After merch and ad spend" />
              <Tile label="Profit per item" value={money(Number(f.profit_per_unit_cents))} note="Average" />
            </div>
            <SectionTitle>Detail</SectionTitle>
            <Group>
              <Row label="Cost of goods sold" value={money(Number(f.cogs_cents))} />
              <Row label="Merch and advertising spend" value={money(Number(f.spend_cents))} />
              <Row label="Stock at cost" value={money(Number(f.stock_value_cents))} />
              <Row label="Revenue per unit" value={money(Number(f.revenue_per_unit_cents))} />
              <Row label="Break even" value={`${f.break_even_units} units`} />
            </Group>
            <p className="hint">Spend is read from finance transactions in the Merchandise and Advertising categories, so nothing is counted twice.</p>
          </>
        )}
      </div>
    </Screen>
  )
}
