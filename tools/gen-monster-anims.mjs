// 使用 /v1/images/edits 以现有怪物/Boss 立绘为参考图，批量生成 2x2 动作序列帧（*_anim.png）
// 4 帧布局：左上=待机 / 右上=移动1 / 左下=移动2 / 右下=攻击（Boss 强化蓄力与出招辨识度）
import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const API = 'https://api.ourzhishi.top/v1/images/edits'
const DIR = path.resolve('public/assets/chars')

const BASE_RULE =
  '2x2 sprite sheet of this EXACT SAME creature/character from the input image, preserving the EXACT same Chinese ink-wash xianxia art style, ' +
  'thick dark ink outlines, colors, proportions, and details in every frame. ' +
  '4 separate full-body poses facing right on a pure solid white background, no grid lines, no borders, no text, generous white margin between poses: ' +
  'TOP-LEFT: idle alert stance facing right; ' +
  'TOP-RIGHT: moving stride forward (pose 1); ' +
  'BOTTOM-LEFT: moving stride forward (pose 2, opposite limbs); ' +
  'BOTTOM-RIGHT: fierce dynamic forward attack pose. '

const JOBS = [
  { src: 'wolf.png', out: 'wolf_anim.png', extra: 'BOTTOM-RIGHT: lunging wolf bite with jaws wide open and claws forward.' },
  { src: 'boar.png', out: 'boar_anim.png', extra: 'BOTTOM-RIGHT: head-down charging gore attack with tusks thrust forward.' },
  { src: 'fox.png', out: 'fox_anim.png', extra: 'BOTTOM-RIGHT: tails flared out casting a bright crimson spirit bolt forward.' },
  { src: 'python.png', out: 'python_anim.png', extra: 'BOTTOM-RIGHT: coiled body striking forward with fangs bared.' },
  { src: 'golem.png', out: 'golem_anim.png', extra: 'BOTTOM-RIGHT: heavy stone fists raised and slamming downward.' },
  { src: 'sword_shade.png', out: 'sword_shade_anim.png', extra: 'Keep ghostly sword in hand in all 4 poses. BOTTOM-RIGHT: rapid lunging horizontal sword slash.' },
  { src: 'medicine_man.png', out: 'medicine_man_anim.png', extra: 'BOTTOM-RIGHT: hunched lunge slashing forward with dark poison aura.' },
  { src: 'wolf_king.png', out: 'wolf_king_anim.png', extra: 'Large imposing Boss wolf king. BOTTOM-RIGHT: dramatic leaping pounce and roaring fang strike, highly readable silhouette.' },
  { src: 'boar_king.png', out: 'boar_king_anim.png', extra: 'Large imposing Boss boar king. BOTTOM-RIGHT: massive horned charge / ground stomp windup, highly readable silhouette.' },
  { src: 'mountain_keeper.png', out: 'mountain_keeper_anim.png', extra: 'Towering Boss mountain guardian holding giant axe in all 4 poses. BOTTOM-RIGHT: huge overhead two-handed axe cleave strike, highly readable silhouette.' }
]

async function gen(job) {
  const outPath = path.join(DIR, job.out)
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 20000 && !process.argv.includes('--force')) {
    console.log(`skip ${job.out} (already exists)`)
    return
  }
  const fd = new FormData()
  fd.append('model', 'gpt-image-2.6-1k')
  fd.append('size', '1024x1024')
  fd.append('image', new Blob([fs.readFileSync(path.join(DIR, job.src))], { type: 'image/png' }), job.src)
  fd.append('prompt', BASE_RULE + job.extra)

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

  fs.writeFileSync(outPath, buf)
  console.log(`ok ${job.out} ${(buf.length / 1024).toFixed(0)}KB`)
}

async function runWithRetry(job) {
  for (let a = 1; a <= 3; a++) {
    try {
      await gen(job)
      return true
    } catch (e) {
      console.log(`retry ${job.out} (${a}): ${e.message}`)
      await new Promise((r) => setTimeout(r, 2500))
    }
  }
  console.error(`FAILED ${job.out}`)
  return false
}

// 3 并发批量生成
const CONC = 3
let cursor = 0
async function worker() {
  while (cursor < JOBS.length) {
    const job = JOBS[cursor++]
    await runWithRetry(job)
  }
}

await Promise.all(Array.from({ length: CONC }, () => worker()))
console.log('MONSTER ANIMS DONE')
