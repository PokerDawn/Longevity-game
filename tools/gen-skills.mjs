import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const API = 'https://api.ourzhishi.top/v1/images/generations'
const OUT = path.resolve('public/assets/ui/skills')

// 统一风格：水墨 + 朱砂金，方形徽记，深底，无文字
const STYLE =
  'chinese ink wash painting style with thick dark ink outline, vermilion red and antique gold accents, ' +
  'dramatic rim light, centered single subject filling the frame, square composition, ' +
  'dark charcoal stone background with subtle vignette, glossy game skill icon, high contrast, ' +
  'no text, no letters, no numbers, no watermark, no border frame, crisp detail'

const JOBS = [
  {
    file: 'bengshan.png',
    prompt: `a bare fist smashing down onto a cracked boulder, stone shards and dust exploding outward, ` +
      `impact cracks radiating from the strike point, ${STYLE}`
  },
  {
    file: 'tieshankao.png',
    prompt: `a muscular shoulder ramming forward smashing through a stone wall, white impact streaks and debris, ` +
      `strong forward motion lines, ${STYLE}`
  },
  {
    file: 'zhendi.png',
    prompt: `a heavy boot stomping the ground, concentric shockwave rings and cracks spreading across the earth, ` +
      `dust and pebbles flying upward, top-down slightly angled view, ${STYLE}`
  },
  {
    file: 'jingang.png',
    prompt: `a translucent golden hexagonal shield aura surrounding a meditating silhouette, ` +
      `glowing buddhist runes floating on the barrier surface, warm gold light, ${STYLE}`
  },
  {
    file: 'budong.png',
    prompt: `fierce immovable wisdom king deity bust with wrathful face and third eye, bared fangs, ` +
      `blazing vermillion flames halo behind, vajra in hand, sacred and intimidating, ${STYLE}`
  }
]

async function gen(job) {
  const body = { model: 'gpt-image-2.6-1k', prompt: job.prompt, n: 1, size: '1024x1024' }
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const json = await res.json()
  const url = json?.data?.[0]?.url || (json?.data?.[0]?.b64_json ? 'b64' : null)
  let buf
  if (url === 'b64') buf = Buffer.from(json.data[0].b64_json, 'base64')
  else {
    if (!url) throw new Error('no url: ' + JSON.stringify(json).slice(0, 200))
    const bin = await fetch(url)
    if (!bin.ok) throw new Error('dl ' + bin.status)
    buf = Buffer.from(await bin.arrayBuffer())
  }
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, job.file), buf)
  console.log(`ok ${job.file} ${(buf.length / 1024).toFixed(0)}KB`)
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
