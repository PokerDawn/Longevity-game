// T0.4 离线素材预抠图脚本：对 public/assets/chars/*.png 执行白底洪水填充抠图、边缘柔化与墨线收边
// 复用已安装的 Playwright Chromium Canvas2D，零额外依赖；对已透明化的图片自动幂等跳过
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const DIR = path.resolve('public/assets/chars')
const ART = 2

// 单张立绘目标高度（与 BootScene.js AI_CHARS 保持一致）
const SINGLE_HEIGHTS = {
  tixiu: 76 * ART,
  jianxiu: 76 * ART,
  lingxiu: 76 * ART,
  wolf: 50 * ART,
  boar: 56 * ART,
  fox: 46 * ART,
  python: 54 * ART,
  golem: 70 * ART,
  sword_shade: 72 * ART,
  medicine_man: 74 * ART,
  wolf_king: 112 * ART,
  boar_king: 118 * ART,
  mountain_keeper: 180 * ART,
  bat: 48 * ART,
  fox_daoist: 72 * ART,
  vine: 68 * ART,
  stone_spirit: 68 * ART,
  fox_king: 118 * ART,
  python_king: 124 * ART,
  valley_lord: 174 * ART,
  black_wolf: 54 * ART,
  dead_tree: 78 * ART,
  bandit: 74 * ART,
  spider: 48 * ART,
  ghost_vine: 72 * ART,
  warlock: 74 * ART,
  black_wolf_king: 122 * ART,
  tree_king: 178 * ART,
  bandit_lord: 182 * ART
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.png'))
if (!files.length) {
  console.log('No png files in', DIR)
  process.exit(0)
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()

await page.setContent('<!doctype html><html><body></body></html>')

let baked = 0
let skipped = 0

for (const file of files) {
  const full = path.join(DIR, file)
  const b64 = fs.readFileSync(full).toString('base64')
  const isAnim = file.endsWith('_anim.png')
  const baseName = file.replace(/_anim\.png$/, '').replace(/\.png$/, '')
  const targetH = isAnim ? 0 : (SINGLE_HEIGHTS[baseName] || 160)

  const res = await page.evaluate(async ({ dataUrl, isAnim, targetH }) => {
    const img = await new Promise((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = reject
      i.src = dataUrl
    })

    const processCanvas = (srcCanvas, outH) => {
      const w = srcCanvas.width
      const h = srcCanvas.height
      const ctx = srcCanvas.getContext('2d', { willReadFrequently: true })
      const data = ctx.getImageData(0, 0, w, h)
      const px = data.data

      // 幂等检查：若四角均已透明则认为已预抠图，直接跳过
      const corners = [
        0,
        (w - 1) * 4,
        ((h - 1) * w) * 4,
        ((h - 1) * w + (w - 1)) * 4
      ]
      const alreadyTransparent = corners.every((ci) => px[ci + 3] < 12)
      if (alreadyTransparent) return { skipped: true }

      const isBg = (i) => px[i + 3] < 12 || (px[i] > 231 && px[i + 1] > 231 && px[i + 2] > 231)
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
        const x = idx % w
        const y = (idx - x) / w
        push(x - 1, y); push(x + 1, y); push(x, y - 1); push(x, y + 1)
      }

      // 两轮边缘去白边与墨线收边
      for (let pass = 0; pass < 2; pass++) {
        const soft = new Uint8ClampedArray(px)
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = (y * w + x) * 4
            if (px[i + 3] === 0) continue
            const nb = (x - 1) * 4 + y * w * 4
            const nb2 = (x + 1) * 4 + y * w * 4
            const nb3 = x * 4 + (y - 1) * w * 4
            const nb4 = x * 4 + (y + 1) * w * 4
            if (!(px[nb + 3] === 0 || px[nb2 + 3] === 0 || px[nb3 + 3] === 0 || px[nb4 + 3] === 0)) continue
            const lum = (px[i] + px[i + 1] + px[i + 2]) / 3
            const sat = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])
            if (lum > 175 && sat < 38) {
              soft[i + 3] = Math.round(px[i + 3] * (lum > 210 ? 0.22 : 0.45))
            } else if (pass === 1) {
              soft[i] = Math.round(px[i] * 0.84)
              soft[i + 1] = Math.round(px[i + 1] * 0.84)
              soft[i + 2] = Math.round(px[i + 2] * 0.84)
            }
          }
        }
        px.set(soft)
      }
      ctx.putImageData(data, 0, 0)

      if (!outH) return { skipped: false, canvas: srcCanvas }

      // 裁边并缩放到目标高度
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
      if (maxX < minX || maxY < minY) return { skipped: true }
      const cw = maxX - minX + 1
      const ch = maxY - minY + 1
      const scale = outH / ch
      const dw = Math.max(8, Math.round(cw * scale))
      const dh = Math.max(8, Math.round(outH))
      const out = document.createElement('canvas')
      out.width = dw + 4
      out.height = dh + 4
      const octx = out.getContext('2d')
      octx.imageSmoothingEnabled = true
      octx.imageSmoothingQuality = 'high'
      octx.drawImage(srcCanvas, minX, minY, cw, ch, 2, 2, dw, dh)
      return { skipped: false, canvas: out }
    }

    if (!isAnim) {
      const cv = document.createElement('canvas')
      cv.width = img.width
      cv.height = img.height
      cv.getContext('2d').drawImage(img, 0, 0)
      const r = processCanvas(cv, targetH)
      if (r.skipped) return { skipped: true }
      return { skipped: false, png: r.canvas.toDataURL('image/png') }
    }

    // 2×2 动作表：分象限独立预抠图并压缩至 640×640（每格 320×320），既高清又显著缩减包体
    const hw = Math.floor(img.width / 2)
    const hh = Math.floor(img.height / 2)
    const cellOut = 320
    const sheet = document.createElement('canvas')
    sheet.width = cellOut * 2
    sheet.height = cellOut * 2
    const sctx = sheet.getContext('2d')
    let anyBaked = false
    for (let qy = 0; qy < 2; qy++) {
      for (let qx = 0; qx < 2; qx++) {
        const cell = document.createElement('canvas')
        cell.width = hw
        cell.height = hh
        cell.getContext('2d').drawImage(img, qx * hw, qy * hh, hw, hh, 0, 0, hw, hh)
        const r = processCanvas(cell, 0)
        if (!r.skipped) anyBaked = true
        sctx.drawImage(r.skipped ? cell : r.canvas, 0, 0, hw, hh, qx * cellOut, qy * cellOut, cellOut, cellOut)
      }
    }
    if (!anyBaked) return { skipped: true }
    return { skipped: false, png: sheet.toDataURL('image/png') }
  }, { dataUrl: `data:image/png;base64,${b64}`, isAnim, targetH })

  if (res.skipped) {
    skipped++
    continue
  }
  const outBuf = Buffer.from(res.png.split(',')[1], 'base64')
  fs.writeFileSync(full, outBuf)
  baked++
  console.log(`baked ${file} -> ${(outBuf.length / 1024).toFixed(0)}KB`)
}

await browser.close()
console.log(`BAKE DONE: baked=${baked}, skipped=${skipped}`)
