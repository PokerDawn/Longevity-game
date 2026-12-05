import { chromium } from 'playwright'
const SHOTS = 'tools/shots'
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()) })

await page.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await page.waitForTimeout(1800)
await page.locator('[data-name]').fill('战测')
await page.locator('[data-pwd]').fill('1234')
await page.locator('[data-go]').click()
await page.waitForTimeout(700)
await page.locator('[data-cls="tixiu"]').click()
await page.waitForTimeout(1400)
const b = await page.locator('canvas').boundingBox()
await page.mouse.click(b.x + b.width * 68 / 640, b.y + b.height * 266 / 360)
await page.waitForSelector('[data-enter-level]', { timeout: 6000 })
await page.click('[data-enter-level]')
await page.waitForTimeout(2200)
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowRight')
await page.waitForTimeout(600)

const st = () => page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  if (!s || !s.scene.isActive()) return null
  return { hp: Math.round(s.player.hp), px: Math.round(s.player.x), pstate: s.player.state,
    kills: s.killCount, locked: s.locked?.type ?? null,
    en: s.enemies.filter(e => e.alive).map(e => ({ hp: Math.round(e.hp), x: Math.round(e.x) })) }
})

console.log('start', JSON.stringify(await st()))

for (let i = 0; i < 70; i++) {
  const s = await st()
  if (!s) break
  if (s.en.length === 0) { console.log('wave cleared at iter', i); break }
  const t = s.en.reduce((a, c) => Math.abs(c.x - s.px) < Math.abs(a.x - s.px) ? c : a)
  const dx = t.x - s.px
  if (Math.abs(dx) > 44) {
    const key = dx > 0 ? 'ArrowRight' : 'ArrowLeft'
    await page.keyboard.down(key)
    await page.waitForTimeout(100)
    await page.keyboard.up(key)
  }
  await page.keyboard.press('KeyJ')
  await page.waitForTimeout(85)
}
console.log('after 70 iters', JSON.stringify(await st()))
await page.screenshot({ path: SHOTS + '/09-fight.png' })

// 再打一会，看能不能清波
for (let i = 0; i < 60; i++) {
  const s = await st()
  if (!s || s.en.length === 0) break
  const t = s.en.reduce((a, c) => Math.abs(c.x - s.px) < Math.abs(a.x - s.px) ? c : a)
  const dx = t.x - s.px
  if (Math.abs(dx) > 44) {
    const key = dx > 0 ? 'ArrowRight' : 'ArrowLeft'
    await page.keyboard.down(key); await page.waitForTimeout(110); await page.keyboard.up(key)
  }
  await page.keyboard.press('KeyJ')
  await page.waitForTimeout(85)
}
console.log('final', JSON.stringify(await st()))
await page.screenshot({ path: SHOTS + '/10-cleared.png' })
console.log('errors:', errors.length ? errors.slice(0,6).join('\n') : '(none)')
await browser.close()
