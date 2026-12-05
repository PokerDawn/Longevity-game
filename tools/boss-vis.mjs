import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
const errors = []
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
await page.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
await page.locator('[data-name]').fill('视野测')
await page.locator('[data-pwd]').fill('1234')
await page.locator('[data-go]').click(); await page.waitForTimeout(700)
await page.locator('[data-cls="tixiu"]').click(); await page.waitForTimeout(1800)
const b = await page.locator('canvas').boundingBox()
await page.mouse.click(b.x + b.width * 148/640, b.y + b.height * 268/360)
await page.waitForTimeout(2400)

await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  s.player.hpMax = 99999; s.player.hp = 99999
  for (const a of s.levelData.arenas) s.arenaCleared[a.index] = true
  s.clearWalls(); s.locked = null
  s.player.body.reset(s.levelData.bossArena.x + 80, 300)
})
await page.waitForTimeout(3200)

const check = async (label) => {
  const r = await page.evaluate(() => {
    const s = window.__game.scene.getScene('Battle')
    const v = s.cameras.main.worldView
    const bx = s.boss ? Math.round(s.boss.x) : null
    return { bossX: bx, arena: [Math.round(s.levelData.bossArena.x), Math.round(s.levelData.bossArena.width)],
      view: [Math.round(v.x), Math.round(v.right)],
      visible: bx !== null && bx >= v.x && bx <= v.right, bossHp: s.boss ? Math.round(s.boss.hp) : null,
      bossAlive: s.boss ? s.boss.alive : null }
  })
  console.log(label, JSON.stringify(r))
  return r
}
await check('生怪后')

// 玩家贴左墙
await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowLeft')
await page.waitForTimeout(400)
await check('玩家贴左墙')
await page.screenshot({ path: 'tools/shots/22-boss-left.png' })

// 玩家贴右墙
await page.keyboard.down('ArrowRight'); await page.waitForTimeout(2600); await page.keyboard.up('ArrowRight')
await page.waitForTimeout(400)
await check('玩家贴右墙')
await page.screenshot({ path: 'tools/shots/23-boss-right.png' })

console.log('errors', errors.length ? errors.slice(0,3).join('\n') : '(none)')
await browser.close()
