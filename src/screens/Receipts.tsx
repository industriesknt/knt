import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deleteTransaction, listAccounts, listCategories, restoreTransaction, todayIso, useData } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { READER_ID, gstLooksHigh, readReceipt, readReceipts } from '../lib/read'
import { downloadBlob } from '../lib/export'
import {
  addReceiptPhoto,
  fileReceipt,
  findReceiptByHash,
  photoHash,
  listReceiptPhotos,
  receiptBlob,
  listReceipts,
  receiptUrl,
  updateReceipt,
  uploadReceipt,
  type Receipt,
  type ReceiptPhoto,
} from '../lib/receipts'
import {
  FormSheet,
  Group,
  Loading,
  Nav,
  Row,
  Screen,
  SelectField,
  Sheet,
  SwipeRow,
  TextField,
  UndoBar,
} from '../components/ui'

function Thumb({ path, size = 56, onOpen }: { path: string; size?: number; onOpen?: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void receiptUrl(path).then((u) => {
      if (live) setUrl(u)
    })
    return () => {
      live = false
    }
  }, [path])
  return (
    <div
      onClick={(e) => {
        if (!onOpen) return
        // The row itself opens the check sheet; the photo opens the photo.
        e.stopPropagation()
        onOpen()
      }}
      role={onOpen ? 'button' : undefined}
      aria-label={onOpen ? 'View the receipt photo' : undefined}
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        overflow: 'hidden',
        flex: '0 0 auto',
        background: 'var(--fill)',
        display: 'grid',
        placeItems: 'center',
        fontSize: 11,
        color: 'var(--text-3)',
        cursor: onOpen ? 'zoom-in' : undefined,
      }}
    >
      {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '…'}
    </div>
  )
}

// Only a name that looks like a real business name is worth reusing as the
// expense description; a mangled read is not.
function cleanSupplier(v: string): string | null {
  const t = v.trim()
  if (t.length < 3 || t.length > 40) return null
  if (!/^[A-Za-z][A-Za-z &'.\-]*$/.test(t)) return null
  return t
}

// Tapping a receipt photo anywhere it appears opens it full screen: a receipt
// is a small, dim photo of thermal paper and reading it needs the whole screen.
function PhotoViewer({ path, onClose }: { path: string | null; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!path) {
      setUrl(null)
      return
    }
    let live = true
    void receiptUrl(path).then((u) => {
      if (live) setUrl(u)
    })
    return () => {
      live = false
    }
  }, [path])

  if (!path) return null
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(0,0,0,0.94)',
        display: 'grid',
        placeItems: 'center',
        padding: 12,
      }}
    >
      {url ? (
        <img src={url} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8 }} />
      ) : (
        <div style={{ color: '#fff', fontSize: 14 }}>Loading the photo…</div>
      )}
      <button
        className="btn"
        style={{
          position: 'absolute',
          top: 'calc(env(safe-area-inset-top, 0px) + 14px)',
          right: 14,
          width: 'auto',
          minHeight: 36,
          padding: '0 14px',
          background: 'rgba(255,255,255,0.16)',
          color: '#fff',
        }}
        onClick={onClose}
      >
        Close
      </button>
    </div>
  )
}

type BatchRow = {
  receipt: Receipt
  supplier: string
  amount: string
  date: string
  gst: string
  unread: string[]
  skipped: boolean
}

function centsFromInput(v: string): number | null {
  if (!v.trim()) return null
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  return Math.round(Math.abs(n) * 100)
}

export function Receipts() {
  const nav = useNavigate()
  const accounts = useData(listAccounts, [])
  const cats = useData(listCategories, [])
  const [tab, setTab] = useState<'to_sort' | 'filed'>('to_sort')
  const pile = useData(() => listReceipts('to_sort'), [])
  const filed = useData(() => listReceipts('filed'), [])

  const cameraRef = useRef<HTMLInputElement | null>(null)
  const uploadRef = useRef<HTMLInputElement | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const [review, setReview] = useState<Receipt | null>(null)
  const [photos, setPhotos] = useState<ReceiptPhoto[]>([])
  const [viewing, setViewing] = useState<string | null>(null)
  const extraRef = useRef<HTMLInputElement | null>(null)
  const [detail, setDetail] = useState<Receipt | null>(null)
  const [deleted, setDeleted] = useState<Receipt | null>(null)
  const undoTimer = useRef<number | null>(null)

  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso())
  const [description, setDescription] = useState('')
  const [supplier, setSupplier] = useState('')
  const [gst, setGst] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  // The fields the reader could not stand behind, so each one can say so itself
  // instead of one blanket "low confidence" for the whole sheet.
  const unread = new Set<string>(review?.read_fields?.unread ?? [])

  // A pile is read in one go and confirmed on one screen: no opening each docket.
  const [batch, setBatch] = useState<BatchRow[] | null>(null)
  const [batchAccount, setBatchAccount] = useState('')
  const [batchCategory, setBatchCategory] = useState('')
  const [filing, setFiling] = useState(false)
  const [batchDone, setBatchDone] = useState<string | null>(null)
  // Snapping a pile: the camera comes back for the next docket until he says done.
  const [capturing, setCapturing] = useState(false)
  const shotsRef = useRef<Receipt[]>([])
  const [shotCount, setShotCount] = useState(0)

  const openReview = (r: Receipt) => {
    setReview(r)
    setAmount(r.amount_cents != null ? (r.amount_cents / 100).toFixed(2) : '')
    // Blank rather than wrong: the date comes from the receipt, never from today.
    setDate(r.occurred_on ?? '')
    // Blank rather than wrong: a garbled supplier is worse in the description
    // than an empty field he fills in himself.
    setDescription('')
    setSupplier(r.supplier ?? '')
    setGst(r.gst_cents != null ? (r.gst_cents / 100).toFixed(2) : '')
    setCategoryId('')
    setAccountId(accounts.data?.[0]?.id ?? '')
    setNotes('')
    setErr(null)
    void listReceiptPhotos(r.id).then(setPhotos).catch(() => setPhotos([]))
  }

  const take = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setErr(null)
    const list = Array.from(files)
    let last: Receipt | null = null
    const created: Receipt[] = []
    let duplicates = 0
    for (let i = 0; i < list.length; i++) {
      const step = list.length > 1 ? `Adding ${i + 1} of ${list.length}` : 'Adding the receipt'
      setBusy(step)
      let row: Receipt | null = null
      try {
        // The same photo added twice is the same receipt: it is already in the
        // pile, so say so rather than making a second row of it.
        const hash = await photoHash(list[i])
        const already = await findReceiptByHash(hash)
        if (already) {
          duplicates += 1
          continue
        }
        row = await uploadReceipt(list[i])
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e))
        continue
      }
      // The photo is already safely in the pile. Reading it is a convenience:
      // if the read fails he types the details, and the receipt is not lost.
      setBusy('Reading it… the first one takes a moment')
      try {
        const { fields } = await readReceipt(list[i], (p) => setBusy(`Reading it… ${Math.round(p * 100)}%`))
        const patch = {
          read_fields: fields,
          supplier: fields.supplier ?? null,
          amount_cents: fields.amount_cents ?? null,
          gst_cents: fields.gst_cents ?? null,
          occurred_on: fields.occurred_on ?? null,
        }
        await updateReceipt(row.id, patch)
        last = { ...row, ...patch }
        created.push(last)
        shotsRef.current = [...shotsRef.current, last]
        setShotCount(shotsRef.current.length)
      } catch {
        setErr('That one could not be read. It is in the pile - open it and type the details.')
        last = { ...row }
        created.push(last)
        shotsRef.current = [...shotsRef.current, last]
        setShotCount(shotsRef.current.length)
      }
    }
    setBusy(null)
    await pile.reload()
    setTab('to_sort')
    if (created.length > 1) {
      openBatch(created)
    }
    if (duplicates > 0) {
      setErr(duplicates === 1 ? 'That photo is already in the pile.' : `${duplicates} of those photos were already in the pile.`)
    }
    if (list.length === 1 && last) openReview(last)
  }

  // A second photo of the same receipt: the wide shot keeps the shop and the
  // date, the close-up gives the total and the GST line a chance.
  const addPhoto = async (files: FileList | null) => {
    if (!files || !files.length || !review) return
    setSaving(true)
    setErr(null)
    setBusy('Adding the photo')
    try {
      const file = files[0]
      await addReceiptPhoto(review, file)
      const list = await listReceiptPhotos(review.id)
      setPhotos(list)
      setBusy(`Reading ${list.length} photos`)
      const blobs: Blob[] = []
      for (const ph of list) blobs.push(await receiptBlob(ph.storage_path))
      const { fields } = await readReceipts(blobs, (p) => setBusy(`Reading ${list.length} photos… ${Math.round(p * 100)}%`))
      const patch = {
        read_fields: fields,
        supplier: fields.supplier ?? null,
        amount_cents: fields.amount_cents ?? null,
        gst_cents: fields.gst_cents ?? null,
        occurred_on: fields.occurred_on ?? null,
      }
      await updateReceipt(review.id, patch)
      openReview({ ...review, ...patch })
      await pile.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
      setSaving(false)
    }
  }

  // Every receipt in the pile, on one screen, with only the fields the reader
  // could not stand behind asking for attention.
  const openBatch = (rows: Receipt[]) => {
    setBatch(rows.map((r) => ({
      receipt: r,
      supplier: r.supplier ?? '',
      amount: r.amount_cents != null ? (r.amount_cents / 100).toFixed(2) : '',
      date: r.occurred_on ?? '',
      gst: r.gst_cents != null ? (r.gst_cents / 100).toFixed(2) : '',
      unread: r.read_fields?.unread ?? [],
      skipped: false,
    })))
    setBatchAccount(accounts.data?.[0]?.id ?? '')
    setBatchCategory('')
    setBatchDone(null)
    setErr(null)
  }

  const patchBatch = (id: string, patch: Partial<BatchRow>) => {
    setBatch((rows) => (rows ? rows.map((r) => (r.receipt.id === id ? { ...r, ...patch } : r)) : rows))
  }

  const fileBatch = async () => {
    if (!batch) return
    if (!batchAccount) {
      setErr('Pick the account the money left.')
      return
    }
    const ready = batch.filter((r) => !r.skipped)
    const missing = ready.filter((r) => !centsFromInput(r.amount) || !r.date)
    if (missing.length) {
      setErr(`${missing.length === 1 ? 'One receipt is' : `${missing.length} receipts are`} missing an amount or a date. Fill those in, or skip them.`)
      return
    }
    setFiling(true)
    setErr(null)
    let filedCount = 0
    let failed = 0
    for (const row of ready) {
      try {
        await fileReceipt(row.receipt, {
          description: row.supplier.trim() || 'Receipt',
          amount_cents: centsFromInput(row.amount) as number,
          occurred_on: row.date,
          supplier: row.supplier.trim() || null,
          gst_cents: centsFromInput(row.gst),
          category_id: batchCategory ? Number(batchCategory) : null,
          account_id: batchAccount,
          notes: null,
        })
        filedCount += 1
      } catch {
        failed += 1
      }
    }
    const skipped = batch.filter((r) => r.skipped).length
    setFiling(false)
    await Promise.all([pile.reload(), filed.reload(), accounts.reload()])
    if (failed === 0) {
      setBatch(null)
      setBatchDone(`${filedCount} receipt${filedCount === 1 ? '' : 's'} filed${skipped ? `, ${skipped} left in the pile` : ''}.`)
    } else {
      setErr(`${filedCount} filed, ${failed} could not be filed and are still in the pile.`)
    }
  }

  const save = async () => {
    if (!review) return
    const cents = centsFromInput(amount)
    if (!cents) {
      setErr('An amount is needed before it can be filed.')
      return
    }
    if (!accountId) {
      setErr('Pick the account the money left.')
      return
    }
    if (!date) {
      setErr('Pick the date printed on the receipt.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await fileReceipt(review, {
        description: description.trim() || cleanSupplier(supplier) || 'Receipt',
        amount_cents: cents,
        occurred_on: date,
        supplier: supplier.trim() || null,
        gst_cents: centsFromInput(gst),
        category_id: categoryId ? Number(categoryId) : null,
        account_id: accountId,
        notes: notes.trim() || null,
      })
      setReview(null)
      await pile.reload()
      await filed.reload()
      await accounts.reload()
      setTab('filed')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  // Removing a receipt removes what it caused. If it was filed, the expense it
  // created is reversed in the same action - his rule: if a charge is reversed
  // it is reversed. Nothing is destroyed: the receipt is archived and the
  // expense is archived, and the undo bar puts both back.
  const remove = async (r: Receipt) => {
    try {
      if (r.transaction_id) await deleteTransaction(r.transaction_id)
      await updateReceipt(r.id, { status: 'archived' })
      setDetail(null)
      if (undoTimer.current) window.clearTimeout(undoTimer.current)
      setDeleted(r)
      undoTimer.current = window.setTimeout(() => setDeleted(null), 8000)
      await pile.reload()
      await filed.reload()
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  // A poor read is not the end of it: he can ask for another go at any time
  // from the check sheet, and the fields update with whatever it finds.
  const reread = async (r: Receipt) => {
    setSaving(true)
    setErr(null)
    try {
      const blob = await receiptBlob(r.storage_path)
      const { fields } = await readReceipt(blob, (p) => setBusy(`Reading it… ${Math.round(p * 100)}%`))
      const patch = {
        read_fields: fields,
        supplier: fields.supplier ?? null,
        amount_cents: fields.amount_cents ?? null,
        gst_cents: fields.gst_cents ?? null,
        occurred_on: fields.occurred_on ?? null,
      }
      await updateReceipt(r.id, patch)
      const merged = { ...r, ...patch }
      openReview(merged)
      await pile.reload()
    } catch {
      setErr('Could not read it again. Type the details in instead.')
    } finally {
      setBusy(null)
      setSaving(false)
    }
  }

  const undoDelete = async () => {
    if (!deleted) return
    if (undoTimer.current) window.clearTimeout(undoTimer.current)
    const r = deleted
    setDeleted(null)
    try {
      if (r.transaction_id) await restoreTransaction(r.transaction_id)
      await updateReceipt(r.id, { status: r.status === 'filed' ? 'filed' : 'to_sort' })
      await pile.reload()
      await filed.reload()
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  const fileNameFor = (r: Receipt) => {
    const day = r.occurred_on ?? r.captured_on
    const who = (r.supplier ?? 'receipt').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'receipt'
    const ext = (r.storage_path.split('.').pop() || 'jpg').toLowerCase()
    return `${day}-${who}.${ext}`
  }

  // Sending a receipt out: the iPhone share sheet takes it to Mail, WhatsApp or
  // Files with the photo attached. Saving a copy is the fallback for anything
  // that will not take a share.
  const sendReceipt = async (r: Receipt) => {
    setErr(null)
    try {
      setBusy('Getting the receipt ready')
      const blob = await receiptBlob(r.storage_path)
      const ext = (r.storage_path.split('.').pop() || 'jpg').toLowerCase()
      const file = new File([blob], fileNameFor(r), { type: blob.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg') })
      const canShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
      if (canShare && typeof navigator.share === 'function') {
        await navigator.share({ files: [file], title: fileNameFor(r) })
      } else {
        downloadBlob(blob, fileNameFor(r))
      }
    } catch (e) {
      // A cancelled share is not an error worth shouting about.
      const msg = e instanceof Error ? e.message : String(e)
      if (!/abort|cancel/i.test(msg)) setErr(msg)
    } finally {
      setBusy(null)
    }
  }

  const rows = tab === 'to_sort' ? pile.data ?? [] : filed.data ?? []
  const loading = tab === 'to_sort' ? pile.loading : filed.loading

  return (
    <>
      <Screen onRefresh={() => void (tab === 'to_sort' ? pile.reload() : filed.reload())}>
        <Nav title="Receipts" back={() => nav('/finance')} />
        <div className="screen-inner">
          <div className="large-title">Receipts</div>
          <p className="subtitle">Snap it now, sort it later. Nothing reaches the books until you confirm it.</p>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => {
              const files = e.target.files
              e.target.value = ''
              void take(files).then(() => {
                if (!capturing) return
                // One docket down, straight back to the camera for the next.
                window.setTimeout(() => cameraRef.current?.click(), 250)
              })
            }}
          />
          <input
            ref={uploadRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              void take(e.target.files)
              e.target.value = ''
            }}
          />

          {/* Two equal columns rather than a flex row: the buttons carry
              width:100%, and letting flex shrink them made the second row ride
              up over the first card on a phone. */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, padding: '4px 0 0' }}>
            <button
              className="btn primary"
              style={{ minWidth: 0 }}
              onClick={() => {
                shotsRef.current = []
                setShotCount(0)
                setCapturing(true)
                setBatchDone(null)
                cameraRef.current?.click()
              }}
            >
              Snap a pile
            </button>
            <button className="btn" style={{ minWidth: 0 }} onClick={() => uploadRef.current?.click()}>
              Upload
            </button>
          </div>
          {capturing && (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, padding: '10px 0 0' }}>
              <button className="btn" style={{ minWidth: 0 }} onClick={() => cameraRef.current?.click()}>
                Another one
              </button>
              <button
                className="btn"
                style={{ minWidth: 0 }}
                onClick={() => {
                  setCapturing(false)
                  const done = shotsRef.current
                  if (done.length > 1) openBatch(done)
                  else if (done.length === 1) openReview(done[0])
                }}
              >
                Done - review {shotCount}
              </button>
            </div>
          )}
          {batchDone && <p className="hint" style={{ padding: '10px 4px 0', color: 'var(--green)' }}>{batchDone}</p>}
          {busy && <p className="hint" style={{ padding: '10px 4px 0' }}>{busy}…</p>}
          {err && <div className="form-error" style={{ margin: '10px 4px 0' }}>{err}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, padding: '14px 0 0' }}>
            <button
              className={tab === 'to_sort' ? 'btn primary' : 'btn'}
              style={{ minHeight: 34, fontSize: 15, minWidth: 0 }}
              onClick={() => setTab('to_sort')}
            >
              To sort{pile.data?.length ? ` (${pile.data.length})` : ''}
            </button>
            <button
              className={tab === 'filed' ? 'btn primary' : 'btn'}
              style={{ minHeight: 34, fontSize: 15, minWidth: 0 }}
              onClick={() => setTab('filed')}
            >
              Filed{filed.data?.length ? ` (${filed.data.length})` : ''}
            </button>
          </div>

          <div style={{ height: 12 }} />

          {loading && !rows.length && <Loading />}
          {!loading && rows.length === 0 && (
            <Group>
              <Row
                label={tab === 'to_sort' ? 'Nothing waiting' : 'Nothing filed yet'}
                sub={tab === 'to_sort' ? 'Take a photo of a receipt and it lands here' : 'Confirmed receipts show up here'}
              />
            </Group>
          )}
          {rows.length > 0 && (
            <Group>
              {rows.map((r) => (
                <SwipeRow key={r.id} onDelete={() => void remove(r)}>
                  {/* The photo and the row are separate buttons: tapping the
                      photo shows the photo, tapping the rest opens the check
                      sheet. Nesting one inside the other made both do the same
                      thing. */}
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 14px' }}>
                    <button
                      onClick={() => setViewing(r.storage_path)}
                      aria-label="View the receipt photo"
                      style={{ padding: 0, border: 0, background: 'none', flex: '0 0 auto', lineHeight: 0 }}
                    >
                      <Thumb path={r.storage_path} />
                    </button>
                    <button
                      onClick={() => (tab === 'to_sort' ? openReview(r) : setDetail(r))}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        gap: 12,
                        alignItems: 'center',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        color: 'inherit',
                        font: 'inherit',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.supplier || (r.read_fields ? 'Receipt' : 'Couldn\'t read this')}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--text-3)' }}>
                          {r.occurred_on ? formatDay(r.occurred_on) : 'No date read - tap to type it in'}
                          {r.status === 'to_sort' ? ' · waiting' : ''}
                        </div>
                      </div>
                      <div style={{ fontWeight: 600 }}>{r.amount_cents != null ? money(r.amount_cents) : '—'}</div>
                    </button>
                  </div>
                </SwipeRow>
              ))}
            </Group>
          )}

          <div style={{ padding: '14px 0 0' }}>
            <Group>
              <Row label="Tax drawer" sub="Filed receipts by financial year, with a zip and CSV export" onClick={() => nav('/finance/receipts/tax')} />
            </Group>
          </div>

          <p className="hint" style={{ padding: '14px 4px 0' }}>
            A forwarded receipt is saved to Files first, then uploaded here. Swipe a row to remove it.
          </p>
        </div>
      </Screen>

      {/* One screen for the whole pile. */}
      <Sheet
        open={!!batch}
        onClose={() => setBatch(null)}
        title={`${batch?.length ?? 0} receipts`}
        sub="Check the ones that need it, then file the lot."
      >
        {batch && (
          <>
            {(batch ?? []).map((row) => (
              <div key={row.receipt.id} style={{ borderTop: '1px solid var(--line)', padding: '10px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px' }}>
                  <span style={{ fontWeight: 600 }}>
                    {row.supplier || (row.unread.length ? 'Not read' : 'Receipt')}
                  </span>
                  <button
                    className="btn ghost"
                    style={{ width: 'auto', minHeight: 30, fontSize: 13 }}
                    onClick={() => patchBatch(row.receipt.id, { skipped: !row.skipped })}
                  >
                    {row.skipped ? 'Include' : 'Skip'}
                  </button>
                </div>
                {!row.skipped && (
                  <>
                    <TextField
                      label={row.unread.includes('amount') ? 'Amount - not read, type it in' : 'Amount'}
                      value={row.amount}
                      onChange={(v) => patchBatch(row.receipt.id, { amount: v })}
                      inputMode="decimal"
                    />
                    <TextField
                      label={row.unread.includes('date') ? 'Date - not read, pick it' : 'Date'}
                      value={row.date}
                      onChange={(v) => patchBatch(row.receipt.id, { date: v })}
                      type="date"
                    />
                    <TextField
                      label={row.unread.includes('supplier') ? 'Supplier - not read, type it in' : 'Supplier'}
                      value={row.supplier}
                      onChange={(v) => patchBatch(row.receipt.id, { supplier: v })}
                    />
                    <TextField
                      label={row.unread.includes('gst') ? 'GST - not read, check the docket' : 'GST'}
                      value={row.gst}
                      onChange={(v) => patchBatch(row.receipt.id, { gst: v })}
                      inputMode="decimal"
                    />
                  </>
                )}
              </div>
            ))}
            <div style={{ padding: '10px 0 0' }}>
              <SelectField
                label="Account for all of them"
                value={batchAccount}
                onChange={setBatchAccount}
                options={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
              />
              <SelectField
                label="Category for all of them"
                value={batchCategory}
                onChange={setBatchCategory}
                options={[{ value: '', label: 'None' }, ...(cats.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))]}
              />
            </div>
            {err && <div className="form-error" style={{ margin: '0 16px' }}>{err}</div>}
            <div style={{ padding: '14px 16px 0' }}>
              <button className="btn primary" disabled={filing} onClick={() => void fileBatch()}>
                {filing ? 'Filing…' : `File ${batch.filter((r) => !r.skipped).length}`}
              </button>
            </div>
          </>
        )}
      </Sheet>

      <FormSheet
        open={!!review}
        onClose={() => setReview(null)}
        title="Check it and file it"
        onSave={save}
        saving={saving}
        error={err}
        saveLabel="File as expense"
      >
        {review && (
          <div style={{ padding: '0 16px 12px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', width: 130 }}>
              {(photos.length ? photos : [{ id: 'first', receipt_id: review.id, storage_path: review.storage_path, position: 0, mime_type: null }]).map((ph) => (
                <Thumb
                  key={ph.id}
                  path={ph.storage_path}
                  size={photos.length > 1 ? 60 : 120}
                  onOpen={() => setViewing(ph.storage_path)}
                />
              ))}
            </div>
            <div className="hint" style={{ flex: 1 }}>
              {review.read_fields
                ? review.read_fields.reader !== READER_ID
                  ? 'These fields were read by an earlier version of the reader. Tap Read the photo again, or add a closer photo, to redo them.'
                  : !review.amount_cents && !review.supplier && !review.occurred_on
                    ? "Couldn't read this one. Add a closer photo of the same receipt, or type the details in - the photo is safely attached either way."
                    : `Read from ${photos.length > 1 ? `${photos.length} photos` : 'the photo'} (${review.read_fields.confidence ?? 'low'} confidence). Check the amount and the date against the receipt before filing.`
                : 'Not read from the photo. Type the details in.'}
            </div>
          </div>
        )}
        {review && (
          <div style={{ padding: '0 16px 10px' }}>
            <input
              ref={extraRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={(e) => {
                void addPhoto(e.target.files)
                e.target.value = ''
              }}
            />
            <button
              className="btn"
              style={{ minHeight: 34, fontSize: 15 }}
              disabled={saving}
              onClick={() => extraRef.current?.click()}
            >
              {saving ? 'Reading…' : 'Add a closer photo of the same receipt'}
            </button>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn" style={{ minHeight: 34, fontSize: 15 }} disabled={saving} onClick={() => void sendReceipt(review)}>
                Send it
              </button>
              <button
                className="btn"
                style={{ minHeight: 34, fontSize: 15 }}
                disabled={saving}
                onClick={async () => {
                  try {
                    const blob = await receiptBlob(review.storage_path)
                    downloadBlob(blob, fileNameFor(review))
                  } catch (e) {
                    setErr(e instanceof Error ? e.message : String(e))
                  }
                }}
              >
                Save a copy
              </button>
            </div>
          </div>
        )}
        {review && (
          <div style={{ padding: '0 16px 10px' }}>
            <button className="btn" style={{ minHeight: 34, fontSize: 15 }} disabled={saving} onClick={() => void reread(review)}>
              {saving ? 'Reading…' : 'Read the photo again'}
            </button>
          </div>
        )}
        <TextField label={unread.has('amount') ? 'Amount (AUD) - not read, type it in' : 'Amount (AUD)'} value={amount} onChange={setAmount} inputMode="decimal" />
        <TextField label={unread.has('date') ? 'Date on the receipt - not read, pick it' : 'Date on the receipt'} value={date} onChange={setDate} type="date" />
        <TextField label={unread.has('supplier') ? 'Supplier - not read, type it in' : 'Supplier'} value={supplier} onChange={setSupplier} placeholder="The shop's name" />
        <TextField label={unread.has('gst') ? 'GST included (AUD) - not read, check the docket' : 'GST included (AUD)'} value={gst} onChange={setGst} inputMode="decimal" />
        {gstLooksHigh(centsFromInput(gst), centsFromInput(amount)) && (
          <div className="hint" style={{ padding: '0 16px 8px' }}>
            The GST reads higher than a tenth of the total, which a receipt cannot be. Check it against the receipt.
          </div>
        )}
        <TextField label="Description" value={description} onChange={setDescription} placeholder="What was it for" />
        <SelectField
          label="Account"
          value={accountId}
          onChange={setAccountId}
          options={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
        />
        <SelectField
          label="Category"
          value={categoryId}
          onChange={setCategoryId}
          options={[{ value: '', label: 'No category' }, ...(cats.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))]}
        />
        <TextField label="Notes" value={notes} onChange={setNotes} />
      </FormSheet>

      <Sheet
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.supplier ?? 'Receipt'}
        sub={detail ? `${formatDay(detail.occurred_on ?? detail.captured_on)} · ${detail.amount_cents != null ? money(detail.amount_cents) : '—'}` : undefined}
      >
        {detail && (
          <>
            <div style={{ padding: '0 16px 12px' }}>
              <Thumb path={detail.storage_path} size={200} onOpen={() => setViewing(detail.storage_path)} />
            </div>
            <div className="group" style={{ margin: '0 16px' }}>
              <Row label="GST" value={detail.gst_cents != null ? money(detail.gst_cents) : '—'} />
              <Row label="Notes" value={detail.notes ?? '—'} />
            </div>
            <div style={{ padding: '16px 16px 0', display: 'flex', gap: 8 }}>
              <button className="btn primary" disabled={!!busy} onClick={() => void sendReceipt(detail)}>
                Send it
              </button>
              <button
                className="btn"
                disabled={!!busy}
                onClick={async () => {
                  try {
                    const blob = await receiptBlob(detail.storage_path)
                    downloadBlob(blob, fileNameFor(detail))
                  } catch (e) {
                    setErr(e instanceof Error ? e.message : String(e))
                  }
                }}
              >
                Save a copy
              </button>
            </div>
            <div style={{ padding: '10px 16px 0' }}>
              <button className="btn danger" onClick={() => void remove(detail)}>
                {detail.transaction_id ? 'Remove this receipt and reverse the expense' : 'Remove this receipt'}
              </button>
              {detail.transaction_id && (
                <p className="hint" style={{ padding: '8px 0 0' }}>
                  The expense it created comes off the books with it. You get a few seconds to undo, and the books go back to
                  how they were.
                </p>
              )}
            </div>
          </>
        )}
      </Sheet>

      <PhotoViewer path={viewing} onClose={() => setViewing(null)} />
      {deleted && <UndoBar message="Receipt removed" onUndo={() => void undoDelete()} />}
    </>
  )
}
