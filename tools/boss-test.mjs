import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
const errors = []
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message + ' | ' + (e.stack||'').split('\n')[1]))
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()) })

await page.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await page.waitForTimeout(1800)
await page.locator('[data-name]').fill('打Boss')
await page.locator('[data-pwd]').fill('1234')
await page.locator('[data-go]').click(); await page.waitForTimeout(700)
await page.locator('[data-cls="tixiu"]').click(); await page.waitForTimeout(1400)
const b = await page.locator('canvas').boundingBox()
await page.mouse.click(b.x + b.width * 68 / 640, b.y + b.height * 266 / 360)
await page.waitForSelector('[data-enter-level]', { timeout: 6000 })
await page.click('[data-enter-level]')
await page.waitForTimeout(2200)

// 传送到 Boss 场，并临时加强，专注验证流程
await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  s.player.hpMax = 99999; s.player.hp = 99999
  s.player.x = s.levelData.bossArena.x + 140
  s.player.y = 300
  for (const a of s.levelData.arenas) s.arenaCleared[a.index] = true
})
await page.waitForTimeout(3200)
await page.screenshot({ path: 'tools/shots/11-boss-spawn.png' })

const info = await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { boss: s.boss ? { name: s.boss.info.name, hp: Math.round(s.boss.hp), max: s.boss.hpMax } : null,
    locked: s.locked?.type ?? null, intro: s.locked?.intro }
})
console.log('boss state:', JSON.stringify(info))

// 打一会 Boss，看招式与预警
for (let i = 0; i < 20; i++) {
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(90); await page.keyboard.up('ArrowRight')
  await page.keyboard.press('KeyJ'); await page.waitForTimeout(120)
}
await page.waitForTimeout(600)
await page.screenshot({ path: 'tools/shots/12-boss-fight.png' })
console.log('after fight:', JSON.stringify(await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { bossHp: Math.round(s.boss?.hp ?? -1), playerHp: Math.round(s.player.hp), gauge: s.boss?.hitsTaken }
})))

// 直接击杀，验证斩杀演出与结算
await page.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  s.boss.hp = 1
  s.boss.takeDamage(50, { fromX: s.player.x, crit: true, knock: 0 })
})
await page.waitForTimeout(500)
await page.screenshot({ path: 'tools/shots/13-slash.png' })
await page.waitForTimeout(2600)
await page.screenshot({ path: 'tools/shots/14-result.png' })
const hasResult = await page.evaluate(() => !!document.querySelector('.result-panel'))
console.log('result panel:', hasResult)
console.log('save:', await page.evaluate(() => localStorage.getItem('wdcs_save_打Boss')))
console.log('errors:', errors.length ? errors.slice(0, 8).join('\n') : '(none)')
await browser.close()
