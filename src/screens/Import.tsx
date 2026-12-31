import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAccounts, saveTransaction, todayIso, useData } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Group, Loading, Nav, Row, Screen, SectionTitle, SelectField } from '../components/ui'

type Parsed = { date: string; amountCents: number; description: string; direction: 'in' | 'out'; duplicate: boolean }

function parseCbaDate(raw: string): string {
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (m) {
    const [, d, mo, y] = m
    const year = y.length === 2 ? `20${y}` : y
    return `${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return todayIso()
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
      const lines = raw.trim().split(/\r?\n/)
      const header = lines[0].toLowerCase()
      const hasHeader = header.includes('date') || header.includes('amount')
      const body = hasHeader ? lines.slice(1) : lines
      const { data: existing } = await supabase.from('transactions').select('occurred_on, amount_cents, description')
      const seen = new Set((existing ?? []).map((t) => `${t.occurred_on}|${t.amount_cents}|${String(t.description).toLowerCase()}`))

      const parsed: Parsed[] = []
      for (const line of body) {
        const cells = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim())
        if (cells.length < 3) continue
        const date = parseCbaDate(cells[0])
        const amount = Number(cells[1].replace(/[^0-9.-]/g, ''))
        if (Number.isNaN(amount) || amount === 0) continue
        const description = cells[2]
        const cents = Math.round(Math.abs(amount) * 100)
        const direction: 'in' | 'out' = amount > 0 ? 'in' : 'out'
        parsed.push({ date, amountCents: cents, description, direction, duplicate: seen.has(`${date}|${cents}|${description.toLowerCase()}`) })
      }
      setRows(parsed)
      if (!parsed.length) setErr('No transactions found in that CSV. Commonwealth Bank exports usually have Date, Amount, Description.')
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
      <Nav title="Import" back={() => nav('/reports')} />
      <div className="screen-inner">
        <div className="large-title">Bank import</div>
        <p className="subtitle">Paste a Commonwealth Bank CSV export. Duplicates are caught before anything is saved.</p>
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
            placeholder={'Date,Amount,Description,Balance\n31/12/2026,-350.00,HOIST FREIGHT,1250.00'}
            rows={6}
            style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text)', fontSize: 13, fontFamily: 'ui-monospace, monospace' }}
          />
        </div>
        <div style={{ padding: '12px 0 0', display: 'grid', gap: 10 }}>
          <button className="btn" onClick={() => void parse()} disabled={busy}>{busy ? 'Checking…' : 'Check the rows'}</button>
        </div>

        {rows && (
          <>
            <SectionTitle>{rows.length} rows, {rows.filter((r) => r.duplicate).length} already recorded</SectionTitle>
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
