import { useAuth } from '../state/auth'
import { SectionList } from './SectionList'

export function Workshop() {
  const { refresh } = useAuth()
  return (
    <SectionList
      title="Workshop"
      subtitle="Bays, vehicles, jobs and the shared gear."
      onRefresh={() => void refresh()}
      sections={[
        {
          heading: 'Floor',
          items: [
            { label: 'Overview', sub: 'What is happening today', stage: 'stage 5' },
            { label: 'Bay management', sub: 'Six bays plus storage areas', stage: 'stage 5' },
            { label: 'Bookings', sub: 'Hoist, bays and equipment', stage: 'stage 5' },
          ],
        },
        {
          heading: 'Vehicles',
          items: [
            { label: 'Vehicle register', sub: 'Every car and its history', stage: 'stage 5' },
            { label: 'Vehicle storage', sub: 'Paying storage customers', stage: 'stage 5' },
            { label: 'Projects and jobs', sub: 'Builds, tasks and budgets', stage: 'stage 5' },
          ],
        },
        {
          heading: 'Assets',
          items: [
            { label: 'Equipment', sub: 'Hoist, machines, register', stage: 'stage 5' },
            { label: 'Tools', sub: 'Shared and borrowed', stage: 'stage 5' },
            { label: 'Parts inventory', sub: 'Stock and consumables', stage: 'stage 5' },
            { label: 'Maintenance', sub: 'Service history', stage: 'stage 5' },
          ],
        },
      ]}
    />
  )
}
