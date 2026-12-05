// T0.8 离线合成全套战斗、技能、Boss 与养成 WAV 音效（22050Hz 16-bit PCM）
// 输出到 public/assets/audio/sfx/*.wav，供 audio.js 预解码并发播放
import fs from 'node:fs'
import path from 'node:path'

const OUT_DIR = path.resolve('public/assets/audio/sfx')
fs.mkdirSync(OUT_DIR, { recursive: true })

const SR = 22050

function writeWav(filePath, samples) {
  const n = samples.length
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20) // PCM
  buf.writeUInt16LE(1, 22) // mono
  buf.writeUInt32LE(SR, 24)
  buf.writeUInt32LE(SR * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2)
  }
  fs.writeFileSync(filePath, buf)
}

function makeBuf(dur) {
  return new Float32Array(Math.max(1, Math.floor(SR * dur)))
}

// 简单一阶低通/带通噪声叠加器
function addNoise(buf, { start = 0, dur = 0.12, vol = 0.4, lp = 0.25, hp = 0.0, decay = 6 }) {
  const i0 = Math.floor(start * SR)
  const len = Math.floor(dur * SR)
  let prev = 0
  let hpPrev = 0
  for (let k = 0; k < len && i0 + k < buf.length; k++) {
    const t = k / len
    const env = Math.sin(Math.min(1, t * 14) * Math.PI * 0.5) * Math.exp(-t * decay)
    const white = Math.random() * 2 - 1
    prev = prev + lp * (white - prev)
    const out = hp > 0 ? (prev - hpPrev) : prev
    hpPrev = prev * hp + hpPrev * (1 - hp)
    buf[i0 + k] += out * env * vol
  }
}

function addTone(buf, { start = 0, dur = 0.15, f0 = 440, f1 = 220, vol = 0.35, wave = 'sine', decay = 5, attack = 0.008 }) {
  const i0 = Math.floor(start * SR)
  const len = Math.floor(dur * SR)
  let phase = 0
  for (let k = 0; k < len && i0 + k < buf.length; k++) {
    const t = k / len
    const sec = k / SR
    const freq = f0 * Math.pow(Math.max(10, f1) / Math.max(10, f0), t)
    phase += (2 * Math.PI * freq) / SR
    let s = 0
    if (wave === 'sine') s = Math.sin(phase)
    else if (wave === 'tri') s = (2 / Math.PI) * Math.asin(Math.sin(phase))
    else if (wave === 'saw') s = 2 * ((phase / (2 * Math.PI)) % 1) - 1
    else if (wave === 'sq') s = Math.sin(phase) >= 0 ? 1 : -1
    const envA = Math.min(1, sec / Math.max(0.001, attack))
    const envD = Math.exp(-t * decay)
    buf[i0 + k] += s * envA * envD * vol
  }
}

function normalize(buf, peak = 0.88) {
  let max = 0
  for (let i = 0; i < buf.length; i++) max = Math.max(max, Math.abs(buf[i]))
  if (max > 0.001) {
    const g = Math.min(1.5, peak / max)
    for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * g)
  }
  return buf
}

const SFX_SPECS = {
  // 体修拳风（闷厚重击）
  atk_tixiu_1: () => {
    const b = makeBuf(0.14)
    addNoise(b, { dur: 0.11, vol: 0.48, lp: 0.16, decay: 6 })
    addTone(b, { dur: 0.11, f0: 190, f1: 75, vol: 0.45, decay: 7 })
    return b
  },
  atk_tixiu_2: () => {
    const b = makeBuf(0.16)
    addNoise(b, { dur: 0.13, vol: 0.52, lp: 0.14, decay: 5.5 })
    addTone(b, { dur: 0.14, f0: 165, f1: 62, vol: 0.52, decay: 6 })
    return b
  },
  atk_tixiu_3: () => {
    const b = makeBuf(0.24)
    addNoise(b, { dur: 0.2, vol: 0.65, lp: 0.12, decay: 4.5 })
    addTone(b, { dur: 0.22, f0: 145, f1: 42, vol: 0.7, decay: 5 })
    addTone(b, { dur: 0.12, f0: 320, f1: 110, vol: 0.25, wave: 'tri', decay: 8 })
    return b
  },

  // 剑修剑鸣（清脆金属泛音）
  atk_jianxiu_1: () => {
    const b = makeBuf(0.14)
    addNoise(b, { dur: 0.09, vol: 0.35, lp: 0.55, hp: 0.2, decay: 8 })
    addTone(b, { dur: 0.12, f0: 1480, f1: 920, vol: 0.28, wave: 'tri', decay: 7 })
    addTone(b, { dur: 0.1, f0: 2960, f1: 1800, vol: 0.14, wave: 'sine', decay: 9 })
    return b
  },
  atk_jianxiu_2: () => {
    const b = makeBuf(0.16)
    addNoise(b, { dur: 0.11, vol: 0.4, lp: 0.5, hp: 0.18, decay: 7.5 })
    addTone(b, { dur: 0.14, f0: 1680, f1: 1020, vol: 0.32, wave: 'tri', decay: 6.5 })
    addTone(b, { dur: 0.12, f0: 3360, f1: 2100, vol: 0.15, wave: 'sine', decay: 8 })
    return b
  },
  atk_jianxiu_3: () => {
    const b = makeBuf(0.25)
    addNoise(b, { dur: 0.18, vol: 0.5, lp: 0.45, hp: 0.15, decay: 5.5 })
    addTone(b, { dur: 0.22, f0: 1960, f1: 880, vol: 0.38, wave: 'tri', decay: 5 })
    addTone(b, { dur: 0.2, f0: 3920, f1: 2400, vol: 0.18, wave: 'sine', decay: 6 })
    addTone(b, { dur: 0.16, f0: 240, f1: 80, vol: 0.35, decay: 6 })
    return b
  },

  // 灵修法弹（灵火清鸣）
  atk_lingxiu_1: () => {
    const b = makeBuf(0.15)
    addTone(b, { dur: 0.12, f0: 880, f1: 420, vol: 0.32, wave: 'sine', decay: 6 })
    addTone(b, { dur: 0.1, f0: 1320, f1: 660, vol: 0.2, wave: 'tri', decay: 8 })
    addNoise(b, { dur: 0.09, vol: 0.28, lp: 0.42, decay: 8 })
    return b
  },
  atk_lingxiu_2: () => {
    const b = makeBuf(0.17)
    addTone(b, { dur: 0.14, f0: 980, f1: 460, vol: 0.36, wave: 'sine', decay: 5.5 })
    addTone(b, { dur: 0.12, f0: 1470, f1: 720, vol: 0.22, wave: 'tri', decay: 7 })
    addNoise(b, { dur: 0.11, vol: 0.32, lp: 0.38, decay: 7 })
    return b
  },
  atk_lingxiu_3: () => {
    const b = makeBuf(0.26)
    addTone(b, { dur: 0.22, f0: 1180, f1: 320, vol: 0.42, wave: 'saw', decay: 5 })
    addTone(b, { dur: 0.2, f0: 220, f1: 70, vol: 0.48, decay: 5.5 })
    addNoise(b, { dur: 0.2, vol: 0.5, lp: 0.26, decay: 5 })
    return b
  },

  // 命中与会心
  hit_light: () => {
    const b = makeBuf(0.11)
    addNoise(b, { dur: 0.08, vol: 0.55, lp: 0.22, decay: 9 })
    addTone(b, { dur: 0.09, f0: 210, f1: 85, vol: 0.55, decay: 8 })
    return b
  },
  hit_heavy: () => {
    const b = makeBuf(0.2)
    addNoise(b, { dur: 0.16, vol: 0.7, lp: 0.16, decay: 6 })
    addTone(b, { dur: 0.18, f0: 150, f1: 46, vol: 0.72, decay: 5.5 })
    return b
  },
  crit: () => {
    const b = makeBuf(0.2)
    addTone(b, { dur: 0.15, f0: 1760, f1: 1175, vol: 0.36, wave: 'tri', decay: 6 })
    addTone(b, { dur: 0.16, f0: 2637, f1: 1760, vol: 0.22, wave: 'sine', decay: 7 })
    addTone(b, { dur: 0.14, f0: 180, f1: 55, vol: 0.55, decay: 6 })
    addNoise(b, { dur: 0.12, vol: 0.5, lp: 0.32, decay: 7 })
    return b
  },

  // 受击 / 受击保护脱离 / 战败
  hurt: () => {
    const b = makeBuf(0.18)
    addTone(b, { dur: 0.16, f0: 360, f1: 115, vol: 0.45, wave: 'saw', decay: 6 })
    addNoise(b, { dur: 0.12, vol: 0.42, lp: 0.2, decay: 7 })
    return b
  },
  break_escape: () => {
    const b = makeBuf(0.28)
    addTone(b, { dur: 0.24, f0: 520, f1: 1180, vol: 0.4, wave: 'tri', decay: 4.5 })
    addNoise(b, { dur: 0.2, vol: 0.45, lp: 0.35, decay: 5 })
    return b
  },
  defeat: () => {
    const b = makeBuf(0.65)
    addTone(b, { start: 0, dur: 0.26, f0: 330, f1: 247, vol: 0.4, wave: 'tri', decay: 4 })
    addTone(b, { start: 0.18, dur: 0.42, f0: 220, f1: 98, vol: 0.5, wave: 'saw', decay: 3.5 })
    return b
  },

  // 技能 / 绝技 / 法宝 / 移动
  jump: () => {
    const b = makeBuf(0.12)
    addTone(b, { dur: 0.11, f0: 300, f1: 640, vol: 0.35, wave: 'tri', decay: 7 })
    return b
  },
  dash: () => {
    const b = makeBuf(0.2)
    addNoise(b, { dur: 0.18, vol: 0.48, lp: 0.36, hp: 0.1, decay: 5 })
    addTone(b, { dur: 0.14, f0: 520, f1: 180, vol: 0.25, wave: 'sine', decay: 6 })
    return b
  },
  skill: () => {
    const b = makeBuf(0.32)
    addTone(b, { dur: 0.28, f0: 280, f1: 90, vol: 0.5, wave: 'saw', decay: 4.5 })
    addTone(b, { dur: 0.24, f0: 660, f1: 330, vol: 0.28, wave: 'tri', decay: 5 })
    addNoise(b, { dur: 0.24, vol: 0.48, lp: 0.25, decay: 5 })
    return b
  },
  quake: () => {
    const b = makeBuf(0.45)
    addTone(b, { dur: 0.42, f0: 110, f1: 34, vol: 0.72, wave: 'sine', decay: 3.8 })
    addNoise(b, { dur: 0.4, vol: 0.62, lp: 0.12, decay: 4 })
    return b
  },
  shield: () => {
    const b = makeBuf(0.35)
    addTone(b, { start: 0, dur: 0.26, f0: 440, f1: 660, vol: 0.32, wave: 'sine', decay: 4 })
    addTone(b, { start: 0.06, dur: 0.28, f0: 660, f1: 880, vol: 0.28, wave: 'tri', decay: 4 })
    return b
  },
  ult: () => {
    const b = makeBuf(0.65)
    addTone(b, { start: 0, dur: 0.55, f0: 140, f1: 42, vol: 0.68, wave: 'sine', decay: 3.2 })
    addTone(b, { start: 0.04, dur: 0.45, f0: 523, f1: 1046, vol: 0.32, wave: 'tri', decay: 3.5 })
    addNoise(b, { start: 0, dur: 0.48, vol: 0.55, lp: 0.2, decay: 3.8 })
    return b
  },
  fabao: () => {
    const b = makeBuf(0.42)
    addTone(b, { start: 0, dur: 0.22, f0: 587, f1: 880, vol: 0.34, wave: 'sine', decay: 4 })
    addTone(b, { start: 0.08, dur: 0.32, f0: 880, f1: 1175, vol: 0.32, wave: 'tri', decay: 3.8 })
    return b
  },

  // Boss 专属
  boss: () => {
    const b = makeBuf(0.75)
    addTone(b, { start: 0, dur: 0.7, f0: 98, f1: 44, vol: 0.7, wave: 'saw', decay: 2.8 })
    addTone(b, { start: 0, dur: 0.6, f0: 196, f1: 92, vol: 0.36, wave: 'tri', decay: 3.2 })
    addNoise(b, { start: 0, dur: 0.55, vol: 0.48, lp: 0.1, decay: 3.5 })
    return b
  },
  boss_warn: () => {
    const b = makeBuf(0.32)
    addTone(b, { start: 0, dur: 0.28, f0: 420, f1: 920, vol: 0.38, wave: 'tri', decay: 3.5 })
    addTone(b, { start: 0.08, dur: 0.22, f0: 840, f1: 1260, vol: 0.22, wave: 'sine', decay: 4.5 })
    return b
  },
  death: () => {
    const b = makeBuf(0.6)
    addNoise(b, { start: 0, dur: 0.22, vol: 0.65, lp: 0.32, decay: 5 })
    addTone(b, { start: 0, dur: 0.25, f0: 1860, f1: 520, vol: 0.35, wave: 'tri', decay: 5 })
    addTone(b, { start: 0.08, dur: 0.5, f0: 130, f1: 36, vol: 0.72, wave: 'sine', decay: 3 })
    return b
  },

  // 养成 / 掉落 / UI
  loot: () => {
    const b = makeBuf(0.18)
    addTone(b, { start: 0, dur: 0.1, f0: 1175, f1: 1568, vol: 0.34, wave: 'sine', decay: 7 })
    addTone(b, { start: 0.05, dur: 0.12, f0: 1568, f1: 2093, vol: 0.26, wave: 'sine', decay: 6 })
    return b
  },
  levelup: () => {
    const b = makeBuf(0.55)
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => {
      addTone(b, { start: i * 0.08, dur: 0.26, f0: f, f1: f * 1.01, vol: 0.32, wave: 'tri', decay: 4.2 })
    })
    return b
  },
  enhance_ok: () => {
    const b = makeBuf(0.45)
    addTone(b, { start: 0, dur: 0.18, f0: 587, f1: 880, vol: 0.36, wave: 'tri', decay: 4.5 })
    addTone(b, { start: 0.1, dur: 0.3, f0: 880, f1: 1318, vol: 0.38, wave: 'sine', decay: 3.8 })
    return b
  },
  enhance_fail: () => {
    const b = makeBuf(0.36)
    addTone(b, { start: 0, dur: 0.2, f0: 280, f1: 160, vol: 0.42, wave: 'saw', decay: 4.5 })
    addTone(b, { start: 0.12, dur: 0.22, f0: 190, f1: 105, vol: 0.38, wave: 'tri', decay: 4.5 })
    return b
  },
  sell: () => {
    const b = makeBuf(0.22)
    addTone(b, { start: 0, dur: 0.1, f0: 988, f1: 1318, vol: 0.32, wave: 'sine', decay: 7 })
    addTone(b, { start: 0.07, dur: 0.13, f0: 1318, f1: 1760, vol: 0.3, wave: 'sine', decay: 6 })
    return b
  },
  ui: () => {
    const b = makeBuf(0.08)
    addTone(b, { dur: 0.07, f0: 780, f1: 540, vol: 0.28, wave: 'sine', decay: 10 })
    return b
  },
  clear: () => {
    const b = makeBuf(0.75)
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((f, i) => {
      addTone(b, { start: i * 0.09, dur: 0.32, f0: f, f1: f, vol: 0.32, wave: 'tri', decay: 3.6 })
    })
    return b
  }
}

let count = 0
for (const [name, fn] of Object.entries(SFX_SPECS)) {
  const buf = normalize(fn())
  writeWav(path.join(OUT_DIR, `${name}.wav`), buf)
  count++
}
console.log(`Generated ${count} SFX wav files in ${OUT_DIR}`)
