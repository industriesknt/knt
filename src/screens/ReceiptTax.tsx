import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAccounts, listCategories, useData } from '../lib/api'
import { money } from '../lib/format'
import { downloadBlob, makeZip, toCsv, type CsvRow, type ZipEntry } from '../lib/export'
import { groupByFinancialYear, listFiledReceipts, receiptBlob, type FyGroup } from '../lib/receipts'
import { Empty, Group, Loading, Nav, Row, Screen, SectionTitle } from '../components/ui'

function money2(cents: number): string {
  return (cents / 100).toFixed(2)
}

export function ReceiptTax() {
  const nav = useNavigate()
  const filed = useData(listFiledReceipts, [])
  const cats = useData(listCategories, [])
  const accounts = useData(listAccounts, [])
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const groups = groupByFinancialYear(filed.data ?? [])

  const categoryName = (id: number | null) => (id == null ? '' : cats.data?.find((c) => c.id === id)?.name ?? '')
  const accountName = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? ''

  const exportYear = async (g: FyGroup) => {
    setErr(null)
    setDone(null)
    setBusy('Packing the year')
    try {
      const header: CsvRow = ['Date', 'Supplier', 'Description', 'Amount', 'GST', 'Category', 'Account', 'Receipt file']
      const rows: CsvRow[] = []
      const photos: ZipEntry[] = []

      for (let i = 0; i < g.receipts.length; i++) {
        const r = g.receipts[i]
        const t = r.transactions
        const day = r.occurred_on ?? r.captured_on
        const supplier = t?.supplier ?? r.supplier ?? ''
        const ext = (r.storage_path.split('.').pop() || 'jpg').toLowerCase()
        const safe = `${day}-${(supplier || 'receipt').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'receipt'}-${r.id.slice(0, 6)}.${ext}`
        rows.push([
          day,
          supplier,
          t?.description ?? '',
          money2(r.amount_cents ?? t?.amount_cents ?? 0),
          r.gst_cents != null ? money2(r.gst_cents) : '',
          categoryName(t?.category_id ?? null),
          accountName(t?.account_id ?? ''),
          `photos/${safe}`,
        ])
        setBusy(`Packing photo ${i + 1} of ${g.receipts.length}`)
        try {
          const blob = await receiptBlob(r.storage_path)
          photos.push({ name: `photos/${safe}`, bytes: new Uint8Array(await blob.arrayBuffer()) })
        } catch {
          // A photo that will not download must not stop the year exporting;
          // the CSV row still records the expense and the missing file name.
        }
      }

      const csv = toCsv(header, rows)
      const entries: ZipEntry[] = [
        { name: 'expenses.csv', bytes: new TextEncoder().encode(csv) },
        ...photos,
      ]
      const zip = makeZip(entries)
      downloadBlob(zip, `KNT-receipts-${g.fy}.zip`)
      setDone(`${g.fy}: ${g.count} receipt${g.count === 1 ? '' : 's'} and expenses.csv packed`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void filed.reload()}>
        <Nav title="Tax drawer" back={() => nav('/finance/receipts')} />
        <div className="screen-inner">
          <div className="large-title">Tax drawer</div>
          <p className="subtitle">Every filed receipt, filed by financial year. 1 July to 30 June.</p>

          {filed.error && <div className="form-error">{filed.error}</div>}
          {filed.loading && !filed.data && <Loading />}
          {busy && <p className="hint" style={{ padding: '8px 4px 0' }}>{busy}…</p>}
          {err && <div className="form-error" style={{ margin: '8px 4px 0' }}>{err}</div>}
          {done && <p className="hint" style={{ padding: '8px 4px 0' }}>{done}</p>}

          {filed.data && groups.length === 0 && (
            <Group>
              <Row label="Nothing filed yet" sub="Confirm a receipt and it lands in its financial year" />
            </Group>
          )}

          {groups.map((g) => (
            <div key={g.fy}>
              <SectionTitle>{g.fy}</SectionTitle>
              <Group>
                <Row label="Receipts" value={String(g.count)} />
                <Row label="Total" value={money(g.total_cents)} strong />
                <Row label="GST included" value={money(g.gst_cents)} />
                <Row
                  label={`Export ${g.fy}`}
                  sub="Zip of the receipts and a CSV of the expenses"
                  onClick={() => void exportYear(g)}
                />
              </Group>
            </div>
          ))}

          <p className="hint" style={{ padding: '14px 4px 0' }}>
            The zip holds expenses.csv (date, supplier, description, amount, GST, category, account) and a photos folder
            with every receipt image. Nothing leaves your phone to build it.
          </p>
        </div>
      </Screen>
      {!filed.data?.length && !filed.loading && <Empty title="" />}
    </>
  )
}
