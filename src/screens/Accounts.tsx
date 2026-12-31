import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listAccounts, useData, type Account } from '../lib/api'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SelectField, TextField } from '../components/ui'

export function Accounts() {
  const nav = useNavigate()
  const { data, loading, error, reload } = useData(listAccounts, [])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [name, setName] = useState('')
  const [institution, setInstitution] = useState('')
  const [kind, setKind] = useState('bank')
  const [opening, setOpening] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const total = (data ?? []).filter((a) => !a.archived).reduce((s, a) => s + Number(a.balance_cents), 0)

  const startAdd = () => {
    setEditing(null)
    setName('')
    setInstitution('')
    setKind('bank')
    setOpening('')
    setErr(null)
    setOpen(true)
  }

  const startEdit = (a: Account) => {
    setEditing(a)
    setName(a.name)
    setInstitution(a.institution ?? '')
    setKind(a.kind)
    setOpening((a.opening_balance_cents / 100).toFixed(2))
    setErr(null)
    setOpen(true)
  }

  const save = async () => {
    if (!name.trim()) {
      setErr('Give the account a name.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      const { supabase } = await import('../lib/supabase')
      const payload = {
        name: name.trim(),
        institution: institution.trim() || null,
        kind,
        opening_balance_cents: Math.round(Number(opening || '0') * 100),
      }
      const res = editing
        ? await supabase.from('bank_accounts').update(payload).eq('id', editing.id)
        : await supabase.from('bank_accounts').insert(payload)
      if (res.error) throw new Error(res.error.message)
      setOpen(false)
      await reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Screen onRefresh={() => void reload()}>
        <Nav title="Accounts" back={() => nav('/finance')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={startAdd}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Accounts</div>
          <p className="subtitle">Total {money(total)}</p>
          {error && <div className="form-error">{error}</div>}
          {loading && !data && <Loading />}
          {data && data.length === 0 && (
            <Group>
              <Row label="No accounts yet" sub="Add the business bank account and any cash tin to start tracking balances" onClick={startAdd} />
            </Group>
          )}
          {data && data.length > 0 && (
            <Group>
              {data.map((a) => (
                <Row
                  key={a.id}
                  label={a.name}
                  sub={[a.institution, a.archived ? 'Archived' : null].filter(Boolean).join(' · ') || 'Bank account'}
                  value={money(Number(a.balance_cents))}
                  strong
                  onClick={() => startEdit(a)}
                />
              ))}
            </Group>
          )}
        </div>
      </Screen>

      <FormSheet
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit account' : 'New account'}
        onSave={save}
        saving={saving}
        error={err}
      >
        <TextField label="Name" value={name} onChange={setName} placeholder="Commonwealth Bank" />
        <TextField label="Institution" value={institution} onChange={setInstitution} placeholder="CommBank" />
        <SelectField
          label="Type"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'bank', label: 'Bank account' },
            { value: 'cash', label: 'Cash' },
            { value: 'other', label: 'Other' },
          ]}
        />
        <TextField label="Opening balance (AUD)" value={opening} onChange={setOpening} inputMode="decimal" placeholder="0.00" />
      </FormSheet>
    </>
  )
}
