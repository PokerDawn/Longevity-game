// 菜单验收：暂停面板的「返回山门 / 重打本关 / 继续」与 HUD 上的门按钮
import { chromium } from 'playwright'
import path from 'node:path'

const SHOTS = path.resolve('tools/shots')
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
const errs = []
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()) })

const active = () => p.evaluate(() =>
  window.__game.scene.scenes.filter((s) => s.scene.isActive()).map((s) => s.scene.key))

await p.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await p.waitForTimeout(2000)
const n = p.locator('[data-name]')
if (await n.count()) {
  await n.fill('菜单' + Math.floor(Math.random() * 99))
  await p.locator('[data-pwd]').fill('1234')
  await p.locator('[data-go]').click()
  await p.waitForTimeout(1200)
}
await p.locator('[data-cls="tixiu"]').click()
await p.waitForTimeout(2200)
const box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + 304, box.y + 488)
await p.waitForTimeout(2400)
console.log('进关后:', await active())

// 1) Esc → 返回山门
await p.keyboard.press('Escape')
await p.waitForTimeout(500)
console.log('暂停中:', await active(), '面板:', await p.locator('.pause-panel').count())
await p.screenshot({ path: path.join(SHOTS, 'menu-pause.png') })
await p.locator('[data-map]').click()
await p.waitForTimeout(1400)
console.log('点返回山门后:', await active(), '战斗场景 paused?', await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { paused: s.scene.isPaused(), active: s.scene.isActive() }
}))
await p.screenshot({ path: path.join(SHOTS, 'menu-back-to-map.png') })

// 2) 再进关 → Esc → 重打本关
await p.waitForTimeout(600)
await p.mouse.click(box.x + 304, box.y + 488)
await p.waitForTimeout(2400)
console.log('再次进关:', await active())
await p.keyboard.press('Escape')
await p.waitForTimeout(400)
await p.locator('[data-retry]').click()
await p.waitForTimeout(1800)
console.log('重打本关后:', await active(), await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { paused: s.scene.isPaused(), px: Math.round(s.player?.x ?? -1), hp: Math.round(s.player?.hp ?? -1) }
}))

// 3) Esc → 继续
await p.keyboard.press('Escape')
await p.waitForTimeout(400)
await p.locator('[data-resume]').click()
await p.waitForTimeout(600)
console.log('继续后:', await active(), await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { paused: s.scene.isPaused(), finished: s.finished }
}))

// 4) HUD 的门按钮（未暂停状态）
const door = p.locator('.bh-btn[data-act="map"]')
await door.click()
await p.waitForTimeout(1400)
console.log('HUD 门按钮后:', await active())

console.log('errs:', errs)
await b.close()
