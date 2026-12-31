import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { addTask, listProjects, listTasks, saveProject, toggleTask, useData } from '../lib/jobs'
import { money } from '../lib/format'
import { Group, Loading, Nav, Row, Screen, SectionTitle, SelectField, Sheet, TextField } from '../components/ui'

export function ProjectDetail() {
  const nav = useNavigate()
  const { id = '' } = useParams()
  const projects = useData(listProjects, [])
  const tasks = useData(() => listTasks(id), [id])
  const project = projects.data?.find((p) => p.id === id)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [err] = useState<string | null>(null)

  const done = (tasks.data ?? []).filter((t) => t.done).length
  const total = (tasks.data ?? []).length

  const add = async () => {
    if (!title.trim()) return
    setBusy(true)
    try {
      await addTask(id, title.trim())
      setTitle('')
      setOpen(false)
      await tasks.reload()
    } finally {
      setBusy(false)
    }
  }

  const setStatus = async (status: string) => {
    await saveProject({ id, status })
    await projects.reload()
  }

  return (
    <>
      <Screen onRefresh={() => void Promise.all([projects.reload(), tasks.reload()])}>
        <Nav title={project?.name ?? 'Project'} back={() => nav('/workshop/projects')} right={<button className="btn ghost" style={{ width: 'auto', minHeight: 34, fontSize: 15 }} onClick={() => setOpen(true)}>Task</button>} />
        <div className="screen-inner">
          <div className="large-title">{project?.name ?? 'Project'}</div>
          <p className="subtitle">{project ? `${project.status.replace('_', ' ')} · budget ${money(Number(project.budget_cents))}` : ''}</p>
          {projects.loading && !project && <Loading />}
          {err && <div className="form-error">{err}</div>}

          <SectionTitle>Status</SectionTitle>
          <Group>
            <SelectField
              label="Stage"
              value={project?.status ?? 'planning'}
              onChange={(v) => void setStatus(v)}
              options={[
                { value: 'planning', label: 'Planning' },
                { value: 'waiting_parts', label: 'Waiting for parts' },
                { value: 'ready', label: 'Ready to start' },
                { value: 'in_progress', label: 'In progress' },
                { value: 'on_hold', label: 'On hold' },
                { value: 'complete', label: 'Complete' },
              ]}
            />
          </Group>

          <SectionTitle>Tasks {total ? `(${done}/${total})` : ''}</SectionTitle>
          <Group>
            {(tasks.data ?? []).map((t) => (
              <Row key={t.id} label={t.title} value={t.done ? '✓' : '—'} onClick={() => void toggleTask(t.id, !t.done).then(() => tasks.reload())} />
            ))}
            {!total && <Row label="No tasks yet" sub="Add the first one" onClick={() => setOpen(true)} />}
          </Group>

          <SectionTitle>Notes</SectionTitle>
          <Group>
            <Row label="Project notes" sub={project?.notes ?? 'None recorded'} />
          </Group>
          <p className="hint">Parts and expenses for this project link in through the parts inventory and finance.</p>
        </div>
      </Screen>

      <Sheet open={open} onClose={() => setOpen(false)} title="Add a task">
        <div className="group" style={{ margin: '0 16px' }}>
          <TextField label="Task" value={title} onChange={setTitle} placeholder="Drop the gearbox" />
        </div>
        <div style={{ padding: '16px 16px 0' }}>
          <button className="btn primary" onClick={() => void add()} disabled={busy}>{busy ? 'Saving…' : 'Add task'}</button>
        </div>
      </Sheet>
    </>
  )
}
