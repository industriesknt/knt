import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addLoan, addService, listEquipment, listLoans, returnLoan, saveEquipment, useData, type Equipment as Eq } from '../lib/jobs'
import { listMembers } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, Sheet, TextField, Tile } from '../components/ui'
import { todayIso } from '../lib/api'

export function Equipment() {
  const nav = useNavigate()
  const equipment = useData(listEquipment, [])
  const loans = useData(listLoans, [])
  const members = useData(listMembers, [])
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Eq | null>(null)
  const [service, setService] = useState<Eq | null>(null)
  const [loanOpen, setLoanOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [purchase, setPurchase] = useState('')
  const [extra, setExtra] = useState('')
  const [supplier, setSupplier] = useState('')
  const [serial, setSerial] = useState('')

  const [serviceDesc, setServiceDesc] = useState('')
  const [serviceCost, setServiceCost] = useState('')

  const [loanTool, setLoanTool] = useState('')
  const [loanTo, setLoanTo] = useState('')

  const total = (equipment.data ?? []).reduce((s, e) => s + Number(e.purchase_cents) + Number(e.extra_costs_cents), 0)
  const out = (loans.data ?? []).filter((l) => !l.returned_on)

  const addEquipment = async () => {
    if (!name.trim()) {
      setErr('Give the equipment a name.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await saveEquipment({
        name: name.trim(),
        purchase_cents: Math.round(Number(purchase || '0') * 100),
        extra_costs_cents: Math.round(Number(extra || '0') * 100),
        supplier: supplier.trim() || null,
        serial: serial.trim() || null,
      })
      setOpen(false)
      setName(''); setPurchase(''); setExtra(''); setSupplier(''); setSerial('')
      await equipment.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const saveService = async () => {
    if (!service || !serviceDesc.trim()) return
    setBusy(true)
    try {
      await addService(service.id, serviceDesc.trim(), Math.round(Number(serviceCost || '0') * 100), todayIso())
      setService(null)
      setServiceDesc(''); setServiceCost('')
    } finally {
      setBusy(false)
    }
  }

  const saveLoan = async () => {
    if (!loanTool.trim() && !loanTo) {
      setErr('Say what went out and who has it.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await addLoan({ equipment_id: null, tool_name: loanTool.trim() || null, borrower_member_id: loanTo || null, due_on: null })
      setLoanOpen(false)
      setLoanTool(''); setLoanTo('')
      await loans.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([equipment.reload(), loans.reload()])}>
        <Nav title="Equipment" back={() => nav('/workshop')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Equipment</div>
          <p className="subtitle">Everything KNT owns and what it cost to get in.</p>

          <div className="tiles">
            <Tile label="Asset value" value={money(total)} note="Purchase plus freight" />
            <Tile label="Tools out" value={String(out.length)} note="Not returned" onClick={() => setLoanOpen(true)} />
          </div>

          {err && <div className="form-error">{err}</div>}
          {equipment.loading && !equipment.data && <Loading />}

          <SectionTitle>Register</SectionTitle>
          <Group>
            {(equipment.data ?? []).map((e) => (
              <Row
                key={e.id}
                label={e.name}
                sub={[e.supplier, e.serial].filter(Boolean).join(' · ') || 'No supplier recorded'}
                value={money(Number(e.purchase_cents) + Number(e.extra_costs_cents))}
                onClick={() => setDetail(e)}
              />
            ))}
            {!(equipment.data ?? []).length && !equipment.loading && (
              <Row label="Nothing registered" sub="Start with the hoist: $1,250 plus $350 transport" onClick={() => setOpen(true)} />
            )}
          </Group>

          <SectionTitle>Tools out</SectionTitle>
          <Group>
            {out.map((l) => (
              <Row
                key={l.id}
                label={l.tool_name || equipment.data?.find((e) => e.id === l.equipment_id)?.name || 'Tool'}
                sub={`${members.data?.find((m) => m.id === l.borrower_member_id)?.full_name ?? 'Someone'} · out ${formatDay(l.out_on)}`}
                value="Return"
                onClick={() => void returnLoan(l.id).then(() => loans.reload())}
              />
            ))}
            {!out.length && <Row label="Nothing out" sub="Record a tool going out" onClick={() => setLoanOpen(true)} />}
          </Group>
          <div style={{ padding: '16px 0 0' }}>
            <button className="btn" onClick={() => { setErr(null); setLoanOpen(true) }}>Record a tool going out</button>
          </div>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Add equipment" onSave={addEquipment} saving={busy} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="Vehicle hoist" />
        <TextField label="Purchase price (AUD)" value={purchase} onChange={setPurchase} inputMode="decimal" placeholder="1250.00" />
        <TextField label="Transport and other costs (AUD)" value={extra} onChange={setExtra} inputMode="decimal" placeholder="350.00" />
        <TextField label="Supplier" value={supplier} onChange={setSupplier} />
        <TextField label="Serial number" value={serial} onChange={setSerial} />
      </FormSheet>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name} sub={detail ? money(Number(detail.purchase_cents) + Number(detail.extra_costs_cents)) + ' total acquisition cost' : undefined}>
        {detail && (
          <>
            <div className="group" style={{ margin: '0 16px' }}>
              <Row label="Purchase" value={money(Number(detail.purchase_cents))} />
              <Row label="Freight and extras" value={money(Number(detail.extra_costs_cents))} />
              <Row label="Supplier" value={detail.supplier ?? '—'} />
              <Row label="Serial" value={detail.serial ?? '—'} />
            </div>
            <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
              <button className="btn" onClick={() => { setService(detail); setDetail(null) }}>Log a service or repair</button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={!!service} onClose={() => setService(null)} title={`Service ${service?.name ?? ''}`}>
        <div className="group" style={{ margin: '0 16px' }}>
          <TextField label="What was done" value={serviceDesc} onChange={setServiceDesc} placeholder="Replaced hydraulic hose" />
          <TextField label="Cost (AUD)" value={serviceCost} onChange={setServiceCost} inputMode="decimal" />
        </div>
        <div style={{ padding: '16px 16px 0' }}>
          <button className="btn primary" onClick={() => void saveService()} disabled={busy}>{busy ? 'Saving…' : 'Save service'}</button>
        </div>
      </Sheet>

      <FormSheet open={loanOpen} onClose={() => setLoanOpen(false)} title="Tool going out" onSave={saveLoan} saving={busy} error={err}>
        <TextField label="Tool" value={loanTool} onChange={setLoanTool} placeholder="Torque wrench" />
        <SelectField label="Who has it" value={loanTo} onChange={setLoanTo} options={[{ value: '', label: 'Choose member' }, ...(members.data ?? []).map((m) => ({ value: m.id, label: m.full_name }))]} />
      </FormSheet>
    </>
  )
}
