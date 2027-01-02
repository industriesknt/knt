import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  deleteStorageAgreement, deleteStorageCustomer, linkStoragePerson, listAreas, listBayBoard, listStorage, listStorageCustomers,
  listVehicles, restoreStorageBatch, saveStorageAgreement, saveStorageCustomer, setStorageBilled, setStorageSpace, useData,
  type StorageCustomer, type StorageRow,
} from '../lib/workshop'
import { listRentPeople } from '../lib/rent'
import { listAccounts, saveTransaction, todayIso } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { DateField, FormSheet, Group, Loading, Nav, PeopleFilter, Row, Screen, SectionTitle, SelectField, Sheet, SwipeRow, TextField, Tile, UndoBar, useFold } from '../components/ui'
import { listContacts, CHOSEN_ROLES, ROLE_LABEL, type ContactRole } from '../lib/contacts'
import { useAuth } from '../state/auth'

export function Storage() {
  const nav = useNavigate()
  const { profile } = useAuth()
  // Customer names and contact details are for managers only, in the database
  // policy as well as here. Everyone else sees the agreement, not the person.
  const managesCustomers = profile?.role === 'owner' || profile?.role === 'admin'
  const storage = useData(listStorage, [])
  // Who or what holds a space, from the same board the Bays screen reads.
  const board = useData(listBayBoard, [])
  // Narrow the customer list when writing an agreement, by name or by role.
  const contacts = useData(listContacts, [])
  const [custSearch, setCustSearch] = useState('')
  const [custRole, setCustRole] = useState('all')
  const customers = useData(listStorageCustomers, [])
  const vehicles = useData(listVehicles, [])
  const areas = useData(listAreas, [])
  const accounts = useData(listAccounts, [])
  const rentPeople = useData(listRentPeople, [])
  const customerChoices = (customers.data ?? []).filter((c) => {
    const s = custSearch.trim().toLowerCase()
    const text = !s || c.name.toLowerCase().includes(s) || (c.phone ?? '').toLowerCase().includes(s) || (c.email ?? '').toLowerCase().includes(s)
    const contact = (contacts.data ?? []).find((k) => k.id === c.contact_id)
    const byRole = custRole === 'all' || (contact?.roles ?? []).includes(custRole as ContactRole)
    return text && byRole
  })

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
  const [billed, setBilled] = useState('yes')
  const [start, setStart] = useState(todayIso())

  // A customer's own sheet: their agreements, where each one sits, and delete.
  const [customerSheet, setCustomerSheet] = useState<StorageCustomer | null>(null)
  const [spaceFor, setSpaceFor] = useState<StorageRow | null>(null)
  const [linkFor, setLinkFor] = useState<StorageCustomer | null>(null)
  // The space list opens a section at a time: the bays stay out of the way until
  // he picks Shed or Outside.
  // Opening a section folds the other; tapping the open one folds it away.
  const fold = useFold<'Shed' | 'Outside'>()
  const [confirm, setConfirm] = useState<{ kind: 'customer' | 'agreement'; id: string; name: string; agreements: number } | null>(null)
  const [deleted, setDeleted] = useState<{ batch: string; message: string } | null>(null)
  const undoTimer = useRef<number | null>(null)

  // Only a bay or an outside spot can hold a customer's vehicle. Benches, racks
  // and parts shelves are workshop furniture, not storage spaces, so they are not
  // offered here.
  const customerSpaces = (areas.data ?? []).filter((a) => a.active && (a.kind === 'bay' || a.kind === 'outside'))
  // Two kinds of space: inside the shed and outside it. Everything that lists
  // spaces groups them that way.
  const shedSpaces = customerSpaces.filter((a) => a.kind === 'bay')
  const outsideSpaces = customerSpaces.filter((a) => a.kind === 'outside')

  const weekly = (storage.data ?? []).filter((s) => s.active && s.billed !== false).reduce((sum, s) => sum + Number(s.rate_cents), 0)
  const owingByPerson = new Map((rentPeople.data ?? []).map((p) => [p.person_id, p]))
  const rowsFor = (customerId: string) => (storage.data ?? []).filter((s) => s.customer_id === customerId)
  const occupantOf = (areaId: string) => (storage.data ?? []).find((s) => s.area_id === areaId && s.active)
  const heldBy = (areaId: string) => (board.data ?? []).find((b) => b.area_id === areaId && b.occupant_kind)
  const personFor = (c: StorageCustomer | null) => (c?.rent_person_id ? owingByPerson.get(c.rent_person_id) : undefined)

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
        rate_cents: billed === 'yes' ? Math.round(Number(rate) * 100) : 0,
        start_date: start,
        billed: billed === 'yes',
      })
      setOpenAgreement(false)
      await Promise.all([storage.reload(), areas.reload()])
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

  // Delete keeps the record and can be undone: the row is archived, not destroyed,
  // and undo puts back everything the delete took in one go.
  const doDelete = async () => {
    if (!confirm) return
    setBusy(true)
    setErr(null)
    try {
      const res = confirm.kind === 'customer'
        ? await deleteStorageCustomer(confirm.id)
        : await deleteStorageAgreement(confirm.id)
      setConfirm(null)
      setCustomerSheet(null)
      if (undoTimer.current) window.clearTimeout(undoTimer.current)
      const message = res.agreements > 1
        ? `Deleted ${res.name} and ${res.agreements} agreements`
        : `Deleted ${res.name}`
      setDeleted({ batch: res.batch, message })
      undoTimer.current = window.setTimeout(() => setDeleted(null), 8000)
      await Promise.all([storage.reload(), customers.reload(), areas.reload()])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const undoDelete = async () => {
    if (!deleted) return
    const batch = deleted.batch
    if (undoTimer.current) window.clearTimeout(undoTimer.current)
    setDeleted(null)
    try {
      await restoreStorageBatch(batch)
      await Promise.all([storage.reload(), customers.reload(), areas.reload()])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const assignSpace = async (row: StorageRow, area: string | null) => {
    setBusy(true)
    setErr(null)
    try {
      await setStorageSpace(row.id, area)
      setSpaceFor(null)
      await Promise.all([storage.reload(), areas.reload()])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  // The toggle that says whether this space is paid for. A bay taken by one of the
  // crew is occupied but never billed.
  const toggleBilled = async (row: StorageRow) => {
    setBusy(true)
    setErr(null)
    try {
      await setStorageBilled(row.id, row.billed === false)
      await storage.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const linkPerson = async (customer: StorageCustomer, personId: string) => {
    setBusy(true)
    setErr(null)
    try {
      await linkStoragePerson(customer.id, personId)
      setLinkFor(null)
      await Promise.all([customers.reload(), storage.reload(), rentPeople.reload()])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([storage.reload(), customers.reload(), accounts.reload(), rentPeople.reload()])}>
        <Nav back={() => nav('/workshop')} right={managesCustomers ? <button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpenCustomer(true) }}>Customer</button> : undefined} />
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
              <SwipeRow key={s.id} onDelete={() => setConfirm({ kind: 'agreement', id: s.id, name: `${s.customer_name} — ${s.area_name ?? 'no space'}`, agreements: 1 })}>
                <Row
                  label={s.customer_name || 'Storage customer'}
                  sub={[s.nickname || [s.make, s.model].filter(Boolean).join(' '), s.area_name ?? 'No space yet', `from ${formatDay(s.start_date)}`].filter(Boolean).join(' · ')}
                  value={s.billed === false ? 'No charge' : `${money(Number(s.rate_cents))}/wk`}
                  onClick={() => setSpaceFor(s)}
                />
              </SwipeRow>
            ))}
            {!(storage.data ?? []).length && !storage.loading && (
              <Row label="No storage agreements" sub="Outside storage $50 a week, inside $100 a week" onClick={() => { setErr(null); setOpenAgreement(true) }} />
            )}
          </Group>
          <p className="hint">Tap an agreement to say which bay or area that customer is in. Swipe a row to delete it.</p>

          {managesCustomers && (
            <div style={{ padding: '16px 0 0' }}>
              <button className="btn" onClick={() => { setErr(null); setOpenAgreement(true) }}>New storage agreement</button>
            </div>
          )}

          <SectionTitle>Customers</SectionTitle>
          <Group>
            {managesCustomers ? (
              <>
                {(customers.data ?? []).map((c) => {
                  const person = personFor(c)
                  const rows = rowsFor(c.id)
                  return (
                    <SwipeRow key={c.id} onDelete={() => setConfirm({ kind: 'customer', id: c.id, name: c.name, agreements: rows.length })}>
                      <Row
                        label={c.name}
                        sub={rows.length ? rows.map((r) => `${r.area_name ?? 'no space'} · ${r.billed === false ? 'no charge' : `${money(Number(r.rate_cents))}/wk`}`).join(' · ') : [c.phone, c.email].filter(Boolean).join(' · ') || 'No contact details'}
                        value={person ? `${money(Number(person.outstanding_cents))} owing` : undefined}
                        onClick={() => setCustomerSheet(c)}
                      />
                    </SwipeRow>
                  )
                })}
                {!(customers.data ?? []).length && <Row label="No customers yet" onClick={() => setOpenCustomer(true)} />}
              </>
            ) : (
              <Row label="Customer names are manager only" sub="Agreements and rates are visible, contact details are not" />
            )}
          </Group>
          <p className="hint">Tap a customer to add an agreement, put them in a space, link them to the ledger, or delete them. Deleting can be undone.</p>
        </div>
      </Screen>

      <FormSheet open={openCustomer} onClose={() => setOpenCustomer(false)} title="New storage customer" onSave={addCustomer} saving={busy} error={err}>
        <TextField label="Name" value={cName} onChange={setCName} />
        <TextField label="Phone" value={cPhone} onChange={setCPhone} inputMode="numeric" />
        <TextField label="Email" value={cEmail} onChange={setCEmail} type="email" />
      </FormSheet>

      <FormSheet open={openAgreement} onClose={() => setOpenAgreement(false)} title="Storage agreement" onSave={addAgreement} saving={busy} error={err}>
        <PeopleFilter
          search={custSearch}
          onSearch={setCustSearch}
          role={custRole}
          onRole={setCustRole}
          roles={CHOSEN_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
        />
        <SelectField
          label="Customer"
          value={customerId}
          onChange={setCustomerId}
          options={[
            { value: '', label: customerChoices.length ? 'Choose customer' : 'Nobody matches that' },
            ...customerChoices.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <SelectField label="Vehicle" value={vehicleId} onChange={setVehicleId} options={[{ value: '', label: 'No vehicle yet' }, ...(vehicles.data ?? []).map((v) => ({ value: v.id, label: v.nickname || [v.make, v.model].filter(Boolean).join(' ') || 'Vehicle' }))]} />
        <SelectField label="Where" value={areaId} onChange={setAreaId} options={[
            { value: '', label: 'No space yet' },
            ...shedSpaces.map((a) => ({ value: a.id, label: `Shed · ${a.name}` })),
            ...outsideSpaces.map((a) => ({ value: a.id, label: `Outside · ${a.name}` })),
          ]} />
        <SelectField
          label="Receives payment"
          value={billed}
          onChange={setBilled}
          options={[{ value: 'yes', label: 'Yes - pays weekly' }, { value: 'no', label: 'No - our own, no charge' }]}
        />
        {billed === 'yes' && <TextField label="Weekly rate (AUD)" value={rate} onChange={setRate} inputMode="decimal" />}
        <DateField label="Start date" value={start} onChange={setStart} />
      </FormSheet>

      <Sheet open={!!paying} onClose={() => setPaying(null)} title="Record a storage payment" sub="Goes into Finance as storage income.">
        <PaymentBody busy={busy} err={err} onSubmit={(amount) => paying && void recordPayment(paying, amount)} />
      </Sheet>

      {/* A customer: their agreements, their space, the ledger, and delete. */}
      <Sheet open={!!customerSheet} onClose={() => setCustomerSheet(null)} title={customerSheet?.name ?? 'Customer'} sub={[customerSheet?.phone, customerSheet?.email].filter(Boolean).join(' · ') || undefined}>
        {customerSheet && (
          <>
            <Group>
              {rowsFor(customerSheet.id).map((r) => (
                <Row
                  key={r.id}
                  label={r.area_name ?? 'No space yet'}
                  sub={`${r.billed === false ? 'No charge' : `${money(Number(r.rate_cents))}/wk`} · from ${formatDay(r.start_date)}`}
                  value={occupantOf(r.area_id ?? '') ? 'Change' : 'Choose'}
                  onClick={() => setSpaceFor(r)}
                />
              ))}
              {!rowsFor(customerSheet.id).length && <Row label="No agreement yet" sub="An agreement is what gives them a weekly rate" />}
            </Group>
            <div style={{ padding: '12px 16px 0', display: 'grid', gap: 10 }}>
              <button className="btn" onClick={() => { setCustomerId(customerSheet.id); setErr(null); setCustomerSheet(null); setOpenAgreement(true) }}>Add an agreement</button>
              <button className="btn" onClick={() => setLinkFor(customerSheet)}>
                {customerSheet.rent_person_id ? 'Change ledger link' : 'Link to the ledger'}
              </button>
              <button className="btn danger" onClick={() => setConfirm({ kind: 'customer', id: customerSheet.id, name: customerSheet.name, agreements: rowsFor(customerSheet.id).length })}>
                Delete customer
              </button>
            </div>
            <p className="hint" style={{ padding: '10px 16px 0' }}>
              Deleting keeps the record and can be undone. Anything they still owe stays on the ledger.
            </p>
          </>
        )}
      </Sheet>

      {/* Which space. Every bay and area, with who is already in it. */}
      <Sheet open={!!spaceFor} onClose={() => setSpaceFor(null)} title="Which space?" sub={spaceFor ? spaceFor.customer_name : undefined}>
        {spaceFor && (
          <Group>
            <Row
              label="Receives payment"
              sub={spaceFor.billed === false ? 'No charge - takes the space, pays nothing' : 'Pays weekly for this space'}
              value={spaceFor.billed === false ? 'No' : 'Yes'}
              onClick={() => void toggleBilled(spaceFor)}
            />
          </Group>
        )}
        {[
          { title: 'Shed' as const, list: shedSpaces },
          { title: 'Outside' as const, list: outsideSpaces },
        ].filter((g) => g.list.length).map((group) => {
          const isOpen = fold.isOpen(group.title)
          const free = group.list.filter((a) => !heldBy(a.id) && a.status !== 'occupied').length
          return (
          <div key={group.title} className="fold-section">
            <Group>
              <Row
                head
                label={group.title}
                sub={`${group.list.length} spaces · ${free} free`}
                value={isOpen ? 'Showing' : 'Show'}
                onClick={() => fold.toggle(group.title)}
              />
            </Group>
            {isOpen && (
            <Group>
              {group.list.map((a) => {
                const taken = occupantOf(a.id)
                const held = heldBy(a.id)
                const mine = spaceFor?.area_id === a.id
                // A bay he marked occupied by hand has a car in it even if no
                // customer has been assigned yet. Say so rather than call it free.
                const marked = a.status === 'occupied'
                return (
                  <Row
                    key={a.id}
                    label={a.name}
                    sub={
                      mine
                        ? 'This customer'
                        : taken
                          ? taken.customer_name
                          : held?.occupant_kind === 'vehicle'
                            // A vehicle holding the space is named as a vehicle. No
                            // owner is guessed for it.
                            ? `${held.occupant_label ?? 'A vehicle'} is in this space`
                            : marked
                              ? 'Occupied, no customer assigned yet'
                              : 'Free'
                    }
                    tag={
                      mine
                        ? 'This customer'
                        : taken || held
                          ? 'Taken'
                          : marked
                            ? 'Marked occupied'
                            : 'Free'
                    }
                    tone={mine ? 'neutral' : taken || held ? 'bad' : marked ? 'warn' : 'ok'}
                    onClick={() => spaceFor && !taken && !held && void assignSpace(spaceFor, a.id)}
                  />
                )
              })}
            </Group>
            )}
          </div>
          )
        })}
        {spaceFor?.area_id && (
          <div style={{ padding: '12px 16px 0' }}>
            <button className="btn" onClick={() => spaceFor && void assignSpace(spaceFor, null)}>Take them out of a space</button>
          </div>
        )}
        <p className="hint" style={{ padding: '10px 16px 0' }}>A space holds one customer at a time.</p>
      </Sheet>

      {/* Which ledger person this customer is, so their owing and payments match. */}
      <Sheet open={!!linkFor} onClose={() => setLinkFor(null)} title="Link to the ledger" sub={linkFor?.name}>
        <Group>
          {(rentPeople.data ?? []).map((p) => (
            <Row
              key={p.person_id}
              label={p.full_name}
              sub={`${money(Number(p.outstanding_cents))} owing`}
              value={linkFor?.rent_person_id === p.person_id ? 'Linked' : 'Link'}
              onClick={() => linkFor && linkFor.rent_person_id !== p.person_id && void linkPerson(linkFor, p.person_id)}
            />
          ))}
          {!(rentPeople.data ?? []).length && <Row label="Nobody on the ledger yet" />}
        </Group>
        <p className="hint" style={{ padding: '10px 16px 0' }}>
          Linking makes this customer the same person the weekly billing already knows. Their weeks, payments and owing stay where they are.
        </p>
      </Sheet>

      {/* The confirm before anything is deleted. */}
      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title="Delete this?" sub={confirm?.name}>
        <p className="hint" style={{ padding: '0 16px' }}>
          {confirm?.kind === 'customer' && confirm.agreements > 0
            ? `This removes ${confirm.name} and their ${confirm.agreements === 1 ? 'agreement' : `${confirm.agreements} agreements`}. The record is kept and you can undo it.`
            : `This removes ${confirm?.name}. The record is kept and you can undo it.`}
        </p>
        <div style={{ padding: '16px 16px 0', display: 'grid', gap: 10 }}>
          <button className="btn danger" onClick={() => void doDelete()} disabled={busy}>{busy ? 'Deleting…' : 'Delete'}</button>
          <button className="btn" onClick={() => setConfirm(null)}>Keep it</button>
        </div>
      </Sheet>

      {deleted && <UndoBar message={deleted.message} onUndo={() => void undoDelete()} />}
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
