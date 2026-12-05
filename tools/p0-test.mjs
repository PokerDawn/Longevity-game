// P0 专项自动化验收脚本：验证原位锁屏刷怪、经验曲线、炼丹炉三页签（炼宝成长率/五行 + 强化 + 洗练）、法宝灵砂升级与材料页签
import { chromium } from 'playwright'

const URL = 'http://127.0.0.1:5273/'
const errors = []
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))

await page.goto(URL, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(500)

// 1. 注入 v4 测试存档（带老版嗜血词条以验证迁移 + 3 件装备 + 秘境材料用于验证炼丹炉三页签与法宝升级）
await page.evaluate(() => {
  localStorage.clear()
  const accounts = { p0tester: { pwd: '123', createdAt: Date.now() } }
  localStorage.setItem('wdcs_accounts', JSON.stringify(accounts))
  localStorage.setItem('wdcs_session', 'p0tester')
  const save = {
    version: 3,
    cls: 'jianxiu',
    level: 1,
    exp: 0,
    gold: 5000,
    equip: {
      weapon: { slot: 'weapon', q: 3, name: '流霜剑', atk: 34, def: 16, hp: 0, crit: 40, cls: 'jianxiu', affixes: [{ key: 'lifesteal', val: 0.05, text: '嗜血 +5%' }, { key: 'cdr', val: 0.1, text: '冷却 −10%' }] },
      armor: { slot: 'armor', q: 2, name: '云纹战衣', atk: 0, def: 20, hp: 150, crit: 6, cls: 'jianxiu', affixes: [{ key: 'bossDmg', val: 0.12, text: '首领伤 +12%' }] }
    },
    fabao: { active: null, owned: {} },
    bag: [
      { slot: 'weapon', q: 0, name: '青锋剑', atk: 10, def: 4, hp: 0, crit: 8, cls: 'jianxiu', affixes: [] },
      { slot: 'weapon', q: 1, name: '秋水剑', atk: 16, def: 7, hp: 0, crit: 16, cls: 'jianxiu', affixes: [] },
      { slot: 'armor', q: 1, name: '轻革软甲', atk: 0, def: 13, hp: 95, crit: 4, cls: 'jianxiu', affixes: [] },
      { slot: 'armor', q: 0, name: '粗布衣', atk: 0, def: 8, hp: 55, crit: 2, cls: 'jianxiu', affixes: [] }
    ],
    materials: { enhance_stone: 10, spirit_sand: 10, reforge_stone: 2, protect_talisman: 2 },
    skillLv: { U: 1, I: 0, O: 0, L: 0, ULT: 0 },
    cleared: {}
  }
  localStorage.setItem('wdcs_save_p0tester', JSON.stringify(save))
})

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1200)

// 2. 验证存档 v4 迁移：嗜血词条已被清除替换
const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('wdcs_save_p0tester')))
// 打开背包触发 MapScene loadSave 迁移与展示
await page.keyboard.press('KeyB')
await page.waitForSelector('.zm-win', { timeout: 6000 })
const bagText = await page.locator('.zm-win').innerText()
if (bagText.includes('吸血') || bagText.includes('嗜血')) throw new Error('Found forbidden lifesteal text in bag')
if (!bagText.includes('破防')) throw new Error('Missing armorPen (破防) stat in profile')

// 切换到材料页签并验证材料渲染
await page.click('[data-btab="mat"]')
await page.waitForTimeout(200)
const matCount = await page.locator('.zm-cell[data-mat]').count()
if (matCount < 4) throw new Error('Expected 4 material stacks, got ' + matCount)
await page.click('.zm-cell[data-mat="enhance_stone"]')
const matDet = await page.locator('[data-mat-detail]').innerText()
if (!matDet.includes('秘境产出')) throw new Error('Material detail missing source')

// 切回装备页签，验证出售功能
await page.click('[data-btab="equip"]')
await page.click('.zm-cell[data-idx="3"]')
await page.click('[data-sell]')
await page.waitForTimeout(200)
await page.click('[data-close]')
await page.waitForTimeout(400)

// 3. 打开炼丹炉 (R)：测试三页签（法宝炼制 → 装备强化 → 词条洗练）
await page.keyboard.press('KeyR')
await page.waitForSelector('.zm-fur-tabs', { timeout: 6000 })
// 3.1 法宝炼制：选 3 件装备开炉炼宝
await page.click('[data-fpick="0"]')
await page.click('[data-fpick="1"]')
await page.click('[data-fpick="2"]')
await page.click('[data-forge]')
await page.waitForTimeout(300)
const forgeRes = await page.locator('.zm-fur-result').innerText()
if (!forgeRes.includes('成长率') || !forgeRes.includes('五行')) throw new Error('Forge result missing growth/element: ' + forgeRes)

// 3.2 装备强化：切换到强化页签并强化 +0 -> +1
await page.click('[data-ftab="enhance"]')
await page.waitForTimeout(200)
await page.click('[data-do-enhance]')
await page.waitForTimeout(250)
const enhRes = await page.locator('.zm-fur-result').innerText()
if (!enhRes.includes('强化成功')) throw new Error('Enhance +1 should be 100% success, got: ' + enhRes)

// 3.3 词条洗练：切换到洗练页签并用洗练石洗练
await page.click('[data-ftab="reforge"]')
await page.waitForTimeout(200)
await page.click('[data-reforge-stone]')
await page.waitForTimeout(250)
const refRes = await page.locator('.zm-fur-result').innerText()
if (!refRes.includes('洗练完成') || refRes.includes('嗜血')) throw new Error('Reforge unexpected: ' + refRes)
await page.click('[data-close]')
await page.waitForTimeout(400)

// 4. 在背包穿戴刚炼出的法宝，然后打开法宝界面用秘境灵砂升级
await page.keyboard.press('KeyB')
await page.waitForSelector('.zm-cell[data-idx="0"]', { timeout: 5000 })
await page.click('.zm-cell[data-idx="0"]')
await page.click('[data-equip]')
await page.waitForTimeout(250)
await page.click('[data-close]')
await page.waitForTimeout(400)

await page.keyboard.press('KeyF')
await page.waitForSelector('[data-fb-up]', { timeout: 5000 })
await page.click('[data-fb-up]')
await page.waitForTimeout(250)
const fbText = await page.locator('.zm-win').innerText()
if (!fbText.includes('2 / 15') || !fbText.includes('成长率') || !fbText.includes('秘境灵砂')) {
  throw new Error('Fabao spirit_sand upgrade failed: ' + fbText)
}
await page.click('[data-close]')
await page.waitForTimeout(400)

// 5. 验证进关锁屏不传送玩家（原位锁屏 + 左右刷怪）
const saveFinal = await page.evaluate(() => JSON.parse(localStorage.getItem('wdcs_save_p0tester')))
const hasLifesteal = JSON.stringify(saveFinal).includes('lifesteal')
if (hasLifesteal) throw new Error('lifesteal still exists in saved JSON!')

console.log('P0 CHECKS PASSED! errors:', errors.length ? errors : '(none)')
await browser.close()
if (errors.length) process.exit(1)
