import { useNavigate } from 'react-router-dom'
import { listAudit, listMemberProfiles, useData } from '../lib/members'
import { Group, Loading, Nav, Row, Screen } from '../components/ui'

export function Audit() {
  const nav = useNavigate()
  const audit = useData(() => listAudit(80), [])
  const members = useData(listMemberProfiles, [])
  const who = (id: string | null) => (id ? members.data?.find((m) => m.id === id)?.full_name ?? 'System' : 'System')

  return (
    <Screen onRefresh={() => void audit.reload()}>
      <Nav title="Audit log" back={() => nav('/more')} />
      <div className="screen-inner">
        <div className="large-title">Audit log</div>
        <p className="subtitle">Who created, changed or reversed what.</p>
        {audit.loading && !audit.data && <Loading />}
        <Group>
          {(audit.data ?? []).map((a) => (
            <Row
              key={a.id}
              label={`${a.action} ${a.entity.replace('_', ' ')}`}
              sub={`${who(a.actor)} · ${new Date(a.created_at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Brisbane' })}`}
            />
          ))}
          {!(audit.data ?? []).length && !audit.loading && <Row label="Nothing logged yet" />}
        </Group>
        <p className="hint">Payments, transactions, purchases and member records are logged automatically.</p>
      </div>
    </Screen>
  )
}
