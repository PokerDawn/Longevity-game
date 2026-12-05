import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const URL = 'http://127.0.0.1:5273/'
const SHOTS = path.resolve('tools/shots')
fs.mkdirSync(SHOTS, { recursive: true })
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n')[1]))
page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()) })

const shot = async (n) => { await page.screenshot({ path: path.join(SHOTS, n + '.png') }); console.log('shot', n) }
const box = async () => page.locator('canvas').boundingBox()

async function state() {
  return page.evaluate(() => {
    const b = window.__game.scene.getScene('Battle')
    if (!b || !b.scene.isActive()) return { active: false }
    return {
      hp: Math.round(b.player?.hp ?? 0),
      hpMax: b.player?.hpMax,
      mp: Math.round(b.player?.mp ?? 0),
      rage: Math.round(b.player?.rage ?? 0),
      enemies: b.enemies.filter(e => e.alive).map(e => ({ n: e.info.id, hp: Math.round(e.hp), max: e.hpMax, x: Math.round(e.x) })),
      locked: b.locked?.type ?? null,
      px: Math.round(b.player?.x ?? 0),
      kills: b.killCount,
      state: b.player?.state
    }
  })
}

try {
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 })
  await page.waitForTimeout(2200)
  await shot('01-login')
  await page.locator('[data-name]').fill('青云子')
  await page.locator('[data-pwd]').fill('1234')
  await page.locator('[data-go]').click()
  await page.waitForTimeout(900)
  await shot('02-class')
  await page.locator('[data-cls="tixiu"]').click()
  await page.waitForTimeout(1600)
  await shot('03-map')

  const b = await box()
  await page.mouse.click(b.x + b.width * 152 / 640, b.y + b.height * 244 / 360)
  await page.waitForTimeout(2400)
  await shot('04-battle-start')
  console.log('enter:', JSON.stringify(await state()))

  // 走到第一波
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(1400)
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(500)
  console.log('locked:', JSON.stringify(await state()))
  await shot('05-locked')

  // 面向最近的敌人并连打
  for (let round = 0; round < 26; round++) {
    const s = await state()
    if (!s.enemies || s.enemies.length === 0) break
    const target = s.enemies.reduce((a, c) => Math.abs(c.x - s.px) < Math.abs(a.x - s.px) ? c : a)
    const dx = target.x - s.px
    if (Math.abs(dx) > 46) {
      const key = dx > 0 ? 'ArrowRight' : 'ArrowLeft'
      await page.keyboard.down(key)
      await page.waitForTimeout(Math.min(420, Math.abs(dx) * 2))
      await page.keyboard.up(key)
    }
    await page.keyboard.press('KeyJ')
    await page.waitForTimeout(110)
    await page.keyboard.press('KeyJ')
    await page.waitForTimeout(110)
    await page.keyboard.press('KeyJ')
    await page.waitForTimeout(360)
    if (round === 3) await shot('06-combat')
  }
  console.log('after fight:', JSON.stringify(await state()))
  await shot('07-after-fight')

  // 技能
  await page.keyboard.press('KeyU')
  await page.waitForTimeout(500)
  await shot('08-skill')

  // 检查是否能清完一波
  const s2 = await state()
  console.log('wave check:', JSON.stringify(s2))
} catch (e) {
  errors.push('SCRIPT: ' + e.message)
  await shot('99-error')
}

console.log('\n=== errors ===')
console.log(errors.length ? errors.slice(0, 12).join('\n') : '(none)')
await browser.close()
