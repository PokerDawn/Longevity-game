// 战斗 HUD：用 DOM 画，避免跟相机缩放一起变糊
// 技能格按职业生成，图标是 AI 素材（<技能id>.jpg），键位 U/I/O/L + 空格

import { CLASSES, FABAO, skillListOf, skillMp, expNeed } from '../data/gameData.js'
import { fabaoSvg } from './panels.js'

const BASE = import.meta.env.BASE_URL || './'
const icon = (id) => `${BASE}assets/ui/skills/${id}.jpg`

const GEAR = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
  <circle cx="12" cy="12" r="3.2"/>
  <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.7-1.2-1.7-3-2 .8a7.6 7.6 0 0 0-2.6-1.5L14.4 3h-3.4l-.4 2.6a7.6 7.6 0 0 0-2.6 1.5l-2-.8-1.7 3 1.7 1.2a7.6 7.6 0 0 0 0 3l-1.7 1.2 1.7 3 2-.8a7.6 7.6 0 0 0 2.6 1.5l.4 2.6h3.4l.4-2.6a7.6 7.6 0 0 0 2.6-1.5l2 .8 1.7-3z"/>
</svg>`

const DOOR = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
  <path d="M14 3H6v18h8"/><path d="M14 12h7"/><path d="M18 8.5 21.5 12 18 15.5"/><circle cx="9.5" cy="12" r=".9" fill="currentColor" stroke="none"/>
</svg>`

export default class BattleHUD {
  constructor(root, opts = {}) {
    this.root = root
    this.onPause = opts.onPause
    this.onExit = opts.onExit
    this.onOpenPanel = opts.onOpenPanel
    this.cls = CLASSES[opts.clsId] || CLASSES.tixiu
    this.skillLv = Object.assign({ U: 1, I: 0, O: 0, L: 0, Q: 1, ULT: 0 }, opts.skillLv || {})
    this.fabao = opts.fabao || null
    const initFbId = this.fabao?.fabaoId || this.fabao?.active || null
    this.slots = skillListOf(this.cls.id)

    this.el = document.createElement('div')
    this.el.className = 'battle-hud'
    this.el.innerHTML = `
      <div class="bh-tl">
        <div class="bh-who">${this.cls.name}</div>
        <div class="bh-bar hp"><i></i><span class="bh-hpnum"></span></div>
        <div class="bh-bar mp"><i></i></div>
        <div class="bh-bar rage"><i></i></div>
        <div class="bh-bar exp"><i></i><span class="bh-expnum"></span></div>
        <div class="bh-pips"></div>
        <div class="bh-buffs"></div>
      </div>

      <div class="bh-top">
        <button class="bh-btn" data-act="pause" title="设置 / 暂停（Esc）">${GEAR}</button>
        <button class="bh-btn" data-act="map" title="返回山门">${DOOR}</button>
      </div>

      <div class="bh-boss">
        <div class="bh-bossname"></div>
        <div class="bh-bar bossbar"><i></i></div>
        <div class="bh-pips boss"></div>
      </div>

      <div class="bh-combo"></div>

      <div class="bh-dock">
        <button class="bh-dock-btn" data-panel="fabao" title="法宝 (F)">法宝</button>
        <button class="bh-dock-btn" data-panel="skills" title="技能 (T)">技能</button>
        <button class="bh-dock-btn" data-panel="bag" title="背包 (B)">背包</button>
      </div>

      <div class="bh-skills">
        <div class="bh-skill fabao${initFbId ? '' : ' locked'}" data-k="FABAO" title="${initFbId ? '法宝技 (H)' : '未穿戴法宝（需炼丹炉炼制并在背包穿戴）'}">
          <div class="icon">${initFbId ? fabaoSvg(initFbId) : ''}</div>
          <span class="key">H</span>
          ${initFbId ? '' : '<div class="lock-lv">无</div>'}
          <div class="cd"></div>
          <div class="cdnum"></div>
        </div>
        ${this.slots.map((s) => {
          const isUlt = !!s.isUlt
          const key = isUlt ? '空格' : s.key
          const lv = this.skillLv[s.slot] || 0
          const locked = lv <= 0
          return `
          <div class="bh-skill${isUlt ? ' ult' : ''}${locked ? ' locked' : ''}" data-k="${s.slot}" title="${s.name}${locked ? `（Lv ${s.unlockLv || 1} 可习得）` : ''}">
            <img class="icon" src="${icon(s.id)}" alt="${s.name}" draggable="false" />
            <span class="key">${key}</span>
            ${locked ? `<div class="lock-lv">Lv${s.unlockLv || 1}</div>` : (isUlt ? '' : `<div class="cost">${skillMp(s.mp, lv)}</div>`)}
            <div class="cd"></div>
            <div class="cdnum"></div>
          </div>`
        }).join('')}
      </div>

      <div class="bh-vig"></div>
      <div class="bh-center"></div>
      <div class="bh-flash"></div>
      <div class="bh-hitmark"></div>
    `
    root.appendChild(this.el)

    this.$hp = this.el.querySelector('.hp i')
    this.$hpNum = this.el.querySelector('.bh-hpnum')
    this.$mp = this.el.querySelector('.mp i')
    this.$rage = this.el.querySelector('.rage i')
    this.$exp = this.el.querySelector('.exp i')
    this.$expNum = this.el.querySelector('.bh-expnum')
    this.$pips = this.el.querySelector('.bh-pips')
    this.$buffs = this.el.querySelector('.bh-buffs')
    this.$boss = this.el.querySelector('.bh-boss')
    this.$bossFill = this.el.querySelector('.bossbar i')
    this.$bossName = this.el.querySelector('.bh-bossname')
    this.$bossPips = this.el.querySelector('.bh-pips.boss')
    this.$combo = this.el.querySelector('.bh-combo')
    this.$center = this.el.querySelector('.bh-center')
    this.$flash = this.el.querySelector('.bh-flash')
    this.$skills = [...this.el.querySelectorAll('.bh-skill')]

    this.el.querySelector('[data-act="pause"]').addEventListener('click', (e) => {
      e.stopPropagation()
      this.onPause?.()
    })
    this.el.querySelector('[data-act="map"]').addEventListener('click', (e) => {
      e.stopPropagation()
      this.onExit?.()
    })
    this.el.querySelectorAll('[data-panel]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        this.onOpenPanel?.(btn.dataset.panel)
      })
    })

    this.pips = 0
    this.bossPips = 0
  }

  refreshSkills(skillLv, fabao) {
    this.skillLv = Object.assign({ U: 1, I: 0, O: 0, L: 0, Q: 1, ULT: 0 }, skillLv || {})
    if (fabao !== undefined) this.fabao = fabao
    this.$skills.forEach((el) => {
      const slot = el.dataset.k
      if (slot === 'FABAO') {
        const activeId = this.fabao?.fabaoId || this.fabao?.active || null
        const ic = el.querySelector('.icon')
        if (ic) ic.innerHTML = activeId ? fabaoSvg(activeId) : ''
        el.classList.toggle('locked', !activeId)
        let lk = el.querySelector('.lock-lv')
        if (!activeId && !lk) {
          lk = document.createElement('div')
          lk.className = 'lock-lv'
          lk.textContent = '无'
          el.appendChild(lk)
        } else if (activeId && lk) {
          lk.remove()
        }
        return
      }
      const conf = this.slots.find((s) => s.slot === slot)
      if (!conf) return
      const lv = this.skillLv[slot] || 0
      const locked = lv <= 0
      el.classList.toggle('locked', locked)
      const lockEl = el.querySelector('.lock-lv')
      const costEl = el.querySelector('.cost')
      if (locked) {
        if (!lockEl) {
          const d = document.createElement('div')
          d.className = 'lock-lv'
          d.textContent = `Lv${conf.unlockLv || 1}`
          el.appendChild(d)
        }
        if (costEl) costEl.style.display = 'none'
      } else {
        if (lockEl) lockEl.remove()
        if (costEl) {
          costEl.style.display = ''
          costEl.textContent = skillMp(conf.mp, lv)
        }
      }
    })
  }

  destroy() {
    this.el.remove()
  }

  setPips(n) {
    if (n === this.pips) return
    this.pips = n
    this.$pips.innerHTML = Array.from({ length: 3 }, (_, i) =>
      `<b class="${i < n ? 'on' : ''}"></b>`).join('')
  }

  setBossPips(n, cap) {
    if (!cap) { this.$bossPips.innerHTML = ''; this.bossPips = -1; return }
    const val = Math.max(0, Math.min(cap, Math.round(n || 0)))
    if (val === this.bossPips) return
    this.bossPips = val
    const pct = Math.round((val / cap) * 100)
    this.$bossPips.innerHTML = `<div class="bh-poise-track"><i style="width:${pct}%"></i><span>保护 ${val}/${cap}</span></div>`
  }

  update(p, boss, save) {
    if (!p) return
    const hpPct = Math.max(0, Math.min(1, p.hp / p.hpMax))
    this.$hp.style.width = (hpPct * 100) + '%'
    this.$hp.classList.toggle('low', hpPct < 0.4)
    this.$hpNum.textContent = `${Math.ceil(p.hp)} / ${p.hpMax}`
    this.$mp.style.width = Math.max(0, Math.min(1, p.mp / p.mpMax)) * 100 + '%'
    this.$rage.style.width = Math.min(100, p.rage) + '%'
    if (save && this.$exp) {
      const need = expNeed(save.level || 1)
      const pct = Math.max(0, Math.min(1, (save.exp || 0) / need))
      this.$exp.style.width = (pct * 100) + '%'
      if (this.$expNum) this.$expNum.textContent = `Lv.${save.level || 1}  ${save.exp || 0}/${need}`
    }

    // 受击条
    this.setPips(p.hitsTaken)
    this.el.classList.toggle('broken', p.breakT > 0)

    // 增益 / 负面状态胶囊
    if (this.$buffs) {
      const tags = []
      const sec = (ms) => (ms / 1000).toFixed(1) + 's'
      if (p.shield > 0 && p.shieldT > 0) tags.push(`<span class="bh-tag buff">护体 ${sec(p.shieldT)}</span>`)
      if (p.critBuffT > 0) tags.push(`<span class="bh-tag buff">剑心 ${sec(p.critBuffT)}</span>`)
      if (p.atkBuffT > 0) tags.push(`<span class="bh-tag buff">引灵 ${sec(p.atkBuffT)}</span>`)
      if (p.ultT > 0 && p.ultDef?.type === 'buff') tags.push(`<span class="bh-tag ult">明王 ${sec(p.ultT)}</span>`)
      if (p.skillBonusT > 0) tags.push(`<span class="bh-tag buff">穿身 +30%</span>`)
      if (p.slowT > 0) tags.push(`<span class="bh-tag debuff">迟缓 ${sec(p.slowT)}</span>`)
      if (p.rootT > 0) tags.push(`<span class="bh-tag debuff">缠绕 ${sec(p.rootT)}</span>`)
      if (p.poisonT > 0) tags.push(`<span class="bh-tag debuff">中毒 ${sec(p.poisonT)}</span>`)
      const html = tags.join('')
      if (html !== this._buffHtml) {
        this._buffHtml = html
        this.$buffs.innerHTML = html
      }
    }

    // 技能冷却与未学习状态
    this.$skills.forEach((el) => {
      const slot = el.dataset.k
      const cdEl = el.querySelector('.cd')
      const numEl = el.querySelector('.cdnum')
      if (slot === 'FABAO') {
        const activeId = p.fabao?.fabaoId || p.fabao?.active || null
        if (!activeId) {
          el.classList.add('locked')
          el.classList.remove('cooling')
          cdEl.style.height = '100%'
          numEl.textContent = ''
          return
        }
        el.classList.remove('locked')
        const fbDef = FABAO[activeId]
        const maxCd = fbDef?.skill?.cd || 16000
        const cd = p.fabaoCd || 0
        cdEl.style.height = cd > 0 ? Math.min(100, (cd / maxCd) * 100) + '%' : '0%'
        numEl.textContent = cd > 0 ? Math.ceil(cd / 1000) : ''
        el.classList.toggle('cooling', cd > 0)
        return
      }
      const conf = this.slots.find((s) => s.slot === slot)
      if (!conf) return

      const lv = (p.skillLv && p.skillLv[slot]) || 0
      if (lv <= 0) {
        el.classList.add('locked')
        el.classList.remove('ready', 'nomp', 'cooling')
        cdEl.style.height = '100%'
        numEl.textContent = ''
        return
      }
      el.classList.remove('locked')

      if (conf.isUlt) {
        const ready = p.rage >= 100
        el.classList.toggle('ready', ready)
        cdEl.style.height = ready ? '0%' : '100%'
        numEl.textContent = ''
        return
      }
      const cd = p.cd[slot] || 0
      cdEl.style.height = cd > 0 ? Math.min(100, (cd / conf.cd) * 100) + '%' : '0%'
      numEl.textContent = cd > 0 ? Math.ceil(cd / 1000) : ''
      const cost = skillMp(conf.mp, lv)
      const noMp = p.mp < cost
      el.classList.toggle('nomp', noMp && cd <= 0)
      el.classList.toggle('cooling', cd > 0)
    })

    // Boss
    if (boss && boss.alive) {
      this.$boss.classList.add('show')
      this.$bossName.textContent = `${boss.info.name}`
      this.$bossFill.style.width = Math.max(0, Math.min(1, boss.hp / boss.hpMax)) * 100 + '%'
      this.setBossPips(boss.hitsTaken, boss.hitsCap)
    } else {
      this.$boss.classList.remove('show')
    }
  }

  combo(n) {
    if (n > 1) {
      this.$combo.textContent = `${n} 连`
      this.$combo.classList.remove('pop')
      void this.$combo.offsetWidth
      this.$combo.classList.add('pop')
    } else {
      this.$combo.textContent = ''
    }
  }

  flash() {
    this.$flash.classList.remove('on')
    void this.$flash.offsetWidth
    this.$flash.classList.add('on')
    clearTimeout(this._flashT)
    this._flashT = setTimeout(() => this.$flash.classList.remove('on'), 260)
  }

  title(main, sub) {
    const d = document.createElement('div')
    d.className = 'bh-title'
    d.innerHTML = `<div class="t1">${main}</div><div class="t2">${sub}</div>`
    this.$center.appendChild(d)
    setTimeout(() => d.remove(), 2800)
  }

  wave(text) {
    const d = document.createElement('div')
    d.className = 'bh-wave'
    d.textContent = text
    this.$center.appendChild(d)
    setTimeout(() => d.remove(), 1200)
  }

  slash(big) {
    const d = document.createElement('div')
    d.className = 'bh-slash' + (big ? ' big' : '')
    d.textContent = big ? '斩杀' : '斩'
    this.$center.appendChild(d)
    this.$flash.classList.add('on')
    setTimeout(() => this.$flash.classList.remove('on'), 260)
    setTimeout(() => d.remove(), 1800)
  }

  tip(text) {
    const d = document.createElement('div')
    d.className = 'bh-tip'
    d.textContent = text
    this.$center.appendChild(d)
    setTimeout(() => d.remove(), 900)
  }
}

// 把 HUD 对齐到 Phaser 画布（FIT 模式下画布会留黑边），并按画布实际显示宽度动态调整 HUD 比例（适配 720p ~ 1080p/2K 全屏）
export function positionHud(root) {
  const canvas = document.querySelector('#holder canvas')
  if (!canvas || !root) return
  const r = canvas.getBoundingClientRect()
  root.style.left = r.left + 'px'
  root.style.top = r.top + 'px'
  root.style.width = r.width + 'px'
  root.style.height = r.height + 'px'
  const hudScale = Math.max(0.85, Math.min(1.32, r.width / 1280))
  root.style.setProperty('--hud-scale', hudScale.toFixed(3))
}
