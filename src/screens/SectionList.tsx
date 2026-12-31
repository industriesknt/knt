import { useState } from 'react'
import { Group, Nav, Row, Screen, SectionTitle, Sheet } from '../components/ui'

export type SectionItem = { label: string; sub?: string; stage: string }

export function SectionList({
  title,
  subtitle,
  sections,
  onRefresh,
}: {
  title: string
  subtitle: string
  sections: { heading: string; items: SectionItem[] }[]
  onRefresh?: () => void
}) {
  const [picked, setPicked] = useState<SectionItem | null>(null)
  return (
    <>
      <Screen onRefresh={onRefresh}>
        <Nav title={title} />
        <div className="screen-inner">
          <div className="large-title">{title}</div>
          <p className="subtitle">{subtitle}</p>
          {sections.map((s) => (
            <div key={s.heading}>
              <SectionTitle>{s.heading}</SectionTitle>
              <Group>
                {s.items.map((item) => (
                  <Row
                    key={item.label}
                    label={item.label}
                    sub={item.sub}
                    tag={item.stage.replace('stage ', 'S')}
                    onClick={() => setPicked(item)}
                  />
                ))}
              </Group>
            </div>
          ))}
        </div>
      </Screen>

      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked?.label} sub={picked?.sub}>
        <div className="hint" style={{ padding: '0 16px 8px' }}>
          Scheduled for {picked?.stage}. It is not built yet, so there is nothing fake on this screen.
        </div>
        <div style={{ padding: '8px 16px 0' }}>
          <button className="btn" onClick={() => setPicked(null)}>
            Close
          </button>
        </div>
      </Sheet>
    </>
  )
}
