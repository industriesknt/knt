import { createWorker, type Worker } from 'tesseract.js'
import type { ReadFields } from './receipts'

// Reading happens on the phone, not on a server: the photo never leaves the
// device to be read, and there is no per-receipt bill. The language data and
// the wasm core are served from this app (public/tessdata, public/tesseract*)
// so the first read works offline afterwards and nothing depends on a CDN.
const base = import.meta.env.BASE_URL

// Bumped when the reader changes enough that an older read is worth redoing.
export const READER_ID = 'tesseract-on-device-v3'

// A phone photo of a receipt is a small, low-contrast strip in a big frame.
// The reader does far better on a flattened, stretched copy: greyscale, the
// full range of contrast, and a width that makes the print big enough to read.
async function prepare(photo: Blob, mode: 'full' | 'crop'): Promise<Blob> {
  const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return photo

  let sx = 0
  let sy = 0
  let sw = bitmap.width
  let sh = bitmap.height

  if (mode === 'crop') {
    // Find the bright receipt in a small copy, then use its box on the original.
    const small = document.createElement('canvas')
    small.width = Math.max(1, Math.round(bitmap.width / 8))
    small.height = Math.max(1, Math.round(bitmap.height / 8))
    const sctx = small.getContext('2d')
    if (sctx) {
      sctx.drawImage(bitmap, 0, 0, small.width, small.height)
      const data = sctx.getImageData(0, 0, small.width, small.height).data
      let minX = small.width
      let minY = small.height
      let maxX = 0
      let maxY = 0
      for (let y = 0; y < small.height; y++) {
        for (let x = 0; x < small.width; x++) {
          const i = (y * small.width + x) * 4
          const g = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
          if (g > 150) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
        }
      }
      if (maxX > minX && maxY > minY) {
        const pad = 8
        sx = Math.max(0, (minX - pad) * 8)
        sy = Math.max(0, (minY - pad) * 8)
        sw = Math.min(bitmap.width - sx, (maxX - minX + pad * 2) * 8)
        sh = Math.min(bitmap.height - sy, (maxY - minY + pad * 2) * 8)
      }
    }
  }

  const targetW = mode === 'crop' ? 1800 : 2000
  const scale = Math.min(3, Math.max(1, targetW / sw))
  canvas.width = Math.round(sw * scale)
  canvas.height = Math.round(sh * scale)
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = image.data
  let min = 255
  let max = 0
  const grey = new Uint8ClampedArray(px.length / 4)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0
    grey[j] = g
    if (g < min) min = g
    if (g > max) max = g
  }
  const range = Math.max(1, max - min)
  for (let j = 0; j < grey.length; j++) {
    const v = ((grey[j] - min) * 255) / range
    const k = j * 4
    px[k] = v
    px[k + 1] = v
    px[k + 2] = v
    px[k + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  const out = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
  return out ?? photo
}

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

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  // A receipt cannot be from the future: a misread year is not worth offering.
  const tomorrow = Date.now() + 24 * 60 * 60 * 1000
  if (dt.getTime() > tomorrow) return null
  if (dt.getUTCFullYear() < new Date().getUTCFullYear() - 10) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// A date token as the reader actually produces it: "$3/12/202s" is 13/12/2026.
const DATE_TOKEN = /([0-9$sSoOlI|]{1,2})\s*[/.-]\s*([0-9$sSoOlI|]{1,2})\s*[/.-]\s*([0-9$sSoOlI|]{2,4})/g
const TIME = /\b\d{1,2}[:.]\d{2}\b/
const WEEKDAY = /\b(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*\b/i

// Characters the reader confuses with digits. Only ever applied inside a date
// token, and only where a digit is required.
const DIGIT_FIX: Record<string, string> = {
  $: '1', s: '5', S: '5', o: '0', O: '0', l: '1', I: '1', i: '1', '|': '1',
  B: '8', g: '9', q: '9', Z: '2', z: '2', T: '7', '?': '7', '!': '1',
}

function repairDigits(token: string): string {
  return token.replace(/[^\d]/g, (c) => DIGIT_FIX[c] ?? c)
}

// The year, when the print is too damaged to read it: the most recent year in
// which that day and month had already happened. A docket is photographed within
// days or months of the purchase, so this is the year the paper is from unless
// the token states one in clean digits.
function inferredYear(day: number, month: number): number {
  const now = new Date()
  for (let y = now.getUTCFullYear(); y >= now.getUTCFullYear() - 3; y--) {
    if (Date.UTC(y, month - 1, day) <= Date.now() + 24 * 60 * 60 * 1000) return y
  }
  return now.getUTCFullYear()
}

function dateFromToken(day: string, month: string, year: string): string | null {
  const d = Number(repairDigits(day))
  const m = Number(repairDigits(month))
  if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return null
  let y: number
  if (/^\d{2,4}$/.test(year)) {
    y = Number(year.length === 2 ? `20${year}` : year)
    if (y < 2015 || y > new Date().getUTCFullYear()) y = inferredYear(d, m)
  } else {
    // Any letter in the year means those digits are not trustworthy: infer it.
    y = inferredYear(d, m)
  }
  return iso(y, m, d)
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
}

// The date on a docket is the transaction line: a date, usually a time of day,
// often a weekday in front of it. A number that merely looks like a date
// somewhere else on the paper is not the receipt's date, and offering it is how
// a 13/12/2026 docket came back as 1 January.
function findDate(text: string): string | null {
  const scored: { date: string; score: number }[] = []
  for (const line of text.split(/\r?\n/)) {
    const hasTime = TIME.test(line)
    const hasWeekday = WEEKDAY.test(line)
    const base = (hasTime ? 3 : 0) + (hasWeekday ? 2 : 0)
    for (const token of line.matchAll(DATE_TOKEN)) {
      const date = dateFromToken(token[1], token[2], token[3])
      if (date) scored.push({ date, score: base })
    }
    // Some shops print the month as a word: "13 Dec 2026".
    const named = line.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?\s*(20\d{2})?\b/i)
    if (named) {
      const year = named[3] ? Number(named[3]) : inferredYear(Number(named[1]), MONTHS[named[2].toLowerCase()])
      const date = iso(year, MONTHS[named[2].toLowerCase()], Number(named[1]))
      if (date) scored.push({ date, score: base })
    }
  }
  if (!scored.length) return null
  scored.sort((a, b) => b.score - a.score)
  return scored[0].date
}

const NOISE = /(abn|acn|gst|tax invoice|invoice|receipt|phone|tel|fax|www\.|https?:|@|total|subtotal|change|cash|eftpos|visa|mastercard|date|time|thank|welcome|items?|qty|price)/i

// Retailers whose logo the reader mangles often enough that the letters alone
// are not enough (": NNINGS" for BUNNINGS). Matching against this list catches
// the shop even when the top line is unreadable, and gives a clean name.
const KNOWN_SHOPS: { match: string; name: string; abn?: string }[] = [
  { match: 'BUNNINGS', name: 'Bunnings', abn: '26008672179' },
  { match: 'SUPERCHEAP', name: 'Supercheap Auto' },
  { match: 'REPCO', name: 'Repco' },
  { match: 'AUTOBARN', name: 'Autobarn' },
  { match: 'AUTOPRO', name: 'Autopro' },
  { match: 'TOTAL TOOLS', name: 'Total Tools' },
  { match: 'BURSON', name: 'Burson Auto Parts' },
  { match: 'OFFICEWORKS', name: 'Officeworks' },
  { match: 'BIG W', name: 'Big W' },
  { match: 'KMART', name: 'Kmart' },
  { match: 'WOOLWORTHS', name: 'Woolworths' },
  { match: 'COLES', name: 'Coles' },
  { match: 'AMPOL', name: 'Ampol' },
]

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return dp[m][n]
}

// How much a line looks like a known shop's logo, 0 to 1. A logo the reader
// mangled ("ZURININGS", ": NNINGS") keeps most of the name's letters in order,
// which is what this measures.
function shopScore(line: string, shop: { match: string }): number {
  const letters = line.replace(/[^A-Za-z]/g, '').toUpperCase()
  if (letters.length < 4) return 0
  if (letters.indexOf(shop.match) >= 0) return 1
  let best = 0
  for (const word of line.toUpperCase().split(/[^A-Z]+/).filter(Boolean)) {
    if (word.length < 4) continue
    const ratio = 1 - levenshtein(word, shop.match) / Math.max(word.length, shop.match.length)
    if (ratio > best) best = ratio
  }
  return best
}

// A shop is named only when its letters are mostly there. Below that the line is
// logo noise, and a blank beats a wrong shop.
function findKnownShop(lines: string[]): string | null {
  let best = { name: null as string | null, score: 0 }
  for (const line of lines.slice(0, 12)) {
    for (const shop of KNOWN_SHOPS) {
      const score = shopScore(line, shop)
      if (score > best.score) best = { name: shop.name, score }
    }
  }
  return best.score >= 0.62 ? best.name : null
}

// ABN 26 008 672 179 is printed under the Bunnings header and survives when the
// logo does not.
function abnIn(text: string): string | null {
  const m = text.match(/abn[^0-9]{0,6}((?:\d[\s-]?){11})/i)
  return m ? m[1].replace(/\D/g, '') : null
}

// A business name is a recognised shop, a line carrying a company suffix, or
// nothing. Everything else the reader produces near the top of a receipt is
// logo noise, which is worse in the field than an empty one.
function findSupplier(lines: string[], text: string): string | null {
  const known = findKnownShop(lines)
  if (known) return known
  const abn = abnIn(text)
  if (abn) {
    const byAbn = KNOWN_SHOPS.find((shop) => shop.abn === abn)
    if (byAbn) return byAbn.name
  }
  const clean = (value: string) => value.replace(/\s+/g, ' ').trim()
  const usable = (line: string) => {
    const value = line.trim()
    if (value.length < 4 || value.length > 48) return false
    if (NOISE.test(value)) return false
    if (/\d{3,}/.test(value)) return false
    const letters = value.replace(/[^A-Za-z]/g, '')
    if (letters.length < 4) return false
    if (letters.length / value.replace(/\s/g, '').length < 0.7) return false
    // A two-letter fragment at the start ("ii GROUP ATED") means the line begins
    // in the middle of something, which is noise rather than a company name.
    if (value.split(/\s+/).some((t) => t.length <= 2 && /^[a-z]+$/i.test(t) && !/^(co|w|of|and|the)$/i.test(t))) return false
    return true
  }
  const suffix = lines.slice(0, 10).find((l) => usable(l) && /(pty|ltd|limited|group|holdings|company)\b/i.test(l))
  return suffix ? clean(suffix) : null
}

function findTotal(lines: string[]): { value: number | null; labelled: boolean } {
  const totalLine = /(total|amount\s*due|balance\s*due|to\s*pay|grand\s*total)/i
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!totalLine.test(lines[i])) continue
    const onLine = moneyValues(lines[i])
    if (onLine.length) return { value: Math.max(...onLine), labelled: true }
    const next = lines[i + 1]
    if (next) {
      const below = moneyValues(next)
      if (below.length) return { value: Math.max(...below), labelled: true }
    }
  }
  // No labelled total: the biggest number on the receipt is a guess, not a read.
  const all = moneyValues(lines.join(' '))
  return { value: all.length ? Math.max(...all) : null, labelled: false }
}

function findGst(lines: string[]): number | null {
  // A printed GST is kept exactly as printed. It is never replaced with a figure
  // worked out from the total: a receipt can mix taxable and GST-free items, so
  // the printed number is the only correct one. If nothing is legible, the GST
  // stays blank for him to fill in - an invented figure that files itself is
  // worse than an empty field.
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]
    // A faded docket prints GST as 6ST or G5T as often as GST.
    if (!/gst|6st|g5t|goods and services/i.test(line)) continue
    const vals = moneyValues(line)
    if (vals.length) return vals[vals.length - 1]
    // The figure can land on the line under the label.
    const next = lines[i + 1]
    if (next) {
      const below = moneyValues(next)
      if (below.length) return below[below.length - 1]
    }
  }
  return null
}

// GST can legitimately be less than a eleventh of the total (GST-free items on
// the same receipt) but not more, so a figure above a eleventh is the one case
// worth flagging. Flagging never changes the number.
export function gstLooksHigh(gst: number | null, total: number | null): boolean {
  if (gst == null || total == null || total <= 0) return false
  return gst > total / 11 + Math.max(200, total * 0.02)
}

export type ReadOutcome = { fields: ReadFields; confidence: 'high' | 'medium' | 'low' }

export type Parsed = {
  supplier: string | null
  amount: number | null
  labelled: boolean
  gst: number | null
  date: string | null
}

export function parseText(text: string): Parsed {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const total = findTotal(lines)
  return {
    supplier: findSupplier(lines, text),
    amount: total.value,
    labelled: total.labelled,
    gst: findGst(lines),
    date: findDate(text),
  }
}

// Only hand him a value the reader can stand behind. A blank field he fills in
// is better than a wrong one he has to notice: a garbled supplier or a guessed
// total is exactly the sort of thing that gets filed by mistake.
export function trustValues(read: { supplier: string | null; amount: number | null }, labelled: boolean): void {
  // A shop name is only offered when it is a shop we recognise, or a line that
  // says it is a company. Everything else the reader produces near the top of a
  // receipt is logo noise ("UPERCHARGE YOUR SHOP WITH ON"), which is worse in
  // the field than an empty one.
  const supplierOk =
    read.supplier != null &&
    (KNOWN_SHOPS.some((shop) => shop.name === read.supplier) ||
      /(pty|ltd|limited|group|holdings)\b/i.test(read.supplier))
  if (!supplierOk) read.supplier = null
  if (!labelled) read.amount = null
}

// One receipt can have several photos: a wide shot for the shop and the date,
// a close-up for the total and the GST line. Every photo is read and the best
// value for each field wins, so a close-up does not have to carry the shop name
// and a wide shot does not have to carry a readable total.
export async function readReceipts(photos: Blob[], onProgress?: (p: number) => void): Promise<ReadOutcome> {
  const worker = await getWorker(onProgress)
  const reads: PhotoRead[] = []

  for (let i = 0; i < photos.length; i++) {
    if (onProgress) onProgress(i / Math.max(1, photos.length))
    const whole = await worker.recognize(await prepare(photos[i], 'full'))
    const wholeText = (whole.data.text ?? '').trim()
    const far = parseText(wholeText)
    const close = await worker.recognize(await prepare(photos[i], 'crop'))
    const closeText = (close.data.text ?? '').trim()
    const near = parseText(closeText)
    const amountFrom = near.labelled ? near : far.labelled ? far : near.amount != null ? near : far
    reads.push({
      parsed: {
        supplier: far.supplier ?? near.supplier,
        amount: amountFrom.amount,
        labelled: amountFrom.labelled,
        gst: (near.gst != null && near.labelled ? near.gst : far.gst) ?? near.gst,
        date: far.date ?? near.date,
      },
      text: `${wholeText}\n${closeText}`.trim(),
      labelled: amountFrom.labelled,
      // The whole frame is the only one that sees the transaction line, so its
      // date stands on its own; a crop's date needs a second look to agree.
      dateFromFull: far.date != null,
    })
  }

  return mergeReads(reads)
}

export type PhotoRead = { parsed: Parsed; text: string; labelled: boolean; dateFromFull?: boolean }

// Every photo is read separately, then the best value for each field wins.
export function mergeReads(reads: PhotoRead[]): ReadOutcome {
  const best = {
    supplier: null as string | null,
    amount: null as number | null,
    gst: null as number | null,
    date: null as string | null,
  }

  // The shop: prefer a recognised retailer or a company line from any photo.
  for (const r of reads) {
    const s = r.parsed.supplier
    if (!s) continue
    if (KNOWN_SHOPS.some((shop) => shop.name === s) || /(pty|ltd|limited|group|holdings)\b/i.test(s)) {
      best.supplier = s
      break
    }
    best.supplier = best.supplier ?? s
  }

  // Nothing is offered unless more than one look agreed on it. Two passes over
  // the same photo count as two looks, as does a second photo. A total that only
  // one pass produced is as likely to be a misread as a read, and a money figure
  // a digit off is worse than an empty field.
  const tally = <T,>(values: (T | null)[]): { value: T; n: number }[] => {
    const map = new Map<string, { value: T; n: number }>()
    for (const v of values) {
      if (v == null) continue
      const key = String(v)
      const seen = map.get(key)
      if (seen) seen.n += 1
      else map.set(key, { value: v, n: 1 })
    }
    return [...map.values()]
  }

  // Nothing is offered unless more than one look agreed on it. Two passes over
  // the same photo count as two looks, as does a second photo. A total only one
  // pass produced is as likely to be a misread as a read, and a money figure a
  // digit off is worse than an empty field. This is deliberately strict: the
  // close-up photo is what earns a filled-in sheet.
  const labelled = reads.filter((r) => r.labelled && r.parsed.amount != null)
  const amountTally = tally(labelled.map((r) => r.parsed.amount)).filter((t) => t.n >= 2)
  let amountRead: PhotoRead | null = null
  if (amountTally.length) {
    const agreedValue = amountTally.sort((a, b) => b.value - a.value)[0].value
    amountRead = labelled.find((r) => r.parsed.amount === agreedValue) ?? null
  }
  best.amount = amountRead?.parsed.amount ?? null
  best.gst = amountRead?.parsed.gst ?? null

  const fullDate = reads.find((r) => r.dateFromFull && r.parsed.date)
  const dateTally = tally(reads.map((r) => r.parsed.date)).filter((t) => t.n >= 2)
  best.date = fullDate?.parsed.date ?? (dateTally.length ? dateTally[0].value : null)

  const read = { supplier: best.supplier, amount: best.amount, gst: best.gst, date: best.date }
  trustValues(read, best.amount != null)

  const found = [read.supplier, read.amount, read.date].filter((v) => v != null).length
  const confidence: ReadOutcome['confidence'] = found >= 3 && best.gst != null ? 'high' : found >= 2 ? 'medium' : 'low'
  const text = reads.map((r) => r.text).join('\n').trim()
  // Which fields the reader could not stand behind. One blanket confidence for
  // the whole sheet tells him nothing about which number to check.
  const unread: string[] = []
  if (read.supplier == null) unread.push('supplier')
  if (read.amount == null) unread.push('amount')
  if (read.date == null) unread.push('date')
  if (best.gst == null) unread.push('gst')

  return {
    fields: {
      text: text.slice(0, 4000),
      supplier: read.supplier,
      amount_cents: read.amount,
      gst_cents: best.gst,
      occurred_on: read.date,
      confidence,
      unread,
      read_at: new Date().toISOString(),
      reader: READER_ID,
    },
    confidence,
  }
}

export async function readReceipt(photo: Blob, onProgress?: (p: number) => void): Promise<ReadOutcome> {
  const worker = await getWorker(onProgress)

  // First pass on the whole photo. A long receipt photographed from further
  // away is then tried again cropped to the paper, which is where the small
  // print of the total and the GST line lives.
  // Two looks at every photo: the whole frame, and a crop to the paper. The
  // whole frame usually wins on the shop and the date; the crop is where the
  // small print of the total and the GST line is readable.
  const whole = await worker.recognize(await prepare(photo, 'full'))
  const wholeText = (whole.data.text ?? '').trim()
  const far = parseText(wholeText)
  const close = await worker.recognize(await prepare(photo, 'crop'))
  const closeText = (close.data.text ?? '').trim()
  const near = parseText(closeText)

  const amountFrom = near.labelled ? near : far.labelled ? far : near.amount != null ? near : far
  const read = {
    supplier: far.supplier ?? near.supplier,
    amount: amountFrom.amount,
    gst: (near.gst != null && near.labelled ? near.gst : far.gst) ?? near.gst,
    date: far.date ?? near.date,
  }
  const text = `${wholeText}\n${closeText}`.trim()

  trustValues(read, amountFrom.labelled)

  const found = [read.supplier, read.amount, read.date].filter((v) => v != null).length
  const confidence: ReadOutcome['confidence'] = found >= 3 && read.gst != null ? 'high' : found >= 2 ? 'medium' : 'low'
  const unread: string[] = []
  if (read.supplier == null) unread.push('supplier')
  if (read.amount == null) unread.push('amount')
  if (read.date == null) unread.push('date')
  if (read.gst == null) unread.push('gst')

  return {
    fields: {
      text: text.slice(0, 4000),
      supplier: read.supplier,
      amount_cents: read.amount,
      gst_cents: read.gst,
      occurred_on: read.date,
      confidence,
      unread,
      read_at: new Date().toISOString(),
      reader: READER_ID,
    },
    confidence,
  }
}
