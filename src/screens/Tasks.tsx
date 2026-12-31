import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addTask, listApprovals, listTasks, setTaskDone, useData } from '../lib/tasks'
import { listMembers } from '../lib/api'
import { formatDay, money } from '../lib/format'
import { FormSheet, Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, TextField } from '../components/ui'

export function Tasks() {
  const nav = useNavigate()
  const [showDone, setShowDone] = useState(false)
  const tasks = useData(() => listTasks(showDone), [showDone])
  const approvals = useData(listApprovals, [])
  const members = useData(listMembers, [])
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState('normal')
  const [due, setDue] = useState('')
  const [assignee, setAssignee] = useState('')
  const [recurrence, setRecurrence] = useState('none')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const save = async () => {
    if (!title.trim()) {
      setErr('What needs doing?')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      await addTask({
        title: title.trim(),
        priority,
        due_on: due || null,
        assigned_to: assignee || null,
        recurrence,
      })
      setOpen(false)
      setTitle(''); setDue(''); setAssignee(''); setPriority('normal'); setRecurrence('none')
      await tasks.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const today = new Date().toISOString().slice(0, 10)
  const overdue = (tasks.data ?? []).filter((t) => t.due_on && t.due_on < today)

  return (
    <>
      <Screen onRefresh={() => void Promise.all([tasks.reload(), approvals.reload()])}>
        <Nav title="Tasks" back={() => nav('/more')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => { setErr(null); setOpen(true) }}>Add</button>} />
        <div className="screen-inner">
          <div className="large-title">Tasks</div>
          <p className="subtitle">{overdue.length ? `${overdue.length} overdue` : 'Nothing overdue.'}</p>

          {err && <div className="form-error">{err}</div>}
          {tasks.loading && !tasks.data && <Loading />}

          <SectionTitle>To do</SectionTitle>
          <Group>
            {(tasks.data ?? []).filter((t) => !t.done).map((t) => (
              <Row
                key={t.id}
                label={t.title}
                sub={[t.due_on ? formatDay(t.due_on) : null, t.assigned_to ? members.data?.find((m) => m.id === t.assigned_to)?.full_name : null].filter(Boolean).join(' · ') || 'No date'}
                value="✓"
                tag={t.priority}
                onClick={() => void setTaskDone(t.id, true).then(() => tasks.reload())}
              />
            ))}
            {!(tasks.data ?? []).length && !tasks.loading && <Row label="No tasks" sub="Add the first one" onClick={() => setOpen(true)} />}
          </Group>

          <SectionTitle>Waiting on a decision</SectionTitle>
          <Group>
            {(approvals.data ?? []).map((a) => (
              <Row
                key={`${a.kind}-${a.id}`}
                label={a.summary}
                sub={a.kind}
                value={money(Number(a.amount_cents))}
                onClick={() => nav(a.kind === 'purchase' ? '/finance/approvals' : a.kind === 'reimbursement' ? '/finance/reimbursements' : '/workshop/storage')}
              />
            ))}
            {!(approvals.data ?? []).length && <Row label="Nothing waiting" sub="Purchases, reimbursements and storage renewals appear here" />}
          </Group>

          <div style={{ padding: '16px 0 0' }}>
            <button className="btn" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide completed' : 'Show completed'}</button>
          </div>
          {showDone && (
            <Group>
              {(tasks.data ?? []).filter((t) => t.done).map((t) => (
                <Row key={t.id} label={t.title} value="Undo" onClick={() => void setTaskDone(t.id, false).then(() => tasks.reload())} />
              ))}
            </Group>
          )}
        </div>
      </Screen>

      <FormSheet open={open} onClose={() => setOpen(false)} title="New task" onSave={save} saving={busy} error={err}>
        <TextField label="Task" value={title} onChange={setTitle} placeholder="Order more stickers" />
        <SelectField label="Priority" value={priority} onChange={setPriority} options={[
          { value: 'low', label: 'Low' },
          { value: 'normal', label: 'Normal' },
          { value: 'high', label: 'High' },
          { value: 'urgent', label: 'Urgent' },
        ]} />
        <TextField label="Due" value={due} onChange={setDue} type="date" />
        <SelectField label="Who" value={assignee} onChange={setAssignee} options={[{ value: '', label: 'Anyone' }, ...(members.data ?? []).map((m) => ({ value: m.id, label: m.full_name }))]} />
        <SelectField label="Repeats" value={recurrence} onChange={setRecurrence} options={[
          { value: 'none', label: 'Does not repeat' },
          { value: 'daily', label: 'Daily' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
        ]} />
      </FormSheet>
    </>
  )
}
