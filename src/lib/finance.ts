export { money, formatDay, formatDate, addDays, mondayOf, weekRangeLabel, isoDate } from './format'

export function todayLabel(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${day}`
}
