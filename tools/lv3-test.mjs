import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
const errors = []
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
await page.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
await page.locator('[data-name]').fill('三关测')
await page.locator('[data-pwd]').fill('1234')
await page.locator('[data-go]').click(); await page.waitForTimeout(700)
await page.locator('[data-cls="tixiu"]').click(); await page.waitForTimeout(1500)

// 解锁前两关
await page.evaluate(() => {
  const k = 'wdcs_save_三关测'
  const sv = JSON.parse(localStorage.getItem(k))
  sv.cleared = { ql_1: { clears: 1, bestMs: 60000, bestRank: 'A' }, ql_2: { clears: 2, bestMs: 50000, bestRank: 'S' } }
  localStorage.setItem(k, JSON.stringify(sv))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(2200)
await page.screenshot({ path: 'tools/shots/30-map-unlocked.png' })

// 点崖顶（第三关）
const b = await page.locator('canvas').boundingBox()
await page.mouse.click(b.x + b.width * 504/640, b.y + b.height * 60/360)
await page.waitForTimeout(2400)
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowRight')
await page.waitForTimeout(900)
await page.screenshot({ path: 'tools/shots/31-lv3-wave.png' })

// 跳到 Boss
await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  s.player.hpMax = 99999; s.player.hp = 99999
  for (const a of s.levelData.arenas) s.arenaCleared[a.index] = true
  s.clearWalls(); s.locked = null; s.enemies.forEach(e => e.die())
  s.player.body.reset(s.levelData.bossArena.x + 90, 300)
})
await page.waitForTimeout(3600)
await page.screenshot({ path: 'tools/shots/32-lv3-boss.png' })
console.log('arena:', await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  const v = s.cameras.main.worldView
  return { boss: s.boss?.info.name, bx: Math.round(s.boss?.x ?? 0), view: [Math.round(v.x), Math.round(v.right)] }
}))
console.log('errors', errors.length ? errors.slice(0,3).join('\n') : '(none)')
await browser.close()
