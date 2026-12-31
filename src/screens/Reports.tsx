import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { downloadCsv, reportLabels, reports, type ReportKey } from '../lib/reports'
import { Group, Nav, Row, Screen, SectionTitle } from '../components/ui'

export function Reports() {
  const nav = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const run = async (key: ReportKey, file: string) => {
    setBusy(key)
    setErr(null)
    try {
      const rows = await reports[key]()
      if (!rows.length) {
        setErr('That report has no rows yet.')
        return
      }
      downloadCsv(file, rows)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Screen>
      <Nav title="Reports" back={() => nav('/more')} />
      <div className="screen-inner">
        <div className="large-title">Reports</div>
        <p className="subtitle">Every report is generated from the records, not stored.</p>
        {err && <div className="form-error">{err}</div>}

        <SectionTitle>Download</SectionTitle>
        <Group>
          {reportLabels.map((r) => (
            <Row
              key={r.key}
              label={r.label}
              value={busy === r.key ? '…' : 'CSV'}
              onClick={() => void run(r.key, r.file)}
            />
          ))}
        </Group>

        <SectionTitle>Print</SectionTitle>
        <Group>
          <Row label="Printable summary" sub="Opens a clean page you can print or save as PDF" onClick={() => nav('/reports/print')} />
        </Group>
        <p className="hint">CSV opens in Numbers, Excel or Google Sheets. The printable summary uses the phone or computer's own print to PDF.</p>
      </div>
    </Screen>
  )
}
