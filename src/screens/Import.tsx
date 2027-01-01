import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAccounts, saveTransaction, useData } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Group, Loading, Nav, Row, Screen, SectionTitle, SelectField } from '../components/ui'

type Parsed = { date: string; amountCents: number; description: string; direction: 'in' | 'out'; duplicate: boolean }

// Reading a bank export.
//
// Every bank lays its CSV out a little differently, so nothing here is tied to
// one of them. The header row decides which column is which when there is one;
// without a header it reads the two orders banks actually use (date, amount,
// description or date, description, amount). Amounts can be one signed column
// or a debit column and a credit column. Anything it cannot read is counted and
// reported rather than guessed at.

type Columns = {
  date: number
  description: number
  amount: number | null
  debit: number | null
  credit: number | null
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { cells.push(cell); cell = '' }
    else cell += ch
  }
  cells.push(cell)
  return cells.map((c) => c.trim())
}

/** A number out of a money cell, or null. Handles $, thousands commas and (123.45). */
function readAmount(raw: string): number | null {
  let s = raw.trim()
  if (!s) return null
  let negative = false
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1) }
  s = s.replace(/[^0-9.,-]/g, '')
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '')
  else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '')
  else s = s.replace(/,/g, '.')
  const n = Number(s)
  if (!Number.isFinite(n) || n === 0) return null
  return negative ? -Math.abs(n) : n
}

/** dd/mm/yyyy, dd/mm/yy or yyyy-mm-dd, and nothing else. */
function readDate(raw: string): string | null {
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function findColumn(header: string[], names: string[]): number {
  for (const name of names) {
    const i = header.findIndex((h) => h.toLowerCase().includes(name))
    if (i >= 0) return i
  }
  return -1
}

function readColumns(header: string[]): Columns | null {
  const date = findColumn(header, ['date', 'posted', 'transaction date'])
  const description = findColumn(header, ['description', 'details', 'narrative', 'memo', 'reference', 'payee'])
  const amount = findColumn(header, ['amount'])
  const debit = findColumn(header, ['debit', 'withdrawal', 'money out'])
  const credit = findColumn(header, ['credit', 'deposit', 'money in'])
  if (date < 0 || description < 0) return null
  if (amount < 0 && debit < 0 && credit < 0) return null
  return {
    date,
    description,
    amount: amount >= 0 ? amount : null,
    debit: debit >= 0 ? debit : null,
    credit: credit >= 0 ? credit : null,
  }
}

export function Import() {
  const nav = useNavigate()
  const accounts = useData(listAccounts, [])
  const [accountId, setAccountId] = useState('')
  const [raw, setRaw] = useState('')
  const [rows, setRows] = useState<Parsed[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [unread, setUnread] = useState(0)

  const parse = async () => {
    setErr(null)
    setDone(null)
    const account = accountId || accounts.data?.[0]?.id || ''
    if (!account) {
      setErr('Add a bank account first.')
      return
    }
    if (!raw.trim()) {
      setErr('Paste the bank CSV first.')
      return
    }
    setBusy(true)
    try {
      const lines = raw.trim().split(/\r?\n/).filter((l) => l.trim() !== '')
      const first = splitCsvLine(lines[0])
      const looksLikeHeader = first.some((c) => /date|amount|description|details|debit|credit|balance/i.test(c)) &&
        readAmount(first[1] ?? '') === null
      let columns: Columns
      let body: string[][]
      if (looksLikeHeader) {
        const fromHeader = readColumns(first)
        if (!fromHeader) {
          setErr('That header does not name a date, an amount (or debit and credit) and a description, so the rows cannot be read.')
          setRows(null)
          return
        }
        columns = fromHeader
        body = lines.slice(1).map(splitCsvLine)
      } else {
        // No header: date first, then whichever of the next two cells is the amount.
        const amountSecond = readAmount(first[1] ?? '') !== null
        columns = {
          date: 0,
          description: amountSecond ? 2 : 1,
          amount: amountSecond ? 1 : 2,
          debit: null,
          credit: null,
        }
        body = lines.map(splitCsvLine)
      }

      const { data: existing } = await supabase.from('transactions').select('occurred_on, amount_cents, description')
      const seen = new Set((existing ?? []).map((t) => `${t.occurred_on}|${t.amount_cents}|${String(t.description).toLowerCase()}`))

      const parsed: Parsed[] = []
      let unread = 0
      for (const cells of body) {
        if (cells.length <= Math.max(columns.date, columns.description)) { unread++; continue }
        const date = readDate(cells[columns.date] ?? '')
        const description = (cells[columns.description] ?? '').trim()
        let signed: number | null = null
        if (columns.amount !== null) signed = readAmount(cells[columns.amount] ?? '')
        else {
          const debit = readAmount(cells[columns.debit ?? -1] ?? '')
          const credit = readAmount(cells[columns.credit ?? -1] ?? '')
          if (debit !== null) signed = -Math.abs(debit)
          else if (credit !== null) signed = Math.abs(credit)
        }
        if (!date || signed === null) { unread++; continue }
        const cents = Math.round(Math.abs(signed) * 100)
        const direction: 'in' | 'out' = signed > 0 ? 'in' : 'out'
        parsed.push({
          date,
          amountCents: cents,
          description: description || '(no description)',
          direction,
          duplicate: seen.has(`${date}|${cents}|${description.toLowerCase()}`),
        })
      }
      setRows(parsed)
      setUnread(unread)
      if (!parsed.length) {
        setErr('No rows could be read. Each row needs a date (dd/mm/yyyy or yyyy-mm-dd), an amount, and a description.')
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const commit = async () => {
    const account = accountId || accounts.data?.[0]?.id || ''
    if (!rows) return
    setBusy(true)
    setErr(null)
    try {
      const fresh = rows.filter((r) => !r.duplicate)
      for (const r of fresh) {
        await saveTransaction({
          account_id: account,
          occurred_on: r.date,
          description: r.description,
          amount_cents: r.amountCents,
          direction: r.direction,
          kind: r.direction === 'in' ? 'income' : 'expense',
        })
      }
      setDone(`Imported ${fresh.length} transactions. ${rows.length - fresh.length} skipped as duplicates.`)
      setRows(null)
      setUnread(0)
      setRaw('')
      await accounts.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <Nav back={() => nav('/reports')} />
      <div className="screen-inner">
        <div className="large-title">Bank import</div>
        <p className="subtitle">Paste your bank's CSV export - any bank. Duplicates are caught before anything is saved.</p>
        {accounts.loading && !accounts.data && <Loading />}
        {err && <div className="form-error">{err}</div>}
        {done && <div className="hint" style={{ color: 'var(--green)' }}>{done}</div>}

        <Group>
          <SelectField
            label="Into account"
            value={accountId || accounts.data?.[0]?.id || ''}
            onChange={setAccountId}
            options={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))}
          />
        </Group>

        <SectionTitle>CSV</SectionTitle>
        <div className="group" style={{ padding: 12 }}>
          <textarea
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder={'Date,Description,Amount,Balance\n31/12/2026,HOIST FREIGHT,-350.00,1250.00'}
            rows={6}
            style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text)', fontSize: 13, fontFamily: 'ui-monospace, monospace' }}
          />
        </div>
        <div style={{ padding: '12px 0 0', display: 'grid', gap: 10 }}>
          <button className="btn" onClick={() => void parse()} disabled={busy}>{busy ? 'Checking…' : 'Check the rows'}</button>
        </div>

        {rows && (
          <>
            <SectionTitle>
              {rows.length} row{rows.length === 1 ? '' : 's'}, {rows.filter((r) => r.duplicate).length} already recorded
            </SectionTitle>
            {unread > 0 && (
              <div className="hint" style={{ color: 'var(--amber)' }}>
                {unread} row{unread === 1 ? '' : 's'} could not be read and will not be imported - no date, or no amount.
              </div>
            )}
            <Group>
              {rows.slice(0, 40).map((r, i) => (
                <Row
                  key={`${r.date}-${i}`}
                  label={r.description}
                  sub={`${r.date}${r.duplicate ? ' · already recorded' : ''}`}
                  value={`${r.direction === 'in' ? '+' : '−'}$${(r.amountCents / 100).toFixed(2)}`}
                  tag={r.duplicate ? 'skip' : undefined}
                />
              ))}
            </Group>
            <div style={{ padding: '16px 0 0' }}>
              <button className="btn primary" onClick={() => void commit()} disabled={busy}>
                {busy ? 'Saving…' : `Import ${rows.filter((r) => !r.duplicate).length} rows`}
              </button>
            </div>
          </>
        )}
      </div>
    </Screen>
  )
}
