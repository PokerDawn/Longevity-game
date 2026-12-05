// 美术/交互验收：截取预警、右上角按钮、暂停面板、HUD 细节
import { chromium } from 'playwright'
import path from 'node:path'

const SHOTS = path.resolve('tools/shots')
const OUT = process.argv[2] || 'art'

const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })

await p.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await p.waitForTimeout(2200)

const n = p.locator('[data-name]')
if (await n.count()) {
  await n.fill('验收' + Math.floor(Math.random() * 90))
  await p.locator('[data-pwd]').fill('1234')
  await p.locator('[data-go]').click()
  await p.waitForTimeout(1200)
}
const c = p.locator('[data-cls="tixiu"]')
if (await c.count()) { await c.click(); await p.waitForTimeout(2200) }

const box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + 304, box.y + 244 * 2 - 30 + 30)
await p.waitForTimeout(2600)

// 走进去引怪
await p.keyboard.down('ArrowRight')
await p.waitForTimeout(2100)
await p.keyboard.up('ArrowRight')
await p.waitForTimeout(900)

// 抓预警帧
let got = false
for (let i = 0; i < 140 && !got; i++) {
  const has = await p.evaluate(() => {
    const s = window.__game.scene.getScene('Battle')
    return !!(s.enemies || []).find((e) => e.telegraphFx)
  })
  if (has) {
    await p.screenshot({ path: path.join(SHOTS, `${OUT}-telegraph.png`) })
    got = true
  }
  await p.waitForTimeout(40)
}
console.log('telegraph shot:', got)

// 右上角按钮
await p.screenshot({ path: path.join(SHOTS, `${OUT}-corner.png`), clip: { x: 950, y: 30, width: 330, height: 120 } })

// 暂停面板
await p.keyboard.press('Escape')
await p.waitForTimeout(600)
await p.screenshot({ path: path.join(SHOTS, `${OUT}-pause.png`) })
const paused = await p.evaluate(() => !!window.__game.scene.getScene('Battle').scene.isPaused())
console.log('paused:', paused)

// 继续
await p.locator('[data-resume]').click()
await p.waitForTimeout(500)
const resumed = await p.evaluate(() => window.__game.scene.getScene('Battle').scene.isActive())
console.log('resumed:', resumed)

// HUD 技能栏
await p.screenshot({ path: path.join(SHOTS, `${OUT}-skills.png`), clip: { x: 0, y: 600, width: 360, height: 160 } })

await b.close()
