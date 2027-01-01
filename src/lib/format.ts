export const AUD = new Intl.NumberFormat('en-AU', {
  style: 'currency',
  currency: 'AUD',
  minimumFractionDigits: 2,
})

/** Money is stored and calculated in integer cents everywhere. */
export function money(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  return AUD.format(cents / 100)
}

export function moneyShort(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—'
  const dollars = cents / 100
  if (Math.abs(dollars) >= 1000) {
    return AUD.format(dollars).replace('.00', '')
  }
  return AUD.format(dollars)
}

const dateFmt = new Intl.DateTimeFormat('en-AU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Australia/Brisbane',
})
const dayFmt = new Intl.DateTimeFormat('en-AU', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'Australia/Brisbane',
})

export function formatDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  return dateFmt.format(d)
}

export function formatDay(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  return dayFmt.format(d)
}

/**
 * Weeks run Monday to Sunday in Brisbane time.
 * Returns the Monday of the week containing the given date, as a YYYY-MM-DD string.
 */
export function mondayOf(date: Date = new Date()): string {
  const bris = new Date(date.toLocaleString('en-US', { timeZone: 'Australia/Brisbane' }))
  const day = bris.getDay() // 0 = Sunday
  const diff = day === 0 ? -6 : 1 - day
  bris.setDate(bris.getDate() + diff)
  return isoDate(bris)
}

export function isoDate(d: Date): string {
  const y = d.getFullYear()
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(isoDay: string, days: number): string {
  const [y, m, d] = isoDay.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + days)
  return isoDate(dt)
}

export function weekRangeLabel(mondayIso: string): string {
  const sunday = addDays(mondayIso, 6)
  const a = new Date(`${mondayIso}T00:00:00`)
  const b = new Date(`${sunday}T00:00:00`)
  const sameMonth = a.getMonth() === b.getMonth()
  const aStr = a.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
  const bStr = b.toLocaleDateString('en-AU', sameMonth ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' })
  return `${aStr} – ${bStr} ${b.getFullYear()}`
}

/**
 * Reads a date written dd/mm/yyyy, the way he writes them. Returns YYYY-MM-DD,
 * or null if it is not a real date. Text fields, never the device's date
 * picker: the picker follows the phone's locale and shows month first.
 */
export function parseDmy(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim())
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** The same date written back out as dd/mm/yyyy. */
export function dmy(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  if (!y || !m || !d) return ''
  return `${d}/${m}/${y}`
}
