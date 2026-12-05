import fs from 'node:fs'
import path from 'node:path'

const KEY = process.env.IMAGE_API_KEY || 'sk-zO6op2l4rFUov8W2b8jud3RXOrKldgXsxUwJaRE0ZWe9I3NQMdjAJN5UK0QD2ht7ddms9HI9XpHBLx6RAbgDe2lp8LLZLkdjkDNC0ZUjTFTzbqVDA2aT1W1EtiVDqSTQ'
const BASE = 'https://api.ourzhishi.top/v1/images/generations'
const OUT = path.resolve('public/assets/bg')
fs.mkdirSync(OUT, { recursive: true })

const STYLE =
  'chinese ink wash painting, side-scrolling game background art, layered depth, mist, ' +
  'muted limited palette, painterly brush strokes, no people, no text, no watermark, no signature, ' +
  'wide cinematic composition, horizon low in frame'

const JOBS = [
  {
    file: 'login.png',
    prompt: `vertical composition, towering misty mountain peaks at dawn, pale ink and jade green, ` +
      `vast empty misty space in the lower half, distant birds, serene and lonely, ${STYLE}`
  },
  {
    file: 'map.png',
    prompt: `panoramic green mountain range at dusk seen from a high vantage, a winding stone path ` +
      `switchbacking up the slopes, bamboo groves, ruined taoist temple silhouette on a far cliff, ` +
      `fog layers between ridges, ${STYLE}`
  },
  {
    file: 'lv1.png',
    prompt: `night bamboo forest mountain path, bright moonlight filtering through tall bamboo, ` +
      `blue-green and ink black palette, ground fog, stone steps on the left, ${STYLE}`
  },
  {
    file: 'lv2.png',
    prompt: `deep valley with a shallow rocky stream, moss covered boulders, hanging vines, thick fog, ` +
      `teal grey and dark green palette, wet stones, ${STYLE}`
  },
  {
    file: 'lv3.png',
    prompt: `cliff top ruined taoist temple, broken stone pillars and a collapsed gates, ` +
      `sunset clouds below the cliff edge, cinnabar red and ink black palette, desolate, ${STYLE}`
  }
]

async function gen(job) {
  const body = {
    model: 'gpt-image-2.6-1k',
    prompt: job.prompt,
    n: 1,
    size: '1536x1024'
  }
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const json = await res.json()
  const url = json?.data?.[0]?.url
  if (!url) throw new Error('no url: ' + JSON.stringify(json).slice(0, 200))
  const bin = await fetch(url)
  if (!bin.ok) throw new Error('download ' + bin.status)
  const buf = Buffer.from(await bin.arrayBuffer())
  fs.writeFileSync(path.join(OUT, job.file), buf)
  console.log(`ok ${job.file} ${(buf.length / 1024).toFixed(0)}KB`)
}

for (const job of JOBS) {
  let done = false
  for (let attempt = 1; attempt <= 3 && !done; attempt++) {
    try {
      await gen(job)
      done = true
    } catch (e) {
      console.log(`retry ${job.file} (${attempt}): ${e.message}`)
      await new Promise(r => setTimeout(r, 3000))
    }
  }
  if (!done) console.log(`FAILED ${job.file}`)
}

console.log('all done')
