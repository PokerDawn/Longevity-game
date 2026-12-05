// 技能特效验收：逐个技能释放，在特效展开的瞬间冻结画面再截图
import { chromium } from 'playwright'
import path from 'node:path'

const SHOTS = path.resolve('tools/shots')
const cls = process.argv[2] || 'tixiu'

// 技能键 + 抓拍时机（毫秒，从按下开始算）
const PLAN = [
  { key: 'KeyU', name: 'U', delay: 280 },
  { key: 'KeyI', name: 'I', delay: 300 },
  { key: 'KeyO', name: 'O', delay: 460 },
  { key: 'KeyP', name: 'P', delay: 420 },
  { key: 'Space', name: 'ULT', delay: 300 }
]

const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
const errs = []
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()) })

await p.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await p.waitForTimeout(2000)
const n = p.locator('[data-name]')
if (await n.count()) {
  await n.fill('特效' + cls + String(Date.now()).slice(-4))
  await p.locator('[data-pwd]').fill('1234')
  await p.locator('[data-go]').click()
  await p.waitForTimeout(1200)
}
await p.locator(`[data-cls="${cls}"]`).click()
await p.waitForTimeout(2200)
const box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + 304, box.y + 488)
await p.waitForTimeout(2400)

// 走到怪堆前，让特效有对象可打
await p.keyboard.down('ArrowRight')
await p.waitForTimeout(1700)
await p.keyboard.up('ArrowRight')
await p.waitForTimeout(600)

const freeze = async (file) => {
  await p.evaluate(() => window.__game.scene.getScene('Battle').scene.pause())
  await p.waitForTimeout(120)
  await p.screenshot({ path: path.join(SHOTS, file) })
  await p.evaluate(() => window.__game.scene.getScene('Battle').scene.resume())
}

for (const step of PLAN) {
  console.log('step', step.name)
  // 补满资源、清冷却、充能
  await p.evaluate(() => {
    const s = window.__game.scene.getScene('Battle')
    s.player.mp = s.player.mpMax
    s.player.rage = 100
    for (const k in s.player.cd) s.player.cd[k] = 0
    s.player.invuln = 9999
    s.player.hitsTaken = 0
  })
  await p.waitForTimeout(120)
  await p.keyboard.press(step.key)
  await p.waitForTimeout(step.delay)
  await freeze(`fx-${cls}-${step.name}.png`)
  await p.waitForTimeout(1400)
}

const stat = await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { objects: s.children.list.length, particles: s.projectiles.length }
})
console.log(JSON.stringify({ stat, errs }))
await b.close()
