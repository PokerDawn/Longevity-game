import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const URL = 'http://127.0.0.1:5273/'
const SHOTS = path.resolve('tools/shots')
fs.mkdirSync(SHOTS, { recursive: true })

const logs = []
const errors = []

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })

page.on('console', (m) => {
  logs.push(`[${m.type()}] ${m.text()}`)
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))
page.on('requestfailed', (r) => errors.push('REQFAIL: ' + r.url() + ' ' + r.failure()?.errorText))

async function shot(name) {
  await page.screenshot({ path: path.join(SHOTS, name + '.png') })
  console.log('shot:', name)
}

try {
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 })
  await page.waitForTimeout(2500)
  await shot('01-login')

  // 注册
  const nameInput = page.locator('[data-name]')
  if (await nameInput.count()) {
    await nameInput.fill('青云子')
    await page.locator('[data-pwd]').fill('1234')
    await page.locator('[data-go]').click()
    await page.waitForTimeout(1200)
  }
  await shot('02-class')

  // 选体修
  const card = page.locator('[data-cls="tixiu"]')
  if (await card.count()) {
    await card.click()
    await page.waitForTimeout(2200)
  }
  await shot('03-map')

  // 点第一关
  const canvas = page.locator('canvas')
  const box = await canvas.boundingBox()
  console.log('canvas box:', JSON.stringify(box))

  // 地图节点在世界坐标 (152,244) → 画布内比例
  const toScreen = (gx, gy) => ({
    x: box.x + box.width * (gx / 640),
    y: box.y + box.height * (gy / 360)
  })

  const p1 = toScreen(152, 244)
  await page.mouse.click(p1.x, p1.y)
  await page.waitForTimeout(2600)
  await shot('04-battle-start')

  // 走两步 + 打
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(1600)
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(400)
  await shot('05-battle-walk')

  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('KeyJ')
    await page.waitForTimeout(150)
  }
  await shot('06-battle-attack')

  await page.keyboard.press('KeyU')
  await page.waitForTimeout(600)
  // 键位改版后：空格=怒气技，K=跳跃
  await page.keyboard.down('KeyK')
  await page.waitForTimeout(160)
  await page.keyboard.up('KeyK')
  await page.waitForTimeout(300)
  await shot('07-battle-skill')

  await page.waitForTimeout(2500)
  await shot('08-battle-later')

  // 输出状态
  const state = await page.evaluate(() => {
    const g = window.__game
    const b = g?.scene?.getScene('Battle')
    return {
      scenes: g?.scene?.scenes?.map((s) => s.scene.key + ':' + (s.scene.isActive() ? 'on' : 'off')),
      playerHp: b?.player ? Math.round(b.player.hp) : null,
      enemies: b?.enemies?.length ?? null,
      locked: b?.locked?.type ?? null,
      px: b?.player ? Math.round(b.player.x) : null
    }
  })
  console.log('STATE:', JSON.stringify(state))
} catch (e) {
  errors.push('SCRIPT: ' + e.message)
  await shot('99-error')
}

console.log('\n=== console errors ===')
console.log(errors.length ? errors.slice(0, 25).join('\n') : '(none)')

const warns = logs.filter((l) => l.startsWith('[warning]'))
if (warns.length) {
  console.log('\n=== warnings (first 8) ===')
  console.log(warns.slice(0, 8).join('\n'))
}

await browser.close()
