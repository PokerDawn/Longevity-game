// DOM 界面层：登录、职业选择、结算、提示
// 用 DOM 而不是 Phaser 文本，中文排版与输入框体验更好

import { CLASSES } from '../data/gameData.js'
import { SFX, unlockAudio } from '../core/audio.js'

const overlay = () => document.getElementById('overlay')
const BASE = import.meta.env.BASE_URL || './'

function bgUrl(file) {
  return `${BASE}assets/bg/${file}`
}

export function clearOverlay() {
  const o = overlay()
  if (o) o.innerHTML = ''
}

export function toast(msg, ms = 1600) {
  const el = document.getElementById('toast')
  if (!el) return
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(el._t)
  el._t = setTimeout(() => el.classList.remove('show'), ms)
}

// ---------------- 登录 ----------------
export function showLogin({ mode = 'login', knownNames = [], onLogin, onRegister }) {
  clearOverlay()
  let cur = mode

  const wrap = document.createElement('div')
  wrap.className = 'screen bg-img'
  wrap.style.backgroundImage = `url("${bgUrl('login.jpg')}")`

  wrap.innerHTML = `
    <div class="veil"></div>
    <div class="title-wrap" style="margin-bottom:34px">
      <div class="game-title">问道长生</div>
      <div class="game-sub">横 · 版 · 动 · 作</div>
      <div class="seal">横</div>
    </div>
    <div class="panel">
      <h2 data-title>入道</h2>
      <div class="hint" data-hint>一介散修，从青岚山下的乱葬岗醒来。</div>
      <div class="field">
        <label>道号</label>
        <input data-name maxlength="8" placeholder="二到八字" autocomplete="off" />
      </div>
      <div class="field">
        <label>口令</label>
        <input data-pwd type="password" maxlength="16" placeholder="至少四位" autocomplete="off" />
      </div>
      <div class="error" data-err></div>
      <button class="btn primary" data-go>登 入</button>
      <div class="switch-line">
        <span data-switch-text>还没有道号？</span>
        <a data-switch>注册一个</a>
      </div>
    </div>
  `

  overlay().appendChild(wrap)

  const $name = wrap.querySelector('[data-name]')
  const $pwd = wrap.querySelector('[data-pwd]')
  const $err = wrap.querySelector('[data-err]')
  const $go = wrap.querySelector('[data-go]')
  const $title = wrap.querySelector('[data-title]')
  const $hint = wrap.querySelector('[data-hint]')
  const $switch = wrap.querySelector('[data-switch]')
  const $switchText = wrap.querySelector('[data-switch-text]')

  function paint() {
    const reg = cur === 'register'
    $title.textContent = reg ? '立道号' : '入道'
    $hint.textContent = reg
      ? '第一笔修为，从名字开始。口令只存在本机。'
      : knownNames.length
        ? `本机已有 ${knownNames.length} 个道号：${knownNames.slice(0, 3).join('、')}${knownNames.length > 3 ? '…' : ''}`
        : '一介散修，从青岚山下的乱葬岗醒来。'
    $go.textContent = reg ? '立 道' : '登 入'
    $switchText.textContent = reg ? '已有道号？' : '还没有道号？'
    $switch.textContent = reg ? '去登入' : '注册一个'
    $err.textContent = ''
  }

  paint()
  wrap.querySelector('[data-switch]').addEventListener('click', () => {
    cur = cur === 'login' ? 'register' : 'login'
    paint()
  })

  function submit() {
    unlockAudio()
    const name = $name.value.trim()
    const pwd = $pwd.value
    if (name.length < 2 || name.length > 8) return ($err.textContent = '道号要二到八字')
    if (pwd.length < 4) return ($err.textContent = '口令至少四位')
    SFX.ui()
    const res = cur === 'register' ? onRegister(name, pwd) : onLogin(name, pwd)
    if (!res.ok) $err.textContent = res.msg
  }

  $go.addEventListener('click', submit)
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit()
  })
  setTimeout(() => $name.focus(), 120)
}

// ---------------- 职业选择 ----------------
export function showClassSelect({ playerName, onPick, onBack }) {
  clearOverlay()
  const wrap = document.createElement('div')
  wrap.className = 'screen bg-img class-screen'
  wrap.style.backgroundImage = `url("${bgUrl('map2.jpg')}")`

  const cards = Object.values(CLASSES)
    .map((c) => {
      const pk = c.playable
      const stars = c.difficulty ? '★'.repeat(c.difficulty) + '☆'.repeat(5 - c.difficulty) : ''
      const stats = c.base
        ? `<div class="class-meta">
             <span>距离 <b>${c.reach || '近战'}</b></span>
             <span>难度 <b class="d${c.difficulty}">${stars}</b></span>
           </div>
           <div class="stats">
             <span>气血 <b>${c.base.hp}</b></span>
             <span>攻击 <b>${c.base.atk}</b></span>
             <span>防御 <b>${c.base.def}</b></span>
             <span>灵力 <b>${c.base.mp}</b></span>
           </div>`
        : ''
      return `
      <div class="class-card ${pk ? '' : 'locked'}" data-cls="${c.id}">
        ${pk ? '' : '<span class="badge-soon">敬请期待</span>'}
        <span class="glyph">${glyphOf(c.id)}</span>
        <h3>${c.name}</h3>
        <div class="role">${c.title} · ${c.element}行</div>
        <div class="desc">${c.desc}</div>
        ${stats}
      </div>`
    })
    .join('')

  wrap.innerHTML = `
    <div class="veil"></div>
    <div class="class-head">
      <h2>择一路走</h2>
      <p>${playerName}，三条路，只能走一条</p>
    </div>
    <div class="class-list">${cards}</div>
  `
  overlay().appendChild(wrap)

  wrap.querySelectorAll('.class-card').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.cls
      const c = CLASSES[id]
      if (!c.playable) {
        SFX.ui()
        toast('这一路还没开')
        return
      }
      unlockAudio()
      onPick(id)
    })
  })

  if (onBack) {
    const b = document.createElement('button')
    b.className = 'mini-btn'
    b.textContent = '返回'
    b.style.cssText = 'position:absolute;left:16px;top:52px;z-index:3'
    b.addEventListener('click', () => { SFX.ui(); onBack() })
    wrap.appendChild(b)
  }
}

function glyphOf(id) {
  return { tixiu: '拳', jianxiu: '剑', lingxiu: '符' }[id] || '道'
}

// ---------------- 顶部账号条 ----------------
export function showTopbar({ name, level, gold, onLogout, onMute, onReset }) {
  const el = document.createElement('div')
  el.className = 'topbar'
  el.innerHTML = `
    <div class="who">道号 <b>${name}</b> · 境界 <b>炼气 ${level} 层</b> · 灵石 <b>${gold}</b></div>
    <div class="actions">
      <button class="mini-btn" data-mute>音效开</button>
      <button class="mini-btn" data-reset>重开</button>
      <button class="mini-btn" data-logout>登出</button>
    </div>
  `
  overlay().appendChild(el)
  el.querySelector('[data-logout]').addEventListener('click', () => { SFX.ui(); onLogout?.() })
  el.querySelector('[data-reset]').addEventListener('click', () => { SFX.ui(); onReset?.() })
  const mb = el.querySelector('[data-mute]')
  mb.addEventListener('click', () => {
    const muted = onMute?.()
    mb.textContent = muted ? '音效关' : '音效开'
  })
  return () => el.remove()
}

// ---------------- 结算 ----------------
export function showResult(data, { onRetry, onNext, onMap }) {
  clearOverlay()
  const wrap = document.createElement('div')
  wrap.className = 'screen dark'

  const rows = data.rows
    .map((r) => `<div class="result-row"><span>${r.k}</span><b>${r.v}${r.up ? `<span class="up">${r.up}</span>` : ''}</b></div>`)
    .join('')

  // 纸上的品质色要压深，否则浅色在米黄纸上几乎看不见
  const INK_COLOR = {
    '#b9b6ab': '#6b6658',
    '#7fbf6a': '#2f6b3f',
    '#5aa9e6': '#1c5b8a',
    '#b07ce0': '#63389a',
    '#e0b64a': '#8a6a12'
  }
  const dropColor = INK_COLOR[data.drop?.css] || '#3f3826'

  const drop = data.drop
    ? `<div class="drop-box">拾得 <span class="q" style="color:${dropColor};font-weight:500">${data.drop.name}</span>
       <span style="color:#6a5c44">（${data.drop.desc}）</span>
       ${data.drop.note ? `<div style="margin-top:4px;font-size:12px;color:#2f6d4f">${data.drop.note}</div>` : ''}</div>`
    : `<div class="drop-box" style="border-left-color:#9a8a6a;color:#6a5c44">这一趟没掉什么好东西</div>`

  wrap.innerHTML = `
    <div class="panel result-panel scroll">
      <div class="result-head">
        <div>
          <h2>${data.title}</h2>
          <div class="sub" style="font-size:12px;letter-spacing:.2em;margin-top:6px">${data.sub || ''}</div>
        </div>
        <div class="rank">${data.rank}</div>
      </div>
      <div class="result-rows">${rows}</div>
      ${drop}
      <div class="result-actions">
        <button class="btn ghost" data-map>回山门</button>
        <button class="btn ghost" data-retry>再来一次</button>
        <button class="btn primary" data-next>${data.hasNext ? '下一关' : '回山门'}</button>
      </div>
    </div>
  `
  overlay().appendChild(wrap)

  const panel = wrap.querySelector('.result-panel')
  if (panel) panel.style.backgroundImage = `url("${BASE}assets/ui/paper.jpg")`
  wrap.querySelector('[data-map]').addEventListener('click', () => { SFX.ui(); onMap?.() })
  wrap.querySelector('[data-retry]').addEventListener('click', () => { SFX.ui(); onRetry?.() })
  wrap.querySelector('[data-next]').addEventListener('click', () => {
    SFX.ui()
    data.hasNext ? onNext?.() : onMap?.()
  })
}

// ---------------- 暂停 / 设置 ----------------
export function showPauseMenu({ onResume, onMap, onRetry, onMute, isMuted }) {
  clearOverlay()
  const wrap = document.createElement('div')
  wrap.className = 'screen dark pause-screen'
  wrap.innerHTML = `
    <div class="panel pause-panel">
      <h2 style="text-align:center;padding-left:0;letter-spacing:.5em">暂 停</h2>
      <div class="hint" style="text-align:center;margin-bottom:18px">结界暂闭，山风仍在</div>
      <button class="btn primary" data-resume>继 续</button>
      <div class="pause-grid">
        <button class="btn ghost" data-mute>${isMuted ? '音效：关' : '音效：开'}</button>
        <button class="btn ghost" data-retry>重打本关</button>
      </div>
      <button class="btn ghost" data-map style="margin-top:8px">返回山门</button>
      <div class="pause-keys">
        <span><b>A / D</b> 移动</span>
        <span><b>K</b> 跳跃（可二段）</span>
        <span><b>J</b> 普攻（↑+J 上挑）</span>
        <span><b>U I O P</b> 技能</span>
        <span><b>空格</b> 怒气技（怒气满）</span>
        <span><b>Shift</b> 慢走</span>
      </div>
      <div class="pause-key">Esc 继续 · 建议先摸清怪的起手</div>
    </div>
  `
  overlay().appendChild(wrap)

  const $mute = wrap.querySelector('[data-mute]')
  wrap.querySelector('[data-resume]').addEventListener('click', () => { SFX.ui(); onResume?.() })
  wrap.querySelector('[data-map]').addEventListener('click', () => { SFX.ui(); onMap?.() })
  wrap.querySelector('[data-retry]').addEventListener('click', () => { SFX.ui(); onRetry?.() })
  $mute.addEventListener('click', () => {
    const muted = onMute?.()
    $mute.textContent = muted ? '音效：关' : '音效：开'
  })
  return () => wrap.remove()
}

// ---------------- 死亡 ----------------
export function showDefeat({ onRetry, onMap }) {
  clearOverlay()
  const wrap = document.createElement('div')
  wrap.className = 'screen dark'
  wrap.innerHTML = `
    <div class="panel" style="text-align:center">
      <h2 style="text-align:center;padding-left:0;letter-spacing:.4em">气 绝</h2>
      <div class="hint" style="text-align:center;margin-bottom:22px">你倒在青岚山的雾里，石头记得你。</div>
      <button class="btn primary" data-retry>再来一次</button>
      <button class="btn ghost" data-map style="margin-top:8px">回山门</button>
    </div>
  `
  overlay().appendChild(wrap)
  wrap.querySelector('[data-retry]').addEventListener('click', () => { SFX.ui(); onRetry?.() })
  wrap.querySelector('[data-map]').addEventListener('click', () => { SFX.ui(); onMap?.() })
}
