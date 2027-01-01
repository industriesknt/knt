import { createWorker, type Worker } from 'tesseract.js'
import type { ReadFields } from './receipts'

// Reading happens on the phone, not on a server: the photo never leaves the
// device to be read, and there is no per-receipt bill. The language data and
// the wasm core are served from this app (public/tessdata, public/tesseract*)
// so the first read works offline afterwards and nothing depends on a CDN.
const base = import.meta.env.BASE_URL

let workerPromise: Promise<Worker> | null = null

function getWorker(onProgress?: (p: number) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      workerPath: `${base}tesseract/worker.min.js`,
      corePath: `${base}tesseract-core/`,
      langPath: `${base}tessdata`,
      gzip: false,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === 'recognizing text' && onProgress) onProgress(m.progress)
      },
    }).catch((e) => {
      workerPromise = null
      throw e
    })
  }
  return workerPromise
}

export async function warmReader(): Promise<void> {
  await getWorker()
}

function parseMoney(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.,]/g, '')
  if (!cleaned) return null
  // 1.234,56 (European) is not used on Australian receipts; treat the last
  // separator as the decimal point and drop thousands separators.
  const lastComma = cleaned.lastIndexOf(',')
  const lastDot = cleaned.lastIndexOf('.')
  let normalised = cleaned
  if (lastComma > lastDot) {
    normalised = cleaned.replace(/\./g, '').replace(',', '.')
  } else {
    normalised = cleaned.replace(/,/g, '')
  }
  const n = Number(normalised)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100)
}

const MONEY = /(?:AUD|\$)?\s?(\d{1,3}(?:[ ,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/g

function moneyValues(line: string): number[] {
  const out: number[] = []
  const matches = line.match(MONEY) ?? []
  for (const m of matches) {
    const v = parseMoney(m)
    if (v != null) out.push(v)
  }
  return out
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
}

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function findDate(text: string): string | null {
  const isoLike = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (isoLike) return iso(Number(isoLike[1]), Number(isoLike[2]), Number(isoLike[3]))

  const dmy = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/)
  if (dmy) {
    const a = Number(dmy[1])
    const b = Number(dmy[2])
    // Australian receipts are day first. If the first number cannot be a day
    // but can be a month, read it the other way round.
    const dayFirst = a > 12 || b <= 12
    return dayFirst ? iso(Number(dmy[3]), b, a) : iso(Number(dmy[3]), a, b)
  }

  const named = text.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*(20\d{2}|\d{2})?\b/i)
  if (named) {
    const year = named[3] ? Number(named[3]) : new Date().getFullYear()
    return iso(year, MONTHS[named[2].toLowerCase()], Number(named[1]))
  }

  // Thermal receipts print the date with odd separators that the reader often
  // mangles: "13/120 01558" for 13/12/2015. Take the first two numbers and a
  // plausible year, and only accept it when the day and month make a real date.
  const loose = text.match(/\b(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]?\s*(20\d{2}|\d{2})\b/)
  if (loose) {
    const d = iso(Number(loose[3]), Number(loose[2]), Number(loose[1]))
    if (d) return d
  }
  return null
}

const NOISE = /(abn|acn|gst|tax invoice|invoice|receipt|phone|tel|fax|www\.|https?:|@|total|subtotal|change|cash|eftpos|visa|mastercard|date|time|thank|welcome|items?|qty|price)/i

// A business name is usually the line carrying a company suffix, or failing
// that the longest readable line near the top. A short all-caps fragment above
// it is usually OCR noise from a logo ("ACACTA RIDGI" on a Bunnings receipt).
function findSupplier(lines: string[]): string | null {
  const top = lines.slice(0, 10)
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
  const usable = (line: string) =>
    line.length >= 3 && line.length <= 48 && /[a-z]{3,}/i.test(line) && !NOISE.test(line) && !/\d{3,}/.test(line)

  const suffix = top.find((l) => usable(l) && /(pty|ltd|limited|group|holdings|company|co\.|bunnings|repco|supercheap|autobarn|trade)/i.test(l))
  if (suffix) return clean(suffix)

  const candidates = top.filter(usable)
  if (!candidates.length) return null
  // Most letters wins; a mangled fragment usually has fewer real letters.
  return clean(candidates.reduce((best, l) => (l.replace(/[^a-z]/gi, '').length > best.replace(/[^a-z]/gi, '').length ? l : best)))
}

function findTotal(lines: string[]): number | null {
  const totalLine = /(total|amount\s*due|balance\s*due|to\s*pay|grand\s*total)/i
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!totalLine.test(lines[i])) continue
    const onLine = moneyValues(lines[i])
    if (onLine.length) return Math.max(...onLine)
    const next = lines[i + 1]
    if (next) {
      const below = moneyValues(next)
      if (below.length) return Math.max(...below)
    }
  }
  // No labelled total: the biggest number on the receipt is the best guess.
  const all = moneyValues(lines.join(' '))
  return all.length ? Math.max(...all) : null
}

function findGst(lines: string[]): number | null {
  for (const line of lines) {
    if (!/\bgst\b|goods and services|tax\b/i.test(line)) continue
    if (/\btotal\b/i.test(line) && !/\bgst\b/i.test(line)) continue
    const vals = moneyValues(line)
    if (vals.length) return vals[vals.length - 1]
  }
  return null
}

export type ReadOutcome = { fields: ReadFields; confidence: 'high' | 'medium' | 'low' }

export async function readReceipt(photo: Blob, onProgress?: (p: number) => void): Promise<ReadOutcome> {
  const worker = await getWorker(onProgress)
  const { data } = await worker.recognize(photo)
  const text = (data.text ?? '').trim()
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

  const supplier = findSupplier(lines)
  const amount = findTotal(lines)
  const gst = findGst(lines)
  const date = findDate(text)

  const found = [supplier, amount, date].filter((v) => v != null).length
  const confidence: ReadOutcome['confidence'] = found >= 3 ? 'high' : found === 2 ? 'medium' : 'low'

  return {
    fields: {
      text: text.slice(0, 4000),
      supplier,
      amount_cents: amount,
      gst_cents: gst,
      occurred_on: date,
      confidence,
      read_at: new Date().toISOString(),
      reader: 'tesseract-on-device',
    },
    confidence,
  }
}
