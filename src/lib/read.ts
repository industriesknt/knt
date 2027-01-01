import { createWorker, type Worker } from 'tesseract.js'
import type { ReadFields } from './receipts'

// Reading happens on the phone, not on a server: the photo never leaves the
// device to be read, and there is no per-receipt bill. The language data and
// the wasm core are served from this app (public/tessdata, public/tesseract*)
// so the first read works offline afterwards and nothing depends on a CDN.
const base = import.meta.env.BASE_URL

// Bumped when the reader changes enough that an older read is worth redoing.
export const READER_ID = 'tesseract-on-device-v2'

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

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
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

// Retailers whose logo the reader mangles often enough that the letters alone
// are not enough (": NNINGS" for BUNNINGS). Matching against this list catches
// the shop even when the top line is unreadable, and gives a clean name.
const KNOWN_SHOPS: { match: string; name: string }[] = [
  { match: 'BUNNINGS', name: 'Bunnings' },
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

// Edit distance on letters only, so punctuation and one misread letter still
// land on the right shop.
function closeEnough(a: string, b: string): boolean {
  const x = a.toUpperCase()
  const y = b.toUpperCase()
  if (x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return x.length >= 3
  if (Math.abs(x.length - y.length) > 2) return false
  const dp: number[][] = []
  for (let i = 0; i <= x.length; i++) {
    dp[i] = [i]
    for (let j = 1; j <= y.length; j++) {
      dp[i][j] = i === 0 ? j : Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1))
    }
  }
  return dp[x.length][y.length] <= 2
}

function findKnownShop(lines: string[]): string | null {
  for (const line of lines.slice(0, 12)) {
    const letters = line.replace(/[^A-Za-z]/g, '').toUpperCase()
    if (letters.length < 4) continue
    for (const shop of KNOWN_SHOPS) {
      if (letters.indexOf(shop.match) >= 0) return shop.name
      // The first word of the line is usually the logo; compare against that.
      const first = (line.trim().split(/\s+/)[0] ?? '').replace(/[^A-Za-z]/g, '').toUpperCase()
      if (first.length >= 4 && closeEnough(first, shop.match)) return shop.name
    }
  }
  return null
}

// A business name is usually the line carrying a company suffix, or failing
// that the longest readable line near the top. A short all-caps fragment above
// it is usually OCR noise from a logo ("ACACTA RIDGI" on a Bunnings receipt).
function findSupplier(lines: string[]): string | null {
  const known = findKnownShop(lines)
  if (known) return known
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

function findGst(lines: string[], total: number | null, text: string): number | null {
  // The GST line is often the last one carrying a number, and on a Bunnings
  // receipt it is printed as "GST INCLUDED" or "TOTAL GST 10%". Read the last
  // number on the line, ignoring the 10% rate itself.
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]
    if (!/gst|goods and services|tax invoice|\btax\b/i.test(line)) continue
    const vals = moneyValues(line)
    if (!vals.length) continue
    const withCents = vals.filter((v) => v % 100 !== 0 || v !== 1000)
    const pick = withCents.length ? withCents[withCents.length - 1] : vals[vals.length - 1]
    if (pick > 0) {
      // One misread digit turns 17.13 into 11.13. On a GST-inclusive receipt
      // the tax is about a eleventh of the total, so a value far from that is a
      // misread and the eleventh is the safer answer.
      if (total && total > 0) {
        const expected = total / 11
        if (Math.abs(pick - expected) > Math.max(200, total * 0.02)) return Math.round(expected)
      }
      return pick
    }
  }
  // No readable GST line. On a tax invoice where every price includes GST, the
  // GST is a eleventh of the total, so that is a better answer than zero - and
  // he can correct it. Only claimed when the receipt says it is a tax invoice.
  if (total && total > 0 && /tax invoice/i.test(text)) return Math.round(total / 11)
  return null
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
    supplier: findSupplier(lines),
    amount: total.value,
    labelled: total.labelled,
    gst: findGst(lines, total.value, text),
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

// Majority wins, ties go to the value from the photo that read the most text
// (usually the closest one). A field nobody could read stays null.
function pickValue<T>(candidates: { value: T | null; weight: number }[]): T | null {
  const counts = new Map<string, { value: T; weight: number; n: number }>()
  for (const c of candidates) {
    if (c.value == null) continue
    const key = String(c.value)
    const seen = counts.get(key)
    if (seen) {
      seen.n += 1
      seen.weight = Math.max(seen.weight, c.weight)
    } else {
      counts.set(key, { value: c.value, weight: c.weight, n: 1 })
    }
  }
  const list = [...counts.values()]
  if (!list.length) return null
  list.sort((a, b) => (b.n - a.n) || (b.weight - a.weight))
  return list[0].value
}

// One receipt can have several photos: a wide shot for the shop and the date,
// a close-up for the total and the GST line. Every photo is read and the best
// value for each field wins, so a close-up does not have to carry the shop name
// and a wide shot does not have to carry a readable total.
export async function readReceipts(photos: Blob[], onProgress?: (p: number) => void): Promise<ReadOutcome> {
  const worker = await getWorker(onProgress)
  const reads: { parsed: Parsed; text: string; labelled: boolean }[] = []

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
    })
  }

  return mergeReads(reads)
}

export type PhotoRead = { parsed: Parsed; text: string; labelled: boolean }

// Every photo is read separately, then the best value for each field wins.
export function mergeReads(reads: PhotoRead[]): ReadOutcome {
  const weightOf = (r: { text: string }) => r.text.length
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

  // The total and its GST come from the same photo: the one that actually
  // shows a "Total" line, and failing that the one that read the most text.
  const cleanTotal = (r: PhotoRead) => (/(^|\n)\s*total\b/i.test(r.text) ? 1 : 0)
  const labelled = reads
    .filter((r) => r.labelled && r.parsed.amount != null)
    .sort((a, b) => cleanTotal(b) - cleanTotal(a) || weightOf(b) - weightOf(a))
  // If the photos agree, that value wins. If they disagree, the receipt total is
  // the largest labelled amount on it, so the biggest one wins: a misread digit
  // more often turns a total into a smaller number than a larger one.
  let amountRead: PhotoRead | null = null
  if (labelled.length) {
    const counts = new Map<number, number>()
    for (const r of labelled) counts.set(r.parsed.amount as number, (counts.get(r.parsed.amount as number) ?? 0) + 1)
    const agreed = [...counts.entries()].filter(([, n]) => n >= 2).map(([v]) => v)
    if (agreed.length) {
      amountRead = labelled.find((r) => r.parsed.amount === Math.max(...agreed)) ?? labelled[0]
    } else {
      amountRead = labelled.reduce((best, r) => ((r.parsed.amount as number) > (best.parsed.amount as number) ? r : best))
    }
  }
  best.amount = amountRead?.parsed.amount ?? null
  best.gst = amountRead?.parsed.gst ?? pickValue(reads.map((r) => ({ value: r.parsed.gst, weight: weightOf(r) })))
  best.date = pickValue(reads.map((r) => ({ value: r.parsed.date, weight: weightOf(r) })))

  // The GST has to agree with a eleventh of the total within a couple of
  // dollars, or one of the two was misread and the eleventh is the safer figure.
  if (best.amount && best.amount > 0) {
    const expected = best.amount / 11
    if (best.gst == null || Math.abs(best.gst - expected) > Math.max(200, best.amount * 0.02)) {
      best.gst = Math.round(expected)
    }
  }

  const read = { supplier: best.supplier, amount: best.amount, gst: best.gst, date: best.date }
  trustValues(read, best.amount != null)
  if (best.gst != null && best.amount != null) {
    const expected = best.amount / 11
    if (Math.abs(best.gst - expected) > Math.max(200, best.amount * 0.02)) best.gst = Math.round(expected)
  }

  const found = [read.supplier, read.amount, read.date].filter((v) => v != null).length
  const confidence: ReadOutcome['confidence'] = found >= 3 && best.gst != null ? 'high' : found >= 2 ? 'medium' : 'low'
  const text = reads.map((r) => r.text).join('\n').trim()

  return {
    fields: {
      text: text.slice(0, 4000),
      supplier: read.supplier,
      amount_cents: read.amount,
      gst_cents: best.gst,
      occurred_on: read.date,
      confidence,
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

  return {
    fields: {
      text: text.slice(0, 4000),
      supplier: read.supplier,
      amount_cents: read.amount,
      gst_cents: read.gst,
      occurred_on: read.date,
      confidence,
      read_at: new Date().toISOString(),
      reader: READER_ID,
    },
    confidence,
  }
}
