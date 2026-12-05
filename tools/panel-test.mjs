// 地图功能面板验收：背包 / 技能升级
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
  await n.fill('面板' + cls)
  await p.locator('[data-pwd]').fill('1234')
  await p.locator('[data-go]').click()
  await p.waitForTimeout(1200)
}
await p.locator(`[data-cls="${cls}"]`).click()
await p.waitForTimeout(2200)

// 塞点装备和灵石进去（凑够 4 件：1 件穿戴，3 件进炼丹炉合成法宝）
await p.evaluate(() => {
  const name = localStorage.getItem('wdcs_session')
  const key = 'wdcs_save_' + name
  const s = JSON.parse(localStorage.getItem(key))
  s.level = 5
  s.gold = 6800
  s.bag = [
    { slot: 'weapon', q: 2, name: '裂石碑手', atk: 24, def: 11, hp: 0, crit: 0 },
    { slot: 'armor', q: 3, name: '镇山甲', atk: 0, def: 29, hp: 225, crit: 0 },
    { slot: 'weapon', q: 1, name: '青纹护手', atk: 16, def: 7, hp: 0, crit: 0 },
    { slot: 'armor', q: 1, name: '硬革护心', atk: 0, def: 13, hp: 95, crit: 0 }
  ]
  localStorage.setItem(key, JSON.stringify(s))
  window.__game.scene.getScene('Map').scene.restart()
})
await p.waitForTimeout(1200)

await p.keyboard.press('KeyB')
await p.waitForTimeout(700)
await p.screenshot({ path: path.join(SHOTS, `panel-bag-${cls}.png`) })

// 点第一件，看详情
await p.locator('.zm-cell').first().click()
await p.waitForTimeout(300)
await p.screenshot({ path: path.join(SHOTS, `panel-bag-${cls}-detail.png`) })

// 穿戴
await p.locator('[data-equip]').click()
await p.waitForTimeout(400)
const afterEquip = await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('wdcs_save_' + localStorage.getItem('wdcs_session')))
  return { weapon: s.equip.weapon?.name, bag: s.bag.map((i) => i.name), fabaoActive: s.fabao?.active }
})

// 关闭背包后按 R 从大地图独立入口打开炼丹炉：放入 3 件装备开炉炼宝，然后打开法宝 UI 升级
await p.locator('[data-close]').click()
await p.waitForTimeout(400)
await p.keyboard.press('KeyR')
await p.waitForTimeout(300)
await p.locator('[data-fpick="0"]').click()
await p.locator('[data-fpick="1"]').click()
await p.locator('[data-fpick="2"]').click()
await p.waitForTimeout(200)
await p.screenshot({ path: path.join(SHOTS, `panel-furnace-${cls}.png`) })
await p.locator('[data-forge]').click()
await p.waitForTimeout(300)
// v4：炼成法宝存入背包，前往背包穿戴后打开法宝界面用秘境灵砂升级
await p.locator('[data-open-bag]').click()
await p.waitForTimeout(300)
await p.locator('.zm-cell[data-idx="0"]').click()
await p.waitForTimeout(200)
await p.locator('[data-equip]').click()
await p.waitForTimeout(250)
await p.locator('[data-close]').click()
await p.waitForTimeout(500)
await p.evaluate(() => {
  const k = 'wdcs_save_' + localStorage.getItem('wdcs_session')
  const s = JSON.parse(localStorage.getItem(k))
  s.materials = Object.assign(s.materials || {}, { spirit_sand: 10 })
  localStorage.setItem(k, JSON.stringify(s))
  const ms = window.__game.scene.getScene('Map')
  if (ms?.save) ms.save.materials = Object.assign(ms.save.materials || {}, { spirit_sand: 10 })
})
await p.keyboard.press('KeyF')
await p.waitForTimeout(400)
await p.screenshot({ path: path.join(SHOTS, `panel-fabao-${cls}.png`) })
await p.locator('[data-fb-up]').click()
await p.waitForTimeout(300)

await p.locator('[data-close]').click()
await p.waitForTimeout(600)
await p.keyboard.press('KeyT')
await p.waitForTimeout(700)
await p.screenshot({ path: path.join(SHOTS, `panel-skill-${cls}.png`) })

// 参悟 I 技能 + 升级 U 技能，并确认仍在 Map 场景未穿透进 Battle
const before = await p.evaluate(() => JSON.parse(localStorage.getItem('wdcs_save_' + localStorage.getItem('wdcs_session'))).skillLv)
await p.locator('.zm-sk-row[data-slot="I"] [data-act]').click()
await p.waitForTimeout(300)
await p.locator('.zm-sk-row[data-slot="U"] [data-act]').click()
await p.waitForTimeout(400)
const after = await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('wdcs_save_' + localStorage.getItem('wdcs_session')))
  const mapActive = window.__game.scene.isActive('Map')
  return { skillLv: s.skillLv, fabaoLv: s.equip?.fabao?.lv, gold: s.gold, mapActive }
})
await p.screenshot({ path: path.join(SHOTS, `panel-skill-${cls}-up.png`) })

// 关闭技能面板后，点击大地图第一关建筑，验证可以正常进关！
await p.locator('[data-close]').click()
await p.waitForTimeout(450)
const box = await p.locator('canvas').boundingBox()
await p.mouse.click(box.x + box.width * 68 / 640, box.y + box.height * 266 / 360)
await p.waitForSelector('[data-enter-level]', { timeout: 6000 })
await p.click('[data-enter-level]')
await p.waitForTimeout(1200)
const enteredBattle = await p.evaluate(() => window.__game.scene.isActive('Battle'))

console.log(JSON.stringify({ afterEquip, before, after, enteredBattle, errs }, null, 1))
await b.close()
