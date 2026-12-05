// 验收 6 阶品质光框（绿蓝紫金红黑）与真实装备/法宝/材料贴图
import { chromium } from 'playwright'
import path from 'node:path'

const URL = 'http://127.0.0.1:5273/'
const SHOTS = path.resolve('tools/shots')
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))
page.on('requestfailed', (r) => errors.push('REQFAIL: ' + r.url()))

await page.goto(URL, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(400)

await page.evaluate(() => {
  localStorage.clear()
  localStorage.setItem('wdcs_accounts', JSON.stringify({ iconTest: { pwd: '123', createdAt: Date.now() } }))
  localStorage.setItem('wdcs_session', 'iconTest')
  const save = {
    version: 5,
    cls: 'jianxiu',
    level: 10,
    exp: 0,
    gold: 9999,
    equip: {
      weapon: { slot: 'weapon', q: 0, region: 1, name: '青锋剑', atk: 10, def: 4, hp: 0, crit: 8, cls: 'jianxiu', enhance: 0, affixes: [] },
      armor: { slot: 'armor', q: 0, region: 1, name: '青云剑衣', atk: 0, def: 8, hp: 55, crit: 2, cls: 'jianxiu', enhance: 0, affixes: [] },
      accessory: { slot: 'accessory', q: 3, region: 2, name: '烈阳仙珏', mainStat: 'crit', atk: 0, def: 0, hp: 0, mp: 0, crit: 74, cls: 'all', enhance: 2, affixes: [] },
      fabao: { uid: 'fb1', slot: 'fabao', fabaoId: 'spirit_tower', name: '太虚镇岳塔', lv: 3, growth: 2.1, elem: 'metal', q: 5 }
    },
    fabao: { active: null, owned: {} },
    bag: [
      { slot: 'weapon', q: 0, region: 1, name: '青锋剑', atk: 10, def: 4, hp: 0, crit: 8, cls: 'jianxiu', enhance: 0, affixes: [] },
      { slot: 'weapon', q: 1, region: 1, name: '秋水剑', atk: 16, def: 7, hp: 0, crit: 16, cls: 'jianxiu', enhance: 1, affixes: [] },
      { slot: 'weapon', q: 2, region: 2, name: '落霞·断云剑', atk: 38, def: 18, hp: 0, crit: 45, cls: 'jianxiu', enhance: 3, affixes: [] },
      { slot: 'weapon', q: 3, region: 2, name: '落霞·天外仙剑', atk: 54, def: 26, hp: 0, crit: 64, cls: 'jianxiu', enhance: 5, affixes: [] },
      { slot: 'weapon', q: 4, region: 3, name: '黑风·赤霄神剑', atk: 123, def: 56, hp: 0, crit: 143, cls: 'jianxiu', enhance: 7, affixes: [] },
      { slot: 'weapon', q: 5, region: 3, name: '黑风·太渊玄剑', atk: 169, def: 77, hp: 0, crit: 195, cls: 'jianxiu', enhance: 10, affixes: [] },
      { slot: 'armor', q: 1, region: 1, name: '轻雾战衣', atk: 0, def: 13, hp: 95, crit: 4, cls: 'jianxiu', enhance: 0, affixes: [] },
      { slot: 'armor', q: 3, region: 2, name: '落霞·无尘仙衣', atk: 0, def: 46, hp: 360, crit: 14, cls: 'jianxiu', enhance: 0, affixes: [] },
      { slot: 'armor', q: 5, region: 3, name: '黑风·太虚玄衣', atk: 0, def: 141, hp: 1126, crit: 46, cls: 'jianxiu', enhance: 0, affixes: [] },
      { slot: 'accessory', q: 4, region: 3, name: '血月神珮', mainStat: 'mp', atk: 0, def: 0, hp: 0, mp: 294, crit: 0, cls: 'all', enhance: 0, affixes: [] },
      { uid: 'fb2', slot: 'fabao', fabaoId: 'pearl_umbrella', name: '青岚翠罗伞', lv: 1, growth: 1.6, elem: 'wood', q: 2 },
      { uid: 'fb3', slot: 'fabao', fabaoId: 'jade_gourd', name: '赤霞养魂葫', lv: 1, growth: 1.9, elem: 'fire', q: 4 }
    ],
    materials: { enhance_stone: 12, spirit_sand: 15, breakthrough_pill: 2, reforge_stone: 5, protect_talisman: 3 },
    consumables: {},
    skillLv: { U: 1, I: 1, O: 1, L: 1, ULT: 1 },
    cleared: {}
  }
  localStorage.setItem('wdcs_save_iconTest', JSON.stringify(save))
})

await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__game?.scene?.isActive('Map'), { timeout: 15000 })
await page.waitForTimeout(400)
await page.keyboard.press('KeyB')
await page.waitForSelector('.zm-cell.q-black', { timeout: 6000 })
await page.waitForTimeout(500)
await page.screenshot({ path: path.join(SHOTS, 'items-6tier-bag.png') })
console.log('ITEMS 6-TIER SHOT DONE, errors:', errors.length ? errors : '(none)')
await browser.close()
if (errors.length) process.exit(1)
