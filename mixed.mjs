import { createWorker } from 'tesseract.js'
import { parseText, gstLooksHigh } from './.harness/read.js'
const w = await createWorker('eng', 1, { langPath: '/workspace/ocr-assets/tessdata', cachePath: '/workspace/ocr-assets/cache', gzip: false })
const { data } = await w.recognize('/workspace/ocr-assets/mixed-receipt.png')
const p = parseText(data.text)
console.log('PARSED', JSON.stringify(p))
console.log('total/11 would be', Math.round(p.amount/11), 'cents; printed gst', p.gst)
console.log('gstLooksHigh:', gstLooksHigh(p.gst, p.amount))
await w.terminate()
