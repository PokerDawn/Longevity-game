// 批量生成全套装备、兵器、衣甲、首饰、法宝与材料贴图（public/assets/ui/items/*.png）
// 5 并发执行，支持断点续传
import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const API = 'https://api.ourzhishi.top/v1/images/generations'
const OUT_DIR = path.resolve('public/assets/ui/items')
fs.mkdirSync(OUT_DIR, { recursive: true })

const STYLE =
  'Chinese xianxia RPG game inventory item icon, painted ink-wash and traditional mineral pigment style, ' +
  'thick clean dark ink outline, rich metallic/jade luster, centered single object on a PURE SOLID WHITE background, ' +
  'no text, no border, no frame, no UI box, high clarity game icon. '

const JOBS = [
  // 体修兵器（拳套/重印）
  { file: 'weapon_tixiu_low.png',  prompt: `${STYLE}Heavy dark iron martial arts gauntlets wrapped with green cloth straps, sturdy brawler fist weapon.` },
  { file: 'weapon_tixiu_mid.png',  prompt: `${STYLE}Ornate bronze and azure-jade heavy stone-crushing gauntlets with glowing runes, xianxia fist weapon.` },
  { file: 'weapon_tixiu_high.png', prompt: `${STYLE}Radiant golden-crimson immortal mountain-shattering gauntlets with dragon relief and fiery aura.` },

  // 剑修兵器（长剑）
  { file: 'weapon_jianxiu_low.png',  prompt: `${STYLE}Sleek green-jade hilted steel Chinese jian straight sword with subtle emerald tassel.` },
  { file: 'weapon_jianxiu_mid.png',  prompt: `${STYLE}Luminous frost-blue and silver spirit jian sword with intricate cloud guard and glowing icy blade.` },
  { file: 'weapon_jianxiu_high.png', prompt: `${STYLE}Legendary golden-violet celestial immortal jian sword radiating starry sword-qi and ornate dragon hilt.` },

  // 灵修兵器（法杖/玉圭）
  { file: 'weapon_lingxiu_low.png',  prompt: `${STYLE}Ancient peachwood Taoist spirit staff with carved talisman rings and small emerald orb.` },
  { file: 'weapon_lingxiu_mid.png',  prompt: `${STYLE}Crimson-gold phoenix spirit brush staff topped with a blazing amber spirit pearl.` },
  { file: 'weapon_lingxiu_high.png', prompt: `${STYLE}Supreme celestial jade-and-gold immortal scepter floating with fiery lotus spirit flame.` },

  // 体修衣甲（重铠）
  { file: 'armor_tixiu_low.png',  prompt: `${STYLE}Reinforced leather and green-iron martial vest armor with bronze shoulder guards.` },
  { file: 'armor_tixiu_mid.png',  prompt: `${STYLE}Heavy dark-steel and sapphire mountain-plate Chinese general armor with lion chest plate.` },
  { file: 'armor_tixiu_high.png', prompt: `${STYLE}Indestructible golden-crimson celestial vajra heavy armor glowing with sacred golden light.` },

  // 剑修衣甲（战衣/鹤氅）
  { file: 'armor_jianxiu_low.png',  prompt: `${STYLE}Agile emerald-and-white Chinese swordsman tunic robe with light leather bracers.` },
  { file: 'armor_jianxiu_mid.png',  prompt: `${STYLE}Flowing cloud-patterned azure-and-silver immortal swordsman battle robe with crane motifs.` },
  { file: 'armor_jianxiu_high.png', prompt: `${STYLE}Divine white-and-gold feathered celestial sword-immortal coat with shimmering astral trim.` },

  // 灵修衣甲（法衣/道袍）
  { file: 'armor_lingxiu_low.png',  prompt: `${STYLE}Traditional green-and-ivory Taoist spirit robe with simple flame embroidery.` },
  { file: 'armor_lingxiu_mid.png',  prompt: `${STYLE}Ornate crimson-and-purple silk mage robe embroidered with golden phoenix and spirit runes.` },
  { file: 'armor_lingxiu_high.png', prompt: `${STYLE}Radiant sunset-gold and scarlet celestial immortal Daoist vestment surrounded by subtle spirit ribbons.` },

  // 首饰（三地区）
  { file: 'acc_r1.png', prompt: `${STYLE}Exquisite carved emerald jade pendant charm with golden silk knot, Qinglan mountain relic.` },
  { file: 'acc_r2.png', prompt: `${STYLE}Glowing crimson-amber sunset phoenix jade ring pendant with fiery gold filigree.` },
  { file: 'acc_r3.png', prompt: `${STYLE}Ancient obsidian-and-violet dark moon jade talisman amulet with arcane silver inlays.` },

  // 法宝（三件）
  { file: 'fabao_pearl_umbrella.png', prompt: `${STYLE}Mystical emerald-jade Chinese oiled-paper spirit umbrella glowing with soft green barrier light, golden handle.` },
  { file: 'fabao_jade_gourd.png',     prompt: `${STYLE}Ancient crimson-and-gold immortal spirit gourd flask tied with red silk cord, glowing golden mist at spout.` },
  { file: 'fabao_spirit_tower.png',   prompt: `${STYLE}Miniature seven-tiered golden-bronze celestial pagoda tower artifact radiating sacred golden aura.` },

  // 材料（五种）
  { file: 'mat_enhance_stone.png',     prompt: `${STYLE}Glowing crystalline azure-gold blacksmith forging ore stone with metallic luster.` },
  { file: 'mat_spirit_sand.png',       prompt: `${STYLE}Small ornate porcelain bowl overflowing with shimmering violet-gold stardust spirit sand.` },
  { file: 'mat_breakthrough_pill.png', prompt: `${STYLE}Luminous golden-jade immortal elixir pill surrounded by faint swirling spiritual mist.` },
  { file: 'mat_reforge_stone.png',     prompt: `${STYLE}Faceted iridescent purple-blue arcane reforge crystal prism glowing with runes.` },
  { file: 'mat_protect_talisman.png',  prompt: `${STYLE}Sacred golden-yellow Taoist paper talisman scroll with glowing vermilion protective calligraphy.` }
]

async function genOne(job) {
  const outPath = path.join(OUT_DIR, job.file)
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 8000) {
    console.log(`skip ${job.file}`)
    return
  }
  const res = await fetch(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-image-2.6-1k', prompt: job.prompt, size: '1024x1024' })
  })
  if (!res.ok) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 160)}`)
  const json = await res.json()
  const first = json?.data?.[0]
  let buf
  if (first?.b64_json) buf = Buffer.from(first.b64_json, 'base64')
  else if (first?.url) {
    const bin = await fetch(first.url)
    if (!bin.ok) throw new Error('dl ' + bin.status)
    buf = Buffer.from(await bin.arrayBuffer())
  } else throw new Error('no image')
  fs.writeFileSync(outPath, buf)
  console.log(`ok items/${job.file} ${(buf.length / 1024).toFixed(0)}KB`)
}

let cursor = 0
async function worker() {
  while (cursor < JOBS.length) {
    const job = JOBS[cursor++]
    for (let a = 1; a <= 3; a++) {
      try { await genOne(job); break }
      catch (e) {
        console.log(`retry ${job.file} (${a}): ${e.message}`)
        await new Promise((r) => setTimeout(r, 2000))
      }
    }
  }
}

await Promise.all(Array.from({ length: 5 }, () => worker()))
console.log('ITEM ICONS ALL DONE')
