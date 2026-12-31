import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  listAreas, listStorage, listStorageCustomers, listVehicles, saveStorageAgreement, saveStorageCustomer, useData,
} from '../lib/workshop'
import { listAccounts, saveTransaction, todayIso } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, Sheet, TextField, Tile } from '../components/ui'
import { useAuth } from '../state/auth'

export function Storage() {
  const nav = useNavigate()
  const { profile } = useAuth()
  // Customer names and contact details are for managers only, in the database
  // policy as well as here. Everyone else sees the agreement, not the person.
  const managesCustomers = profile?.role === 'owner' || profile?.role === 'admin'
  const storage = useData(listStorage, [])
  const customers = useData(listStorageCustomers, [])
  const vehicles = useData(listVehicles, [])
  const areas = useData(listAreas, [])
  const accounts = useData(listAccounts, [])

  const [openCustomer, setOpenCustomer] = useState(false)
  const [openAgreement, setOpenAgreement] = useState(false)
  const [paying, setPaying] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const [cName, setCName] = useState('')
  const [cPhone, setCPhone] = useState('')
  const [cEmail, setCEmail] = useState('')

  const [customerId, setCustomerId] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [areaId, setAreaId] = useState('')
  const [rate, setRate] = useState('50')
  const [start, setStart] = useState(todayIso())

  const weekly = (storage.data ?? []).filter((s) => s.active).reduce((sum, s) => sum + Number(s.rate_cents), 0)

  const addCustomer = async () => {
    if (!cName.trim()) {
      setErr('A customer needs a name.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveStorageCustomer({ name: cName.trim(), phone: cPhone.trim() || null, email: cEmail.trim() || null })
      setOpenCustomer(false)
      setCName(''); setCPhone(''); setCEmail('')
      await customers.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const addAgreement = async () => {
    if (!customerId || !rate) {
      setErr('Pick a customer and a weekly rate.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveStorageAgreement({
        customer_id: customerId,
        vehicle_id: vehicleId || null,
        area_id: areaId || null,
        rate_cents: Math.round(Number(rate) * 100),
        start_date: start,
      })
      setOpenAgreement(false)
      await storage.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const recordPayment = async (rowId: string, amount: string) => {
    const row = (storage.data ?? []).find((s) => s.id === rowId)
    const account = accounts.data?.[0]
    if (!row) return
    if (!account) {
      setErr('Add a bank account in Finance first, so the payment has somewhere to land.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveTransaction({
        account_id: account.id,
        occurred_on: todayIso(),
        description: `Storage — ${row.customer_name}`,
        amount_cents: Math.round(Number(amount) * 100),
        direction: 'in',
        kind: 'storage',
        notes: row.nickname ?? null,
      })
      setPaying(null)
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([storage.reload(), customers.reload(), accounts.reload()])}>
        <Nav title="Storage" back={() => nav('/workshop')} right={managesCustomers ? <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpenCustomer(true) }}>Customer</button> : undefined} />
        <div className="screen-inner">
          <div className="large-title">Vehicle storage</div>
          <p className="subtitle">People paying to keep a car or gear here.</p>

          <div className="tiles">
            <Tile label="Weekly storage income" value={money(weekly)} note="Active agreements" />
            <Tile label="Agreements" value={String((storage.data ?? []).filter((s) => s.active).length)} note="Active" />
          </div>

          {err && <div className="form-error">{err}</div>}
          {storage.loading && !storage.data && <Loading />}

          <SectionTitle>Agreements</SectionTitle>
          <Group>
            {(storage.data ?? []).map((s) => (
              <Row
                key={s.id}
                label={s.customer_name || 'Storage customer'}
                sub={[s.nickname || [s.make, s.model].filter(Boolean).join(' '), s.area_name, `from ${formatDay(s.start_date)}`].filter(Boolean).join(' · ')}
                value={`${money(Number(s.rate_cents))}/wk`}
                onClick={() => setPaying(s.id)}
              />
            ))}
            {!(storage.data ?? []).length && !storage.loading && (
              <Row label="No storage agreements" sub="Outside storage $50 a week, inside $100" onClick={() => { setErr(null); setOpenAgreement(true) }} />
            )}
          </Group>

          {managesCustomers && (
            <div style={{ padding: '16px 0 0' }}>
              <button className="btn" onClick={() => { setErr(null); setOpenAgreement(true) }}>New storage agreement</button>
            </div>
          )}

          <SectionTitle>Customers</SectionTitle>
          <Group>
            {managesCustomers ? (
              <>
                {(customers.data ?? []).map((c) => (
                  <Row key={c.id} label={c.name} sub={[c.phone, c.email].filter(Boolean).join(' · ') || 'No contact details'} />
                ))}
                {!(customers.data ?? []).length && <Row label="No customers yet" onClick={() => setOpenCustomer(true)} />}
              </>
            ) : (
              <Row label="Customer names are manager only" sub="Agreements and rates are visible, contact details are not" />
            )}
          </Group>
          <p className="hint">Rates: outside storage $50 a week, inside storage $100 a week. Payments recorded here land in Finance as storage income.</p>
        </div>
      </Screen>

      <FormSheet open={openCustomer} onClose={() => setOpenCustomer(false)} title="New storage customer" onSave={addCustomer} saving={busy} error={err}>
        <TextField label="Name" value={cName} onChange={setCName} />
        <TextField label="Phone" value={cPhone} onChange={setCPhone} inputMode="numeric" />
        <TextField label="Email" value={cEmail} onChange={setCEmail} type="email" />
      </FormSheet>

      <FormSheet open={openAgreement} onClose={() => setOpenAgreement(false)} title="Storage agreement" onSave={addAgreement} saving={busy} error={err}>
        <SelectField label="Customer" value={customerId} onChange={setCustomerId} options={[{ value: '', label: 'Choose customer' }, ...(customers.data ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
        <SelectField label="Vehicle" value={vehicleId} onChange={setVehicleId} options={[{ value: '', label: 'No vehicle yet' }, ...(vehicles.data ?? []).map((v) => ({ value: v.id, label: v.nickname || [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle' }))]} />
        <SelectField label="Where" value={areaId} onChange={setAreaId} options={[{ value: '', label: 'Not set' }, ...(areas.data ?? []).filter((a) => a.kind !== 'bay').map((a) => ({ value: a.id, label: a.name }))]} />
        <TextField label="Weekly rate (AUD)" value={rate} onChange={setRate} inputMode="decimal" />
        <TextField label="Start date" value={start} onChange={setStart} type="date" />
      </FormSheet>

      <Sheet open={!!paying} onClose={() => setPaying(null)} title="Record a storage payment" sub="Goes into Finance as storage income.">
        <PaymentBody busy={busy} err={err} onSubmit={(amount) => paying && void recordPayment(paying, amount)} />
      </Sheet>
    </>
  )
}

function PaymentBody({ busy, err, onSubmit }: { busy: boolean; err: string | null; onSubmit: (amount: string) => void }) {
  const [amount, setAmount] = useState('')
  return (
    <>
      <div className="group" style={{ margin: '0 16px' }}>
        <TextField label="Amount received (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="100.00" />
      </div>
      {err && <div className="form-error">{err}</div>}
      <div style={{ padding: '16px 16px 0' }}>
        <button className="btn primary" onClick={() => onSubmit(amount)} disabled={busy}>{busy ? 'Saving…' : 'Record payment'}</button>
      </div>
    </>
  )
}
