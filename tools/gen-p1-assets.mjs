// P1 批量生图脚本：1 张统一九关全景大地图 + 6 张地区二/三关卡背景 + 16 种新怪/Boss 立绘与 2×2 动作帧
// 支持断点续传（已存在且大于 20KB 自动跳过），4 并发执行
import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const GEN_API = 'https://api.ourzhishi.top/v1/images/generations'
const EDIT_API = 'https://api.ourzhishi.top/v1/images/edits'

const BG_DIR = path.resolve('public/assets/bg')
const CHAR_DIR = path.resolve('public/assets/chars')
fs.mkdirSync(BG_DIR, { recursive: true })
fs.mkdirSync(CHAR_DIR, { recursive: true })

const BG_STYLE = 'Chinese ink-wash xianxia 2D side-scrolling action RPG game background, painterly gouache and ink brushwork, atmospheric mist, rich depth layers, no characters, no UI, no text, landscape 16:9 composition. '
const CHAR_STYLE = 'Chinese ink-wash xianxia 2D action game character sprite, thick dark ink outlines, vibrant traditional mineral pigments, full-body side-view facing right, isolated on a PURE SOLID WHITE background, no ground shadow, no border, no text, crisp silhouette. '
const ANIM_RULE =
  '2x2 sprite sheet of this EXACT SAME creature/character from the input image, preserving the EXACT same Chinese ink-wash xianxia art style, ' +
  'thick dark ink outlines, colors, proportions, and details in every frame. ' +
  '4 separate full-body poses facing right on a pure solid white background, no grid lines, no borders, no text, generous white margin between poses: ' +
  'TOP-LEFT: idle alert stance facing right; ' +
  'TOP-RIGHT: moving pose 1 facing right; ' +
  'BOTTOM-LEFT: moving pose 2 facing right; ' +
  'BOTTOM-RIGHT: fierce dynamic forward attack pose. '

const BG_JOBS = [
  {
    file: 'map_world.jpg',
    size: '1536x1024',
    prompt:
      'Chinese ink-wash xianxia panoramic overworld map illustration for a 2D RPG, bird-eye painterly scroll aesthetic, no text, no labels, no UI icons. ' +
      'Left side: misty emerald bamboo mountains and stone trails (Qinglan Mountain). ' +
      'Center: glowing crimson sunset canyon with red maple cliffs and cascading waterfalls (Luoxia Valley). ' +
      'Right side: dark haunted black-pine forest with ancient gnarled trees and purple mist (Heifeng Forest). ' +
      'Top center floating high above golden clouds: a serene celestial immortal jade mountain pavilion with glowing cloud bridges (Xianshan). ' +
      'Winding ancient stone paths connecting the three regions smoothly from left to right.'
  },
  { file: 'lv4.jpg', size: '1536x1024', prompt: `${BG_STYLE}Crimson sunset canyon entrance with red sandstone cliffs, drifting maple leaves, warm amber twilight sky, mist in the lower valley.` },
  { file: 'lv5.jpg', size: '1536x1024', prompt: `${BG_STYLE}Deep red-mist valley gorge with ancient gnarled crimson trees, glowing sunset stream, hanging vines, mystical xianxia ruins.` },
  { file: 'lv6.jpg', size: '1536x1024', prompt: `${BG_STYLE}Grand cliffside pavilion overlooking a sea of flaming sunset clouds, red stone pillars, dramatic orange-purple twilight sky, boss arena atmosphere.` },
  { file: 'lv7.jpg', size: '1536x1024', prompt: `${BG_STYLE}Dark haunted black-pine forest edge at midnight, twisted dead trees, pale green-purple ghost mist, dim moonlight filtering through branches.` },
  { file: 'lv8.jpg', size: '1536x1024', prompt: `${BG_STYLE}Deep cursed ancient swamp forest with giant petrified tree roots, glowing eerie spider webs, mossy dark boulders, cold indigo fog.` },
  { file: 'lv9.jpg', size: '1536x1024', prompt: `${BG_STYLE}Dark mountain bandit fortress ruins under a blood-tinted moon, jagged black cliffs, tattered dark banners, ominous swirling black wind, final boss arena.` }
]

const CHAR_JOBS = [
  // 地区二：落霞谷小怪
  { id: 'bat', prompt: `${CHAR_STYLE}Demonic crimson-winged cave bat monster hovering in mid-air, sharp fangs, glowing amber eyes, jagged ink wings.`, animExtra: 'Flying poses in all 4 frames. BOTTOM-RIGHT: fierce swooping dive attack.' },
  { id: 'fox_daoist', prompt: `${CHAR_STYLE}Cunning nine-tail fox demon Taoist priest in tattered crimson-gold robe, holding a glowing spirit talisman and horsetail whisk.`, animExtra: 'Keep Taoist robe and whisk. BOTTOM-RIGHT: raising talisman to summon spirit fire and barrier.' },
  { id: 'vine', prompt: `${CHAR_STYLE}Sentient thorny crimson-green spirit vine monster rooted in dark earth, twisting whip-like tendrils and glowing flower maw.`, animExtra: 'Rooted plant monster in all 4 frames. BOTTOM-RIGHT: lashing thorny vine whips forward.' },
  { id: 'stone_spirit', prompt: `${CHAR_STYLE}Floating red-sandstone elemental spirit golem with glowing sunset jade core and rocky orbiting shards.`, animExtra: 'Floating rocky elemental. BOTTOM-RIGHT: slamming rocky body forward with glowing energy.' },
  // 地区二：落霞谷 Boss
  { id: 'fox_king', prompt: `${CHAR_STYLE}Majestic towering crimson-furred Fox Demon King Boss with blazing multi-tails, golden crown ornaments, fierce glowing eyes, flowing flame aura.`, animExtra: 'Large imposing Boss. BOTTOM-RIGHT: dramatic multi-tail flame barrage pose, highly readable silhouette.' },
  { id: 'python_king', prompt: `${CHAR_STYLE}Colossal horned emerald-and-crimson Demon Python King Boss coiled high, venomous fangs dripping purple mist, armored scales.`, animExtra: 'Huge Boss serpent. BOTTOM-RIGHT: lunging venomous strike with jaws wide open.' },
  { id: 'valley_lord', prompt: `${CHAR_STYLE}Imposing xianxia Boss swordsman Lord of Luoxia Valley in flowing crimson-and-black immortal armor, wielding a flaming spirit greatsword.`, animExtra: 'Hold flaming sword in all 4 poses. BOTTOM-RIGHT: dramatic sweeping sky-fire sword cleave.' },
  // 地区三：黑风林小怪
  { id: 'black_wolf', prompt: `${CHAR_STYLE}Ferocious pitch-black shadow wolf demon with glowing violet eyes, spiky dark mane, ghostly black wind wisps.`, animExtra: 'BOTTOM-RIGHT: ferocious shadow pounce bite.' },
  { id: 'dead_tree', prompt: `${CHAR_STYLE}Ancient cursed withered treant demon with twisted dark bark arms, glowing eerie green eyes in trunk, creeping roots.`, animExtra: 'BOTTOM-RIGHT: slamming heavy gnarled branch downward.' },
  { id: 'bandit', prompt: `${CHAR_STYLE}Armored black-wind mountain bandit warrior in dark iron plates holding a heavy broadsword and iron buckler shield.`, animExtra: 'Hold sword and shield in all 4 poses. BOTTOM-RIGHT: heavy forward cleaving slash.' },
  { id: 'spider', prompt: `${CHAR_STYLE}Giant venomous jade-and-black demon spider monster with sharp chitin legs and glowing toxic abdomen.`, animExtra: 'BOTTOM-RIGHT: lunging forward spitting venomous web bolt.' },
  { id: 'ghost_vine', prompt: `${CHAR_STYLE}Eerie pale-purple ghostly face vine demon with spectral mask core and shadowy writhing tendrils.`, animExtra: 'BOTTOM-RIGHT: bursting ghostly tendrils forward.' },
  { id: 'warlock', prompt: `${CHAR_STYLE}Sinister black-robed demon warlock floating slightly, wearing a bone mask, holding a skull-topped dark staff with blue ghost fire.`, animExtra: 'Hold dark staff in all 4 poses. BOTTOM-RIGHT: casting homing blue ghost flames forward.' },
  // 地区三：黑风林 Boss
  { id: 'black_wolf_king', prompt: `${CHAR_STYLE}Colossal Alpha Black-Wind Wolf King Boss with dark metallic fur, jagged crimson scars, swirling black tempest aura.`, animExtra: 'Large imposing Boss. BOTTOM-RIGHT: savage howling tempest leap strike.' },
  { id: 'tree_king', prompt: `${CHAR_STYLE}Towering Ancient Withered Tree Demon King Boss with massive root limbs, glowing emerald spirit heart, dark canopy horns.`, animExtra: 'Massive Boss treant. BOTTOM-RIGHT: slamming both root fists to erupt ground roots.' },
  { id: 'bandit_lord', prompt: `${CHAR_STYLE}Fearsome Black-Wind Fortress Overlord Boss in heavy black-and-gold spiked armor, wielding a gigantic blood-iron saber, fierce aura.`, animExtra: 'Hold giant saber in all 4 poses. BOTTOM-RIGHT: devastating blood-rage overhead saber cleave.' }
]

async function downloadFromJson(json) {
  const first = json?.data?.[0]
  if (first?.b64_json) return Buffer.from(first.b64_json, 'base64')
  if (first?.url) {
    const bin = await fetch(first.url)
    if (!bin.ok) throw new Error('dl ' + bin.status)
    return Buffer.from(await bin.arrayBuffer())
  }
  throw new Error('no image in response')
}

async function genImage(prompt, size = '1024x1024') {
  const res = await fetch(GEN_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ model: 'gpt-image-2.6-1k', prompt, size })
  })
  if (!res.ok) throw new Error(`gen ${res.status}: ${(await res.text()).slice(0, 180)}`)
  return downloadFromJson(await res.json())
}

async function editAnim(srcPath, srcName, prompt) {
  const fd = new FormData()
  fd.append('model', 'gpt-image-2.6-1k')
  fd.append('size', '1024x1024')
  fd.append('image', new Blob([fs.readFileSync(srcPath)], { type: 'image/png' }), srcName)
  fd.append('prompt', prompt)
  const res = await fetch(EDIT_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}` },
    body: fd
  })
  if (!res.ok) throw new Error(`edit ${res.status}: ${(await res.text()).slice(0, 180)}`)
  return downloadFromJson(await res.json())
}

async function withRetry(label, fn) {
  for (let a = 1; a <= 3; a++) {
    try {
      await fn()
      return true
    } catch (e) {
      console.log(`retry ${label} (${a}): ${e.message}`)
      await new Promise((r) => setTimeout(r, 2500))
    }
  }
  console.error(`FAILED ${label}`)
  return false
}

async function runPool(items, conc, fn) {
  let idx = 0
  await Promise.all(Array.from({ length: conc }, async () => {
    while (idx < items.length) {
      const it = items[idx++]
      await fn(it)
    }
  }))
}

// 1. 生成背景与大地图
console.log('=== Stage 1: Backgrounds & World Map ===')
await runPool(BG_JOBS, 4, async (job) => {
  const outPath = path.join(BG_DIR, job.file)
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 20000) {
    console.log(`skip ${job.file}`)
    return
  }
  await withRetry(job.file, async () => {
    const buf = await genImage(job.prompt, job.size)
    fs.writeFileSync(outPath, buf)
    console.log(`ok bg/${job.file} ${(buf.length / 1024).toFixed(0)}KB`)
  })
})

// 2. 生成 16 种新怪物/Boss 立绘
console.log('=== Stage 2: 16 New Portraits ===')
await runPool(CHAR_JOBS, 4, async (job) => {
  const outPath = path.join(CHAR_DIR, `${job.id}.png`)
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 15000) {
    console.log(`skip ${job.id}.png`)
    return
  }
  await withRetry(`${job.id}.png`, async () => {
    const buf = await genImage(job.prompt, '1024x1024')
    fs.writeFileSync(outPath, buf)
    console.log(`ok chars/${job.id}.png ${(buf.length / 1024).toFixed(0)}KB`)
  })
})

// 3. 基于立绘生成 16 张 2×2 动作帧
console.log('=== Stage 3: 16 New 2x2 Anim Sheets ===')
await runPool(CHAR_JOBS, 4, async (job) => {
  const srcPath = path.join(CHAR_DIR, `${job.id}.png`)
  const outPath = path.join(CHAR_DIR, `${job.id}_anim.png`)
  if (!fs.existsSync(srcPath)) return
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 20000) {
    console.log(`skip ${job.id}_anim.png`)
    return
  }
  await withRetry(`${job.id}_anim.png`, async () => {
    const buf = await editAnim(srcPath, `${job.id}.png`, ANIM_RULE + job.animExtra)
    fs.writeFileSync(outPath, buf)
    console.log(`ok chars/${job.id}_anim.png ${(buf.length / 1024).toFixed(0)}KB`)
  })
})

console.log('P1 ASSETS ALL DONE')
