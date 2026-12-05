// 剑修 / 灵修 的立绘与技能图标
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

const STYLE_ICON =
  'chinese ink wash painting style with thick dark ink outline, vermilion red and antique gold accents, ' +
  'dramatic rim light, centered single subject filling the frame, square composition, ' +
  'dark charcoal stone background with subtle vignette, glossy game skill icon, high contrast, ' +
  'no text, no letters, no numbers, no watermark, no border frame, crisp detail'

const JOBS = [
  {
    dir: 'chars', file: 'jianxiu.png', size: '1024x1024',
    prompt: `young wandering swordsman, white and pale blue light robe with jade sash, high ponytail, ` +
      `holding a slender straight jian sword in one hand, calm confident face, thin blade glinting, ${STYLE_CHAR}`
  },
  {
    dir: 'chars', file: 'lingxiu.png', size: '1024x1024',
    prompt: `taoist spellcaster, crimson and gold flowing robe with wide sleeves, holding a jade staff tipped with a floating orb, ` +
      `long hair tied back, faint flame motes around the hand, ${STYLE_CHAR}`
  },
  // 剑修
  { dir: 'ui/skills', file: 'jianqi.png', size: '1024x1024',
    prompt: `a crescent sword-qi energy wave flying forward, sharp white-blue blade light with trailing ink strokes, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'yujian.png', size: '1024x1024',
    prompt: `a flying sword streaking forward with speed lines and a swirl of wind, jade and steel, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'wanjian.png', size: '1024x1024',
    prompt: `six floating swords arranged in a ring orbiting a glowing core, blade light converging, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'jianxin.png', size: '1024x1024',
    prompt: `a single upright sword surrounded by radiating golden light rings and a glowing eye of insight, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'tianwai.png', size: '1024x1024',
    prompt: `a colossal sword falling from the sky piercing downward, countless light slashes and clouds splitting, ${STYLE_ICON}` },
  // 灵修
  { dir: 'ui/skills', file: 'lingshi.png', size: '1024x1024',
    prompt: `a single glowing spirit arrow made of condensed flame, sharp tip, ember trail, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'lingbao.png', size: '1024x1024',
    prompt: `a violent burst of vermilion flame explosion with shockwave rings and embers, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'shanxian.png', size: '1024x1024',
    prompt: `a teleporting figure dissolving into afterimages and sparks, motion blur trails, space cracking, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'yinling.png', size: '1024x1024',
    prompt: `swirling spirit flames and glowing runes coiling around an outstretched hand, warm gold and red, ${STYLE_ICON}` },
  { dir: 'ui/skills', file: 'wanling.png', size: '1024x1024',
    prompt: `countless spirit lights and arrows filling the sky like a meteor shower, overwhelming barrage, ${STYLE_ICON}` }
]

async function gen(job) {
  const body = { model: 'gpt-image-2.6-1k', prompt: job.prompt, n: 1, size: job.size }
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const json = await res.json()
  const first = json?.data?.[0]
  let buf
  if (first?.b64_json) buf = Buffer.from(first.b64_json, 'base64')
  else if (first?.url) {
    const bin = await fetch(first.url)
    if (!bin.ok) throw new Error('dl ' + bin.status)
    buf = Buffer.from(await bin.arrayBuffer())
  } else throw new Error('no image: ' + JSON.stringify(json).slice(0, 160))

  const dir = path.join(OUT, job.dir)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, job.file), buf)
  console.log(`ok ${job.dir}/${job.file} ${(buf.length / 1024).toFixed(0)}KB`)
}

for (const job of JOBS) {
  let done = false
  for (let a = 1; a <= 3 && !done; a++) {
    try { await gen(job); done = true }
    catch (e) { console.log(`retry ${job.file} (${a}): ${e.message}`); await new Promise((r) => setTimeout(r, 2500)) }
  }
  if (!done) console.log(`FAILED ${job.file}`)
}
console.log('ALL DONE')
