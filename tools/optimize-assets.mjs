import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://127.0.0.1:5273'
const ROOT = path.resolve('public/assets')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(800)

async function shrink(rel, maxW, maxH, mime, q) {
  const b64 = await page.evaluate(async ({ rel, maxW, maxH, mime, q }) => {
    const res = await fetch('/assets/' + rel)
    const blob = await res.blob()
    const bmp = await createImageBitmap(blob)
    const s = Math.min(maxW / bmp.width, maxH / bmp.height, 1)
    const w = Math.round(bmp.width * s)
    const h = Math.round(bmp.height * s)
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(bmp, 0, 0, w, h)
    const out = cv.toDataURL(mime, q)
    return out.split(',')[1]
  }, { rel, maxW, maxH, mime, q })

  const buf = Buffer.from(b64, 'base64')
  const before = fs.statSync(path.join(ROOT, rel)).size
  fs.writeFileSync(path.join(ROOT, rel), buf)
  console.log(`${rel}  ${(before / 1024).toFixed(0)}KB -> ${(buf.length / 1024).toFixed(0)}KB`)
}

// 角色：保留透明，最长边 320
for (const f of fs.readdirSync(path.join(ROOT, 'chars'))) {
  if (!f.endsWith('.png')) continue
  await shrink('chars/' + f, 320, 320, 'image/png')
}

// UI 贴图：转 JPEG
if (fs.existsSync(path.join(ROOT, 'ui', 'paper.png'))) {
  await shrink('ui/paper.png', 512, 512, 'image/jpeg', 0.85)
  fs.renameSync(path.join(ROOT, 'ui', 'paper.png'), path.join(ROOT, 'ui', 'paper.jpg'))
}

// 背景：转 JPEG
for (const f of fs.readdirSync(path.join(ROOT, 'bg'))) {
  if (!f.endsWith('.png')) continue
  const out = f.replace('.png', '.jpg')
  await shrink('bg/' + f, 1280, 1280, 'image/jpeg', 0.82)
  const p = path.join(ROOT, 'bg', f)
  const jp = path.join(ROOT, 'bg', out)
  fs.renameSync(p, jp)
}

await browser.close()
console.log('done')
