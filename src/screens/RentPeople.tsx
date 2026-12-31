import { useNavigate } from 'react-router-dom'
import { listRentPeople, useData } from '../lib/rent'
import { money } from '../lib/format'
import { Group, Loading, Nav, Row, Screen } from '../components/ui'

export function RentPeople() {
  const nav = useNavigate()
  const people = useData(listRentPeople, [])
  return (
    <Screen onRefresh={() => void people.reload()}>
      <Nav title="Rent people" back={() => nav('/finance/rent')} />
      <div className="screen-inner">
        <div className="large-title">People</div>
        <p className="subtitle">Everyone with a rent agreement.</p>
        {people.loading && !people.data && <Loading />}
        <Group>
          {(people.data ?? []).map((p) => (
            <Row
              key={p.person_id}
              label={p.full_name}
              sub={`${money(Number(p.billed_cents))} billed · ${money(Number(p.paid_cents))} paid`}
              value={Number(p.outstanding_cents) > 0 ? money(Number(p.outstanding_cents)) : '—'}
              onClick={() => nav(`/finance/rent/person/${p.person_id}`)}
            />
          ))}
        </Group>
      </div>
    </Screen>
  )
}
