// P1 专项自动化验收脚本：验证九关大地图、首饰穿戴与重铸、0~100 受击保护值（剑修多段不秒保+大招0保护）、地区二/三进关与新怪动画
import { chromium } from 'playwright'
import path from 'node:path'

const URL = 'http://127.0.0.1:5273/'
const SHOTS = path.resolve('tools/shots')
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))

await page.goto(URL, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(400)

// 注入全关卡解锁测试存档（剑修 Lv5，带首饰与灵石）
await page.evaluate(() => {
  localStorage.clear()
  localStorage.setItem('wdcs_accounts', JSON.stringify({ p1tester: { pwd: '123', createdAt: Date.now() } }))
  localStorage.setItem('wdcs_session', 'p1tester')
  const cleared = {}
  for (const id of ['ql_1', 'ql_2', 'ql_3', 'lx_1', 'lx_2', 'lx_3', 'hf_1', 'hf_2']) {
    cleared[id] = { clears: 1, bestMs: 60000, bestRank: 'A' }
  }
  const save = {
    version: 5,
    cls: 'jianxiu',
    level: 5,
    exp: 0,
    gold: 8000,
    equip: {
      weapon: { slot: 'weapon', q: 3, region: 2, name: '落霞·流霜剑', atk: 54, def: 26, hp: 0, crit: 64, cls: 'jianxiu', enhance: 0, affixes: [{ key: 'armorPen', val: 0.16, text: '破防 +16%' }] },
      armor: { slot: 'armor', q: 3, region: 2, name: '落霞·鹤氅', atk: 0, def: 46, hp: 360, crit: 14, cls: 'jianxiu', enhance: 0, affixes: [] },
      accessory: null,
      fabao: null
    },
    fabao: { active: null, owned: {} },
    bag: [
      { slot: 'accessory', q: 3, region: 2, name: '烈阳珏', mainStat: 'crit', atk: 0, def: 0, hp: 0, mp: 0, crit: 74, cls: 'all', enhance: 0, affixes: [{ key: 'bossDmg', val: 0.14, text: '首领伤 +14%' }] }
    ],
    materials: { enhance_stone: 10, spirit_sand: 10, reforge_stone: 2 },
    consumables: {},
    skillLv: { U: 1, I: 1, O: 1, L: 1, ULT: 1 },
    cleared
  }
  localStorage.setItem('wdcs_save_p1tester', JSON.stringify(save))
})

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1400)

// 1. 截九关全景大地图，确认 9 个节点全部渲染
const mapInfo = await page.evaluate(() => {
  const ms = window.__game.scene.getScene('Map')
  return { markers: ms?.markers?.length || 0, hasWorldBg: window.__game.textures.exists('bg_map_world_px') }
})
await page.screenshot({ path: path.join(SHOTS, 'p1-world-map.png') })
if (mapInfo.markers !== 9) throw new Error('Expected 9 map markers, got ' + mapInfo.markers)
if (!mapInfo.hasWorldBg) throw new Error('Missing bg_map_world_px texture')

// 2. 测试背包穿戴首饰 + 炼丹炉「词条洗练」重铸首饰主属性
await page.keyboard.press('KeyB')
await page.waitForSelector('.zm-cell[data-idx="0"]', { timeout: 6000 })
await page.click('.zm-cell[data-idx="0"]')
await page.click('[data-equip]')
await page.waitForTimeout(250)
await page.click('[data-close]')
await page.waitForTimeout(450)

await page.keyboard.press('KeyR')
await page.waitForSelector('.zm-fur-tabs', { timeout: 6000 })
await page.click('[data-ftab="reforge"]')
await page.waitForTimeout(250)
// 选中首饰（第 3 个候选或包含 data-recast-acc）
const cands = await page.locator('[data-cand]').count()
let foundRecast = false
for (let i = 0; i < cands; i++) {
  await page.click(`[data-cand="${i}"]`)
  await page.waitForTimeout(150)
  if (await page.locator('[data-recast-acc]').count() > 0) {
    await page.click('[data-recast-acc]')
    await page.waitForTimeout(200)
    const msg = await page.locator('.zm-fur-result').innerText()
    if (!msg.includes('重铸成功')) throw new Error('Recast failed: ' + msg)
    foundRecast = true
    break
  }
}
if (!foundRecast) throw new Error('Accessory recast button not found in furnace reforge tab')
await page.click('[data-close]')
await page.waitForTimeout(450)

// 3. 点击 1-3 崖顶节点，验证弹出关卡情报与怪物详情（不直接进关）
const box = await page.locator('canvas').boundingBox()
await page.mouse.click(box.x + box.width * 174 / 640, box.y + box.height * 142 / 360)
await page.waitForSelector('.zm-lv-win', { timeout: 6000 })
// 点击石傀查看怪物详情并截图
await page.click('.zm-lv-mon[data-mon="golem"]')
await page.waitForTimeout(200)
const golemText = await page.locator('.zm-mon-detail').innerText()
if (!golemText.includes('石傀') || !golemText.includes('气血')) throw new Error('Monster detail missing golem info')
await page.screenshot({ path: path.join(SHOTS, 'p1-level-preview.png') })
// 点「踏入此关」真正进入 1-3 验证石傀受击僵直打断
await page.click('[data-enter-level]')
await page.waitForTimeout(1500)

const golemStagger = await page.evaluate(() => {
  const bs = window.__game.scene.getScene('Battle')
  const g = bs.summonEnemy('golem', bs.player.x + 70, 300)
  g.facing = -1
  g.startAttack(g.info.attack, bs.player)
  const beforeState = g.state
  // 正面打石傀，验证仍被正常打断并进入 hurt 僵直
  g.takeDamage(40, { fromX: bs.player.x, knock: 60, poise: 8 })
  return { beforeState, afterState: g.state, hurtT: g.hurtT }
})
if (golemStagger.afterState !== 'hurt' || golemStagger.hurtT < 250) {
  throw new Error('Golem stagger failed: ' + JSON.stringify(golemStagger))
}

// 4. 切换到地区二（落霞谷 2-1），测试 0~100 受击保护值（剑修万剑归宗 + 大招不秒保）
await page.evaluate(() => {
  const bs = window.__game.scene.getScene('Battle')
  const ms = window.__game.scene.getScene('Map')
  bs.scene.restart({ level: ms.markers[3].lv })
})
await page.waitForTimeout(1400)
await page.screenshot({ path: path.join(SHOTS, 'p1-luoxia-battle.png') })

const poiseCheck = await page.evaluate(() => {
  const bs = window.__game.scene.getScene('Battle')
  const boss = bs.summonEnemy('bat', bs.player.x + 80, 300)
  boss.hp = 99999; boss.hpMax = 99999
  // 模拟剑修万剑归宗 6 跳（每跳 poise=4 -> 24）+ 大招天外飞仙 10 跳（每跳 poise=0 -> 仍为 24！）
  for (let i = 0; i < 6; i++) boss.takeDamage(50, { fromX: bs.player.x, poise: 4 })
  const afterOrbit = boss.poise
  for (let i = 0; i < 10; i++) boss.takeDamage(50, { fromX: bs.player.x, poise: 0 })
  const afterUlt = boss.poise
  return { afterOrbit, afterUlt, invuln: boss.invuln, texOk: bs.textures.exists('bat_f0') }
})
if (poiseCheck.afterOrbit !== 24 || poiseCheck.afterUlt !== 24 || poiseCheck.invuln > 0) {
  throw new Error('Poise protection failed: ' + JSON.stringify(poiseCheck))
}
if (!poiseCheck.texOk) throw new Error('Missing bat_f0 2x2 anim texture')

// 4. 进入地区三最终关（黑风林 3-3 黑风寨），验证背景与新怪贴图加载
await page.evaluate(() => {
  const bs = window.__game.scene.getScene('Battle')
  const ms = window.__game.scene.getScene('Map')
  // 直接用 LEVELS[8] 重启 Battle
  bs.scene.restart({ level: ms.markers[8].lv })
})
await page.waitForTimeout(1400)
await page.screenshot({ path: path.join(SHOTS, 'p1-heifeng-battle.png') })

const r3Ok = await page.evaluate(() => {
  const bs = window.__game.scene.getScene('Battle')
  return {
    regionId: bs.regionId,
    hasBanditAnim: bs.textures.exists('bandit_f0'),
    hasLordAnim: bs.textures.exists('bandit_lord_f0')
  }
})
if (r3Ok.regionId !== 3 || !r3Ok.hasBanditAnim || !r3Ok.hasLordAnim) {
  throw new Error('Region 3 assets missing: ' + JSON.stringify(r3Ok))
}

console.log('P1 ALL CHECKS PASSED!', { mapInfo, poiseCheck, r3Ok, errors: errors.length ? errors : '(none)' })
await browser.close()
if (errors.length) process.exit(1)
