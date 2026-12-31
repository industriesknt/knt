import { useNavigate } from 'react-router-dom'
import { listPreorders, useData } from '../lib/orders'
import { Group, Loading, Nav, Row, Screen, SectionTitle } from '../components/ui'

export function Preorders() {
  const nav = useNavigate()
  const rows = useData(listPreorders, [])
  const grouped = (rows.data ?? []).reduce<Record<string, typeof rows.data>>((acc, r) => {
    const key = r.product_name
    acc[key] = [...(acc[key] ?? []), r]
    return acc
  }, {})

  return (
    <Screen onRefresh={() => void rows.reload()}>
      <Nav title="Preorders" back={() => nav('/merch')} />
      <div className="screen-inner">
        <div className="large-title">Preorders</div>
        <p className="subtitle">What suppliers need to make, by size and colour.</p>
        {rows.loading && !rows.data && <Loading />}
        {Object.keys(grouped).length === 0 && !rows.loading && (
          <Group><Row label="Nothing preordered" sub="Orders awaiting payment or paid show up here" /></Group>
        )}
        {Object.entries(grouped).map(([product, list]) => (
          <div key={product}>
            <SectionTitle>{product}</SectionTitle>
            <Group>
              {(list ?? []).map((r, idx) => (
                <Row key={`${product}-${idx}`} label={[r.size, r.colour].filter(Boolean).join(' / ') || 'Default'} value={String(r.quantity)} />
              ))}
            </Group>
          </div>
        ))}
      </div>
    </Screen>
  )
}
