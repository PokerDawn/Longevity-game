// 普攻三段验收：逐段强制出招，在判定帧冻结截图（三个职业各一套）
import { chromium } from 'playwright'
import path from 'node:path'

const SHOTS = path.resolve('tools/shots')
const cls = process.argv[2] || 'tixiu'

const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1280, height: 760 } })
const errs = []
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()) })

await p.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await p.waitForTimeout(2000)
const n = p.locator('[data-name]')
if (await n.count()) {
  await n.fill('普攻' + cls + String(Date.now()).slice(-4))
  await p.locator('[data-pwd]').fill('1234')
  await p.locator('[data-go]').click()
  await p.waitForTimeout(1200)
}
await p.locator(`[data-cls="${cls}"]`).click()
await p.waitForTimeout(2200)
const box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + 304, box.y + 488)
await p.waitForTimeout(2400)
await p.keyboard.down('ArrowRight')
await p.waitForTimeout(1650)
await p.keyboard.up('ArrowRight')
await p.waitForTimeout(600)

const freeze = async (file) => {
  await p.evaluate(() => window.__game.scene.getScene('Battle').scene.pause())
  await p.waitForTimeout(110)
  await p.screenshot({ path: path.join(SHOTS, file) })
  await p.evaluate(() => window.__game.scene.getScene('Battle').scene.resume())
}

for (let stage = 0; stage < 3; stage++) {
  const st = await p.evaluate((i) => {
    const s = window.__game.scene.getScene('Battle')
    s.player.invuln = 9999
    s.player.state = 'idle'
    s.player.atkBuffer = 0
    s.player.startAttack(s.player.clsDef.atk[i], i, false)
    return s.player.clsDef.atk[i].startup
  }, stage)
  await p.waitForTimeout(st + 110)
  await freeze(`atk-${cls}-${stage + 1}.png`)
  await p.waitForTimeout(900)
}

// 上挑（↑+J）走真实输入
await p.evaluate(() => { const s = window.__game.scene.getScene('Battle'); s.player.state = 'idle' })
await p.keyboard.down('KeyW')
await p.waitForTimeout(60)
await p.keyboard.press('KeyJ')
await p.waitForTimeout(190)
await freeze(`atk-${cls}-up.png`)
await p.keyboard.up('KeyW')

console.log(JSON.stringify({ errs }))
await b.close()
