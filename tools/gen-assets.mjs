import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const API = 'https://api.ourzhishi.top/v1/images/generations'
const OUT = path.resolve('public/assets')

const STYLE_CHAR =
  'chibi game character sprite, full body, side view facing right, standing idle pose, ' +
  'flat cel-shaded colors, bold clean dark outline, simple readable shapes, high contrast, ' +
  'chinese xianxia wuxia aesthetic, isolated on pure white background, no shadow, no ground, ' +
  'no text, no watermark, centered, full figure visible, game asset'

const STYLE_MON = STYLE_CHAR.replace('chibi game character sprite', 'chibi game monster sprite')

const JOBS = [
  // ---------- 角色 ----------
  {
    dir: 'chars', file: 'tixiu.png', size: '1024x1024',
    prompt: `muscular bald warrior monk, bare arms, grey-green martial robe with red sash, dark metal gauntlets on both fists, thick neck, ${STYLE_CHAR}`
  },
  {
    dir: 'chars', file: 'wolf.png', size: '1024x1024',
    prompt: `grey mountain wolf on four legs, glowing red eyes, shaggy fur, sharp fangs, hunting pose, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'boar.png', size: '1024x1024',
    prompt: `wild boar with huge ivory tusks, dark brown bristly hair, small angry eyes, charging stance, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'fox.png', size: '1024x1024',
    prompt: `three-tailed red fox spirit, orange fur, white tail tips, sly narrow eyes, flame wisp at tail, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'python.png', size: '1024x1024',
    prompt: `giant coiled green python, dark scale pattern, raised head with yellow eyes and forked tongue, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'golem.png', size: '1024x1024',
    prompt: `stone temple guardian golem, cracked grey rock body, heavy square shoulders, glowing golden eye slit, moss on shoulders, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'sword_shade.png', size: '1024x1024',
    prompt: `ghostly swordsman spirit, translucent pale blue body, tattered robe, holding a broken sword, hollow glowing eyes, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'medicine_man.png', size: '1024x1024',
    prompt: `crazed alchemist in dark green hooded robe, glowing green eyes under hood, holding a gourd, toxic vapor around hands, ${STYLE_MON}`
  },
  // ---------- Boss ----------
  {
    dir: 'chars', file: 'wolf_king.png', size: '1024x1024',
    prompt: `giant dire wolf king, scarred grey fur, black mane spikes along back, glowing red eyes, golden collar, snarling with fangs bared, imposing boss monster, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'boar_king.png', size: '1024x1024',
    prompt: `massive armored boar lord, iron plates bolted on back, enormous curved tusks, bloodshot eyes, steam from nostrils, imposing boss monster, ${STYLE_MON}`
  },
  {
    dir: 'chars', file: 'mountain_keeper.png', size: '1024x1024',
    prompt: `towering taoist temple guardian, long dark robe with red sash, stone pauldrons, carved mask over face with glowing orange eye slits, holding a huge stone axe, horned helmet, imposing boss, ${STYLE_MON}`
  },
  // ---------- 地图与 UI ----------
  {
    dir: 'bg', file: 'map2.png', size: '1536x1024',
    prompt: `chinese ink wash painted adventure map of a single mountain region, viewed from a high oblique angle, ` +
      `a winding stone path climbing from the lower left to the upper right, ` +
      `three distinct landmarks along the path: a mossy stone gate with steps at the lower left, ` +
      `a misty river valley with a bridge in the middle, a cliff top ruined taoist temple at the upper right, ` +
      `bamboo groves, layered mist, muted jade green and ink black palette, aged paper texture, ` +
      `no text, no labels, no letters, no watermark, no ui, painterly, wide composition`
  },
  {
    dir: 'ui', file: 'paper.png', size: '1024x1024',
    prompt: `seamless aged rice paper texture, warm cream color, subtle fibers and faint stains, ` +
      `flat overhead scan, even lighting, no text, no objects, no border, high resolution`
  }
]

async function gen(job) {
  const body = { model: 'gpt-image-2.6-1k', prompt: job.prompt, n: 1, size: job.size }
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 160)}`)
  const json = await res.json()
  const url = json?.data?.[0]?.url
  if (!url) throw new Error('no url')
  const bin = await fetch(url)
  if (!bin.ok) throw new Error('dl ' + bin.status)
  const buf = Buffer.from(await bin.arrayBuffer())
  const dir = path.join(OUT, job.dir)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, job.file), buf)
  console.log(`ok ${job.dir}/${job.file} ${(buf.length / 1024).toFixed(0)}KB`)
}

for (const job of JOBS) {
  let done = false
  for (let a = 1; a <= 3 && !done; a++) {
    try { await gen(job); done = true }
    catch (e) { console.log(`retry ${job.file} (${a}): ${e.message}`); await new Promise(r => setTimeout(r, 2500)) }
  }
  if (!done) console.log(`FAILED ${job.file}`)
}
console.log('ALL DONE')
