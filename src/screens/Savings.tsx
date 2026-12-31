import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { allocateToGoal, listSavings, saveGoal, useData, type SavingsGoal } from '../lib/api'
import { money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Progress, Row, Screen, Sheet, TextField } from '../components/ui'

export function Savings() {
  const nav = useNavigate()
  const { data, loading, error, reload } = useData(listSavings, [])
  const [open, setOpen] = useState(false)
  const [allocating, setAllocating] = useState<SavingsGoal | null>(null)
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const totalAllocated = (data ?? []).reduce((s, g) => s + Number(g.allocated_cents), 0)

  const saveGoalForm = async () => {
    if (!name.trim()) {
      setErr('Give the goal a name.')
      return
    }
    setSaving(true)
    setErr(null)
    try {
      await saveGoal({ name: name.trim(), target_cents: Math.round(Number(target || '0') * 100) })
      setOpen(false)
      await reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const allocate = async () => {
    if (!allocating || !amount) return
    setSaving(true)
    setErr(null)
    try {
      await allocateToGoal(allocating.id, Math.round(Number(amount) * 100))
      setAllocating(null)
      setAmount('')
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
        <Nav title="Savings" back={() => nav('/finance')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Savings</div>
          <p className="subtitle">{money(totalAllocated)} allocated across goals</p>
          {error && <div className="form-error">{error}</div>}
          {loading && !data && <Loading />}
          {data && data.length === 0 && (
            <Group><Row label="No goals yet" sub="New workshop, equipment, emergency fund" onClick={() => setOpen(true)} /></Group>
          )}
          {data && data.length > 0 && (
            <Group>
              {data.map((g) => (
                <div key={g.id} className="row" style={{ display: 'block' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div className="row-main">
                      <div className="row-label">{g.name}</div>
                      <div className="row-sub">{money(Number(g.allocated_cents))} of {money(Number(g.target_cents))}</div>
                    </div>
                    <button className="btn" style={{ width: 'auto', minHeight: 34, padding: '0 14px', fontSize: 14 }} onClick={() => { setAllocating(g); setAmount(''); setErr(null) }}>
                      Allocate
                    </button>
                  </div>
                  <div style={{ marginTop: 10 }}>
                    <Progress value={Number(g.allocated_cents)} max={Number(g.target_cents)} />
                  </div>
                </div>
              ))}
            </Group>
          )}
          <p className="hint">Allocations are earmarks, not bank transfers. The money stays in the account until someone moves it.</p>
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="Savings goal" onSave={saveGoalForm} saving={saving} error={err}>
        <TextField label="Name" value={name} onChange={setName} placeholder="New hoist" />
        <TextField label="Target (AUD)" value={target} onChange={setTarget} inputMode="decimal" placeholder="0.00" />
      </FormSheet>

      <Sheet open={!!allocating} onClose={() => setAllocating(null)} title={allocating?.name} sub="Earmark money towards this goal">
        <div className="group" style={{ margin: '0 16px' }}>
          <TextField label="Amount (AUD)" value={amount} onChange={setAmount} inputMode="decimal" placeholder="0.00" />
        </div>
        {err && <div className="form-error">{err}</div>}
        <div style={{ padding: '16px 16px 0' }}>
          <button className="btn primary" onClick={() => void allocate()} disabled={saving}>Allocate</button>
        </div>
      </Sheet>
    </>
  )
}
