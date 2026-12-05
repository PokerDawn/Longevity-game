// 离线抠白底并压缩装备/法宝/材料贴图至 128×128 透明 PNG（public/assets/ui/items/*.png）
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const DIR = path.resolve('public/assets/ui/items')
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.png'))

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
await page.setContent('<!doctype html><html><body></body></html>')

let baked = 0, skipped = 0
for (const file of files) {
  const full = path.join(DIR, file)
  const b64 = fs.readFileSync(full).toString('base64')
  const res = await page.evaluate(async (dataUrl) => {
    const img = await new Promise((resolve, reject) => {
      const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = dataUrl
    })
    const w = img.width, h = img.height
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, w, h)
    const px = data.data
    if (px[3] < 12 && px[(w - 1) * 4 + 3] < 12 && px[((h - 1) * w) * 4 + 3] < 12 && px[((h - 1) * w + (w - 1)) * 4 + 3] < 12) {
      return { skipped: true }
    }
    const isBg = (i) => px[i + 3] < 12 || (px[i] > 230 && px[i + 1] > 230 && px[i + 2] > 230)
    const seen = new Uint8Array(w * h)
    const stack = []
    const push = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return
      const idx = y * w + x
      if (seen[idx]) return
      seen[idx] = 1
      if (!isBg(idx * 4)) return
      stack.push(idx)
    }
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
    for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }
    while (stack.length) {
      const idx = stack.pop()
      px[idx * 4 + 3] = 0
      const x = idx % w, y = (idx - x) / w
      push(x - 1, y); push(x + 1, y); push(x, y - 1); push(x, y + 1)
    }
    ctx.putImageData(data, 0, 0)
    let minX = w, minY = h, maxX = -1, maxY = -1
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] > 20) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX < minX) return { skipped: true }
    const cw = maxX - minX + 1, ch = maxY - minY + 1
    const S = 128
    const scale = Math.min((S - 10) / cw, (S - 10) / ch)
    const dw = Math.round(cw * scale), dh = Math.round(ch * scale)
    const out = document.createElement('canvas')
    out.width = S; out.height = S
    const octx = out.getContext('2d')
    octx.imageSmoothingEnabled = true
    octx.imageSmoothingQuality = 'high'
    octx.drawImage(cv, minX, minY, cw, ch, Math.round((S - dw) / 2), Math.round((S - dh) / 2), dw, dh)
    return { skipped: false, png: out.toDataURL('image/png') }
  }, `data:image/png;base64,${b64}`)

  if (res.skipped) { skipped++; continue }
  const buf = Buffer.from(res.png.split(',')[1], 'base64')
  fs.writeFileSync(full, buf)
  baked++
  console.log(`baked items/${file} -> ${(buf.length / 1024).toFixed(0)}KB`)
}
await browser.close()
console.log(`BAKE ITEMS DONE: baked=${baked}, skipped=${skipped}`)
