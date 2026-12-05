// 技能图标压缩：1024 原图 → 320×320 JPEG，HUD 里最大只显示 ~74px
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://127.0.0.1:5273'
const DIR = path.resolve('public/assets/ui/skills')

// dev server 未起时用本地文件直读
const useServer = await fetch(BASE + '/').then((r) => r.ok).catch(() => false)

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
if (useServer) await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.png'))
let total = 0

for (const f of files) {
  const b64in = fs.readFileSync(path.join(DIR, f)).toString('base64')
  const b64 = await page.evaluate(async ({ b64in, size, q }) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + b64in
    await img.decode()
    const cv = document.createElement('canvas')
    cv.width = size
    cv.height = size
    const ctx = cv.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, size, size)
    return cv.toDataURL('image/jpeg', q).split(',')[1]
  }, { b64in, size: 320, q: 0.9 })

  const buf = Buffer.from(b64, 'base64')
  const out = path.join(DIR, f.replace('.png', '.jpg'))
  fs.writeFileSync(out, buf)
  fs.unlinkSync(path.join(DIR, f))
  total += buf.length
  console.log(`${f} -> ${path.basename(out)} ${(buf.length / 1024).toFixed(0)}KB`)
}

await browser.close()
console.log(`total ${(total / 1024).toFixed(0)}KB`)
