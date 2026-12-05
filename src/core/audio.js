// 程序化音效：不依赖外部音频文件，避免下载失败与版权问题
// 全部用 WebAudio 合成，打击感靠"噪声瞬态 + 低频冲击"做

let ctx = null
let master = null
let enabled = true
const sfxBuffers = new Map()
const sfxLoading = new Set()
const lastPlayed = new Map()
const SFX_BASE = `${import.meta.env.BASE_URL || './'}assets/audio/sfx/`

const SFX_KEYS = [
  'atk_tixiu_1', 'atk_tixiu_2', 'atk_tixiu_3',
  'atk_jianxiu_1', 'atk_jianxiu_2', 'atk_jianxiu_3',
  'atk_lingxiu_1', 'atk_lingxiu_2', 'atk_lingxiu_3',
  'hit_light', 'hit_heavy', 'crit',
  'hurt', 'break_escape', 'defeat',
  'jump', 'dash', 'skill', 'quake', 'shield', 'ult', 'fabao',
  'boss', 'boss_warn', 'death',
  'loot', 'levelup', 'enhance_ok', 'enhance_fail', 'sell', 'ui', 'clear'
]

function loadSfxKey(key) {
  if (!ctx || sfxBuffers.has(key) || sfxLoading.has(key)) return
  sfxLoading.add(key)
  fetch(`${SFX_BASE}${key}.wav`)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((ab) => (ab && ctx ? ctx.decodeAudioData(ab) : null))
    .then((buf) => { if (buf) sfxBuffers.set(key, buf) })
    .catch(() => {})
}

function preloadSfx() {
  if (!ctx) return
  for (const k of SFX_KEYS) loadSfxKey(k)
}

function playBuf(key, { vol = 0.85, throttle = 45, jitter = 0.04 } = {}) {
  if (!ctx || !enabled) return false
  const tMs = performance.now()
  if (throttle > 0 && tMs - (lastPlayed.get(key) || 0) < throttle) return true
  const buf = sfxBuffers.get(key)
  if (!buf) {
    loadSfxKey(key)
    return false
  }
  lastPlayed.set(key, tMs)
  const src = ctx.createBufferSource()
  src.buffer = buf
  if (jitter > 0) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter
  const g = ctx.createGain()
  g.gain.value = vol
  src.connect(g).connect(master)
  src.start(0)
  return true
}

function init() {
  if (ctx) return
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0.34
  master.connect(ctx.destination)
  preloadSfx()
}

export function unlockAudio() {
  init()
  if (ctx && ctx.state === 'suspended') ctx.resume()
  if (bgmOn && bgmAudio && bgmAudio.paused) {
    bgmAudio.play().then(() => stopSynthBgm()).catch(() => {})
  }
}

if (typeof window !== 'undefined') {
  const wakeBgm = () => {
    unlockAudio()
  }
  window.addEventListener('pointerdown', wakeBgm, { passive: true })
  window.addEventListener('keydown', wakeBgm, { passive: true })
}

export function setMuted(m) {
  enabled = !m
  if (master) master.gain.value = m ? 0 : 0.34
  if (bgmAudio) bgmAudio.muted = m
}

export function isMuted() {
  return !enabled
}

function now() {
  return ctx.currentTime
}

function noiseBuffer(dur) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  return buf
}

// 噪声瞬态：挥砍、冲击、脚步
function noiseHit({ dur = 0.12, freq = 1200, q = 1.2, vol = 0.5, type = 'bandpass', sweep = 0 }) {
  if (!ctx || !enabled) return
  const t = now()
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(dur)
  const filt = ctx.createBiquadFilter()
  filt.type = type
  filt.frequency.setValueAtTime(freq, t)
  if (sweep) filt.frequency.exponentialRampToValueAtTime(Math.max(80, freq + sweep), t + dur)
  filt.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(filt).connect(g).connect(master)
  src.start(t)
  src.stop(t + dur + 0.02)
}

// 音调：跳跃、UI、暴击
function tone({ f0 = 440, f1 = f0, dur = 0.12, type = 'sine', vol = 0.3, attack = 0.005 }) {
  if (!ctx || !enabled) return
  const t = now()
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.02)
}

export const SFX = {
  attack(clsId = 'tixiu', step = 1) {
    const c = (clsId === 'jianxiu' || clsId === 'lingxiu') ? clsId : 'tixiu'
    const s = Math.max(1, Math.min(3, step || 1))
    if (playBuf(`atk_${c}_${s}`, { vol: s === 3 ? 0.92 : 0.78, throttle: 40 })) return
    this.swing(s === 3)
  },
  swing(heavy) {
    if (playBuf(heavy ? 'atk_tixiu_3' : 'atk_tixiu_1', { vol: 0.72, throttle: 40 })) return
    noiseHit({ dur: heavy ? 0.16 : 0.09, freq: heavy ? 900 : 1800, q: 0.9, vol: heavy ? 0.42 : 0.26, sweep: heavy ? -600 : -1200 })
  },
  hit(heavy) {
    if (playBuf(heavy ? 'hit_heavy' : 'hit_light', { vol: heavy ? 0.92 : 0.78, throttle: 35 })) return
    noiseHit({ dur: heavy ? 0.15 : 0.07, freq: heavy ? 260 : 480, q: 1.6, vol: heavy ? 0.7 : 0.42, type: 'lowpass' })
    tone({ f0: heavy ? 120 : 200, f1: heavy ? 55 : 110, dur: heavy ? 0.16 : 0.07, type: 'sine', vol: heavy ? 0.35 : 0.16 })
  },
  crit() {
    if (playBuf('crit', { vol: 0.9, throttle: 35 })) return
    tone({ f0: 1600, f1: 900, dur: 0.09, type: 'square', vol: 0.16 })
    noiseHit({ dur: 0.1, freq: 3200, q: 2, vol: 0.3 })
  },
  jump() {
    if (playBuf('jump', { vol: 0.65, throttle: 50 })) return
    tone({ f0: 320, f1: 620, dur: 0.1, type: 'triangle', vol: 0.16 })
  },
  dash() {
    if (playBuf('dash', { vol: 0.78, throttle: 50 })) return
    noiseHit({ dur: 0.18, freq: 2400, q: 0.6, vol: 0.22, sweep: -1800 })
  },
  skill() {
    if (playBuf('skill', { vol: 0.88, throttle: 50 })) return
    tone({ f0: 180, f1: 60, dur: 0.3, type: 'sawtooth', vol: 0.24 })
    noiseHit({ dur: 0.22, freq: 700, q: 0.8, vol: 0.34, type: 'lowpass' })
  },
  quake() {
    if (playBuf('quake', { vol: 0.95, throttle: 60 })) return
    tone({ f0: 90, f1: 35, dur: 0.42, type: 'sine', vol: 0.42 })
    noiseHit({ dur: 0.4, freq: 180, q: 0.7, vol: 0.4, type: 'lowpass' })
  },
  hurt() {
    if (playBuf('hurt', { vol: 0.85, throttle: 60 })) return
    tone({ f0: 420, f1: 150, dur: 0.16, type: 'sawtooth', vol: 0.22 })
  },
  break_escape() {
    if (playBuf('break_escape', { vol: 0.88, throttle: 100 })) return
    tone({ f0: 520, f1: 1040, dur: 0.2, type: 'triangle', vol: 0.24 })
  },
  defeat() {
    if (playBuf('defeat', { vol: 0.9, throttle: 200, jitter: 0 })) return
    tone({ f0: 260, f1: 90, dur: 0.45, type: 'sawtooth', vol: 0.25 })
  },
  shield() {
    if (playBuf('shield', { vol: 0.8, throttle: 60 })) return
    tone({ f0: 520, f1: 780, dur: 0.22, type: 'sine', vol: 0.18 })
  },
  ult() {
    if (playBuf('ult', { vol: 0.98, throttle: 120, jitter: 0.02 })) return
    tone({ f0: 160, f1: 50, dur: 0.45, type: 'sawtooth', vol: 0.3 })
  },
  fabao() {
    if (playBuf('fabao', { vol: 0.88, throttle: 80 })) return
    tone({ f0: 620, f1: 980, dur: 0.28, type: 'triangle', vol: 0.22 })
  },
  death() {
    if (playBuf('death', { vol: 0.96, throttle: 100, jitter: 0.02 })) return
    noiseHit({ dur: 0.34, freq: 700, q: 0.6, vol: 0.4, sweep: -520 })
    tone({ f0: 220, f1: 60, dur: 0.32, type: 'triangle', vol: 0.2 })
  },
  boss() {
    if (playBuf('boss', { vol: 0.95, throttle: 150, jitter: 0 })) return
    tone({ f0: 70, f1: 52, dur: 0.9, type: 'sine', vol: 0.3 })
    noiseHit({ dur: 0.7, freq: 320, q: 0.5, vol: 0.18, type: 'lowpass' })
  },
  boss_warn() {
    if (playBuf('boss_warn', { vol: 0.85, throttle: 120, jitter: 0.02 })) return
    tone({ f0: 440, f1: 880, dur: 0.22, type: 'triangle', vol: 0.2 })
  },
  loot() {
    if (playBuf('loot', { vol: 0.7, throttle: 70, jitter: 0.06 })) return
    tone({ f0: 1175, f1: 1568, dur: 0.09, type: 'sine', vol: 0.12 })
  },
  enhanceOk() {
    if (playBuf('enhance_ok', { vol: 0.85, throttle: 80, jitter: 0 })) return
    tone({ f0: 660, f1: 1100, dur: 0.22, type: 'triangle', vol: 0.2 })
  },
  enhanceFail() {
    if (playBuf('enhance_fail', { vol: 0.85, throttle: 80, jitter: 0 })) return
    tone({ f0: 260, f1: 120, dur: 0.24, type: 'sawtooth', vol: 0.2 })
  },
  sell() {
    if (playBuf('sell', { vol: 0.78, throttle: 60 })) return
    tone({ f0: 988, f1: 1318, dur: 0.1, type: 'sine', vol: 0.14 })
  },
  ui() {
    if (playBuf('ui', { vol: 0.65, throttle: 35, jitter: 0.02 })) return
    tone({ f0: 660, f1: 880, dur: 0.06, type: 'sine', vol: 0.12 })
  },
  levelup() {
    if (playBuf('levelup', { vol: 0.9, throttle: 150, jitter: 0 })) return
    const seq = [523, 659, 784, 1046]
    seq.forEach((f, i) => setTimeout(() => tone({ f0: f, f1: f, dur: 0.18, type: 'triangle', vol: 0.18 }), i * 90))
  },
  clear() {
    if (playBuf('clear', { vol: 0.92, throttle: 200, jitter: 0 })) return
    const seq = [523, 659, 784, 1046, 1318]
    seq.forEach((f, i) => setTimeout(() => tone({ f0: f, f1: f, dur: 0.26, type: 'triangle', vol: 0.16 }), i * 110))
  }
}

export function play(name, ...args) {
  if (!ctx) return
  const fn = SFX[name]
  if (fn) fn(...args)
}

// ---------------- 背景音乐：优先使用真实音频文件，失败时降级到五声音阶合成器 ----------------
let bgmOn = false
let bgmNodes = []
let bgmTimer = null
let bgmMood = 'map'
let bgmAudio = null
let bgmTrackMood = ''
const BASE = import.meta.env.BASE_URL || './'
const BGM_FILES = {
  map: `${BASE}assets/audio/map.mp3`,
  battle: `${BASE}assets/audio/battle.mp3`
}

function stopSynthBgm() {
  if (bgmTimer) { clearTimeout(bgmTimer); bgmTimer = null }
  bgmNodes.forEach((n) => {
    try { n.stop() } catch {}
  })
  bgmNodes = []
}

function playAudioTrack(mood) {
  const url = BGM_FILES[mood] || BGM_FILES.map
  if (bgmAudio && bgmTrackMood === mood) {
    bgmAudio.muted = !enabled
    if (bgmAudio.paused) bgmAudio.play().catch(() => {})
    return
  }
  if (bgmAudio) {
    try { bgmAudio.pause() } catch {}
    bgmAudio = null
  }
  const a = new Audio(url)
  a.loop = true
  a.volume = mood === 'battle' ? 0.32 : 0.36
  a.muted = !enabled
  bgmAudio = a
  bgmTrackMood = mood
  a.addEventListener('error', () => {
    // 仅当音频文件真实加载失败时，才降级使用合成器
    if (bgmOn && !bgmNodes.length) {
      drone(mood === 'battle' ? 87.3 : 98)
      bgmTimer = setTimeout(scheduleNote, 400)
    }
  })
  a.play().then(() => {
    // 真实音频成功播放，确保停止合成器避免重音
    stopSynthBgm()
  }).catch(() => {
    // 浏览器自动播放限制时静默等待用户首次点击/按键唤醒，绝不启动单音合成器
  })
}

const SCALES = {
  map: [0, 2, 4, 7, 9],
  battle: [0, 3, 5, 7, 10]
}

function pluck(freq, vol = 0.16) {
  if (!ctx || !enabled) return
  const t = now()
  const o = ctx.createOscillator()
  const o2 = ctx.createOscillator()
  o.type = 'triangle'
  o2.type = 'sine'
  o.frequency.value = freq
  o2.frequency.value = freq * 2.01
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(2600, t)
  lp.frequency.exponentialRampToValueAtTime(700, t + 2.4)
  const g2 = ctx.createGain()
  g2.gain.value = 0.28
  o.connect(g)
  o2.connect(g2).connect(g)
  g.connect(lp).connect(master)
  o.start(t); o2.start(t)
  o.stop(t + 3); o2.stop(t + 3)
}

function drone(freq) {
  const t = now()
  const o = ctx.createOscillator()
  o.type = 'sine'
  o.frequency.value = freq
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(0.05, t + 3)
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.07
  const lfoGain = ctx.createGain()
  lfoGain.gain.value = 0.025
  lfo.connect(lfoGain).connect(g.gain)
  o.connect(g).connect(master)
  o.start(t); lfo.start(t)
  bgmNodes.push(o, lfo)
  return { o, g, lfo }
}

function scheduleNote() {
  if (!bgmOn) return
  const scale = SCALES[bgmMood] || SCALES.map
  const base = bgmMood === 'battle' ? 174.6 : 196
  const deg = scale[Math.floor(Math.random() * scale.length)]
  const oct = Math.random() < 0.32 ? 2 : 1
  const freq = base * Math.pow(2, (deg + 12 * (oct - 1)) / 12)
  pluck(freq, bgmMood === 'battle' ? 0.11 : 0.15)
  // 偶尔来一个高八度的应答音
  if (Math.random() < 0.25) {
    setTimeout(() => pluck(freq * 2, 0.06), 260)
  }
  const gap = bgmMood === 'battle' ? 900 + Math.random() * 1400 : 1500 + Math.random() * 2600
  bgmTimer = setTimeout(scheduleNote, gap)
}

export function startBgm(mood = 'map') {
  init()
  bgmOn = true
  bgmMood = mood
  playAudioTrack(mood)
}

export function setBgmMood(mood) {
  bgmMood = mood
  if (bgmOn) playAudioTrack(mood)
}

export function stopBgm() {
  bgmOn = false
  if (bgmAudio) {
    try { bgmAudio.pause() } catch {}
    bgmAudio = null
    bgmTrackMood = ''
  }
  stopSynthBgm()
}
