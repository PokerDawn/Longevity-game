// 三职业冒烟：选职业 → 进关 → 二段跳 / 技能 / 怒气技，输出状态并截图
import { chromium } from 'playwright'
import path from 'node:path'

const SHOTS = path.resolve('tools/shots')
const cls = process.argv[2] || 'tixiu'
const tag = `cls-${cls}`

const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
const errs = []
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()) })

await p.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await p.waitForTimeout(2000)

const n = p.locator('[data-name]')
if (await n.count()) {
  await n.fill('试' + cls)
  await p.locator('[data-pwd]').fill('1234')
  await p.locator('[data-go]').click()
  await p.waitForTimeout(1200)
}
const card = p.locator(`[data-cls="${cls}"]`)
console.log('class cards:', await p.locator('.class-card').count())
await card.click()
await p.waitForTimeout(2200)
await p.screenshot({ path: path.join(SHOTS, `${tag}-map.png`) })

const box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + 68 * 2, box.y + 266 * 2)
await p.waitForSelector('[data-enter-level]', { timeout: 6000 })
await p.click('[data-enter-level]')
await p.waitForTimeout(2200)

const before = await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { cls: s.player.clsId, x: Math.round(s.player.x), y: Math.round(s.player.y), hp: s.player.hpMax, ult: s.player.ultDef.id }
})
await p.screenshot({ path: path.join(SHOTS, `${tag}-battle.png`) })

// 二段跳：先按住 K 起跳（松得太快会被"可变跳跃高度"切短），空中再按一次
await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  window.__minY = s.player.y
  const t0 = performance.now()
  const tick = () => {
    window.__minY = Math.min(window.__minY, s.player.y)
    if (performance.now() - t0 < 1600) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
await p.keyboard.down('KeyK')
await p.waitForTimeout(260)
await p.keyboard.up('KeyK')
await p.waitForTimeout(140)
await p.keyboard.down('KeyK')
await p.waitForTimeout(200)
await p.keyboard.up('KeyK')
await p.waitForTimeout(900)
const peak = await p.evaluate(() => Math.round(window.__minY))
const air = 0

// 技能：U / I / O / L（测试前先解锁技能以验证各招式特效与大招）
await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  s.player.skillLv = { U: 1, I: 1, O: 1, L: 1, ULT: 1 }
})
for (const k of ['KeyU', 'KeyI', 'KeyO', 'KeyL']) {
  await p.keyboard.press(k)
  await p.waitForTimeout(420)
}
await p.screenshot({ path: path.join(SHOTS, `${tag}-skills.png`) })

// 走近怪堆，普攻打一波，确认这个职业真的能造成伤害
await p.keyboard.down('ArrowRight')
await p.waitForTimeout(2000)
await p.keyboard.up('ArrowRight')
await p.waitForTimeout(500)
for (let i = 0; i < 34; i++) {
  await p.keyboard.press('KeyJ')
  await p.waitForTimeout(150)
}
await p.screenshot({ path: path.join(SHOTS, `${tag}-fight.png`) })
const fight = await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return {
    kills: s.killCount,
    enemies: s.enemies.filter((e) => e.alive).map((e) => Math.round(e.hp)),
    playerHp: Math.round(s.player.hp)
  }
})
console.log('fight:', JSON.stringify(fight))

// 怒气技：直接充满
const ultRes = await p.evaluate(async () => {
  const s = window.__game.scene.getScene('Battle')
  s.player.rage = 100
  s.player.mp = s.player.mpMax
  return { rage: s.player.rage }
})
await p.keyboard.press('Space')
await p.waitForTimeout(450)
await p.screenshot({ path: path.join(SHOTS, `${tag}-ult.png`) })
const after = await p.evaluate(() => {
  const s = window.__game.scene.getScene('Battle')
  return { state: s.player.state, ultT: Math.round(s.player.ultT), rage: Math.round(s.player.rage) }
})

console.log(JSON.stringify({ before, jumpYAfterTwoPresses: air, jumpPeak: peak, ultRes, after, errs }, null, 1))
await b.close()
