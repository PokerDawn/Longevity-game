// 使用 /v1/images/edits 以原立绘为参考图，生成画风 100% 一致的 2x2 角色动作序列帧
import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const API = 'https://api.ourzhishi.top/v1/images/edits'
const DIR = path.resolve('public/assets/chars')

const BASE_RULE =
  '2x2 sprite sheet of this EXACT SAME character from the input image, preserving the EXACT same art style, ' +
  'thick dark ink outlines, proportions, face, outfit, and weapon in every frame. ' +
  '4 separate full-body poses facing right on a pure solid white background, no grid lines, no borders, no text, generous white margin between poses: ' +
  'TOP-LEFT: running stride forward (left leg forward); ' +
  'TOP-RIGHT: running stride forward (right leg forward); ' +
  'BOTTOM-LEFT: mid-air jumping pose; ' +
  'BOTTOM-RIGHT: dynamic forward attack pose. '

const JOBS = [
  {
    src: 'tixiu.png',
    out: 'tixiu_anim.png',
    prompt: `${BASE_RULE}Keep the exact same muscular martial monk look and red waist sash. BOTTOM-RIGHT pose: heavy forward punch with extended fist.`
  },
  {
    src: 'jianxiu.png',
    out: 'jianxiu_anim.png',
    prompt: `${BASE_RULE}MUST hold the exact same straight jian sword in hand in ALL 4 poses (running, jumping, and attacking). BOTTOM-RIGHT pose: forward lunging sword slash.`
  },
  {
    src: 'lingxiu.png',
    out: 'lingxiu_anim.png',
    prompt: `${BASE_RULE}MUST hold the exact same jade orb staff in hand in ALL 4 poses (running, jumping, and attacking). BOTTOM-RIGHT pose: thrusting staff forward casting flame.`
  }
]

async function gen(job) {
  const fd = new FormData()
  fd.append('model', 'gpt-image-2.6-1k')
  fd.append('size', '1024x1024')
  fd.append('image', new Blob([fs.readFileSync(path.join(DIR, job.src))], { type: 'image/png' }), job.src)
  fd.append('prompt', job.prompt)

  const res = await fetch(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}` },
    body: fd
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
  } else throw new Error('no image')

  fs.writeFileSync(path.join(DIR, job.out), buf)
  console.log(`ok ${job.out} ${(buf.length / 1024).toFixed(0)}KB`)
}

for (const job of JOBS) {
  let done = false
  for (let a = 1; a <= 3 && !done; a++) {
    try { await gen(job); done = true }
    catch (e) { console.log(`retry ${job.out} (${a}): ${e.message}`); await new Promise((r) => setTimeout(r, 2000)) }
  }
}
console.log('EDITS ANIM DONE')
