// 造梦西游风格功能面板：技能（表格式）、背包（个人资料+装备/材料/道具）、法宝（灵砂升级）、炼丹炉（法宝炼制/装备强化/词条洗练）
// 全部 DOM，既可在大地图打开，也可在战斗关卡内随时打开

import {
  CLASSES, QUALITY, FABAO, FABAO_ELEMENTS, FABAO_MAX_LV, MATERIALS, CONSUMABLES,
  ENHANCE_TABLE, CORE_OUTPUT_AFFIXES, ACCESSORY_MAIN_LABELS, ENEMIES, BOSSES, REGION_MULT,
  enhanceStat, enhanceCapOf, makeFabaoItem, fabaoItemStats, fabaoSandCost,
  rollAffixes, reforgeGoldCost, sellPrice, recastAccessoryCost, recastAccessoryMain,
  skillListOf, skillMult, skillMp, skillUpCost, SKILL_MAX_LV, itemPower, statsAt, expNeed
} from '../data/gameData.js'
import { saveGame, currentUser, consumeMaterial } from '../core/save.js'
import { SFX } from '../core/audio.js'

const BASE = import.meta.env.BASE_URL || './'
const overlay = () => document.getElementById('overlay')

const SLOT_NAME = { weapon: '兵器', armor: '衣甲', accessory: '首饰', fabao: '法宝' }

function persist(save) {
  saveGame(currentUser(), save)
}

function money(n) {
  return (n || 0).toLocaleString('zh-CN')
}

function qcss(q) {
  return (QUALITY[q] || QUALITY[0]).css
}

function qClass(q) {
  const def = QUALITY[q] || QUALITY[0]
  return `q-${def.key}`
}

function qBorder(q) {
  const def = QUALITY[q] || QUALITY[0]
  return def.border || def.css
}

function closePanel() {
  const o = overlay()
  if (o) o.innerHTML = ''
}

function blockCanvasEvent(wrap) {
  for (const ev of ['pointerdown', 'mousedown', 'click']) {
    wrap.addEventListener(ev, (e) => e.stopPropagation())
  }
}

// 复用外层遮罩容器，避免每次点击切换页签/选中项时销毁重挂载触发 .screen fadeIn 闪屏
function createPanelWrap() {
  closePanel()
  const wrap = document.createElement('div')
  wrap.className = 'screen dark panel-screen'
  blockCanvasEvent(wrap)
  overlay().appendChild(wrap)
  return wrap
}

const artSrcCache = new Map()
function getCharArtSrc(id) {
  if (artSrcCache.has(id)) return artSrcCache.get(id)
  try {
    const gm = window.__game
    if (gm && gm.textures.exists(id)) {
      const b64 = gm.textures.getBase64(id)
      artSrcCache.set(id, b64)
      return b64
    }
  } catch {}
  return `${BASE}assets/chars/${id}.png`
}

// 真实水墨仙侠装备/首饰/法宝/材料贴图（public/assets/ui/items/*.png）
export function itemIconSvg(it) {
  if (!it) return ''
  if (it.slot === 'fabao') return fabaoSvg(it.fabaoId)
  let file = 'weapon_tixiu_low.png'
  const q = it.q || 0
  const tier = q <= 1 ? 'low' : q <= 3 ? 'mid' : 'high'
  const cls = (it.cls === 'jianxiu' || it.cls === 'lingxiu') ? it.cls : 'tixiu'
  if (it.slot === 'weapon') {
    file = `weapon_${cls}_${tier}.png`
  } else if (it.slot === 'armor') {
    file = `armor_${cls}_${tier}.png`
  } else if (it.slot === 'accessory') {
    const r = it.region === 2 ? 2 : it.region === 3 ? 3 : 1
    file = `acc_r${r}.png`
  }
  return `<img class="zm-item-img" src="${BASE}assets/ui/items/${file}?v=2" alt="${it.name || ''}" draggable="false" />`
}

export function matIconSvg(id) {
  return `<img class="zm-item-img" src="${BASE}assets/ui/items/mat_${id}.png?v=2" alt="${MATERIALS[id]?.name || id}" draggable="false" />`
}

export function fabaoSvg(id) {
  const fid = FABAO[id] ? id : 'pearl_umbrella'
  return `<img class="zm-item-img zm-fb-img" src="${BASE}assets/ui/items/fabao_${fid}.png?v=2" alt="${FABAO[fid]?.name || ''}" draggable="false" />`
}

function itemDisplayName(it) {
  if (!it) return ''
  if (it.slot === 'fabao') {
    const el = FABAO_ELEMENTS[it.elem]
    return `${it.name}${el ? `·${el.name}` : ''}`
  }
  return it.enhance > 0 ? `${it.name} +${it.enhance}` : it.name
}

function itemStatText(it) {
  if (!it) return ''
  if (it.slot === 'fabao') {
    const st = fabaoItemStats(it)
    const el = FABAO_ELEMENTS[it.elem]
    const fb = FABAO[it.fabaoId]
    return `Lv.${it.lv || 1}　成长率 <b>${it.growth}</b>　五行 <b style="color:${el?.color || '#ffd875'}">${el?.name || '无'}</b>（${el?.desc || ''}）<br/>气血 +${st.hp}　灵力 +${st.mp}　攻击 +${st.atk}　防御 +${st.def}${fb ? `<div class="inv-affixes"><span>主动：${fb.skill.name}</span></div>` : ''}`
  }
  const enh = it.enhance || 0
  const atk = enhanceStat(it.atk || 0, enh)
  const def = enhanceStat(it.def || 0, enh)
  const hpVal = enhanceStat(it.hp || (it.hpPct ? Math.round(it.hpPct * 4) : 0), enh)
  const mpVal = enhanceStat(it.mp || 0, enh)
  const crit = enhanceStat(it.crit || 0, enh)
  let base
  if (it.slot === 'weapon') {
    base = `攻击 +${atk}　防御 +${def}${crit ? `　会心 +${crit}` : ''}`
  } else if (it.slot === 'accessory') {
    const parts = []
    if (crit) parts.push(`会心 +${crit}`)
    if (mpVal) parts.push(`灵力上限 +${mpVal}`)
    if (def) parts.push(`防御 +${def}`)
    base = parts.join('　') || '首饰'
  } else {
    base = `气血 +${hpVal}　防御 +${def}${crit ? `　会心 +${crit}` : ''}`
  }
  if (!it.affixes?.length) return base
  return `${base}<div class="inv-affixes">${it.affixes.map((a) => `<span>${a.text}</span>`).join('')}</div>`
}

// ---------------- 1. 造梦风格：个人资料 & 背包 ----------------
export function showBag({ save, onClose }) {
  let selectedIdx = -1
  let selectedMatId = null
  let bagTab = 'equip'
  const wrap = createPanelWrap()

  const render = () => {
    const eq = save.equip
    const bag = save.bag || []
    const mats = save.materials || {}
    const cons = save.consumables || {}
    const st = statsAt(save.cls, save.level, eq, save.fabao)
    const cls = CLASSES[save.cls] || CLASSES.tixiu
    const totalPower = Math.round(st.hpMax * 0.4 + st.atk * 5 + st.def * 3.5 + st.crit * 400 + (st.armorPen || 0) * 180)
    const expMax = expNeed(save.level)
    const expPct = Math.min(100, Math.round((save.exp / expMax) * 100))
    const eqFb = eq.fabao
    const fbEl = eqFb ? FABAO_ELEMENTS[eqFb.elem] : null

    // 优先使用 Phaser 已抠除白底的角色透明立绘纹理（带缓存，切换页签不闪）
    const charImg = getCharArtSrc(cls.tex || save.cls)

    const slotBox = (slotKey, label, content, qIdx, badge = '') => `
      <div class="zm-eq-slot${content ? ` has ${qClass(qIdx)}` : ''}" data-eq="${slotKey}" style="${content ? `border-color:${qBorder(qIdx)}` : ''}" title="${label}${content ? '（点击卸下）' : ''}">
        ${content || `<span class="zm-eq-empty">${label}</span>`}
        ${badge ? `<span class="zm-slot-badge">${badge}</span>` : ''}
      </div>`

    const totalGrid = 20
    const blank = Math.max(0, totalGrid - bag.length)
    const cells = bag.slice(0, totalGrid).map((it, i) => {
      const qDef = QUALITY[it.q] || QUALITY[0]
      const tag = it.slot === 'fabao'
        ? `${FABAO_ELEMENTS[it.elem]?.name || '宝'}·${it.growth}`
        : (it.enhance > 0 ? `+${it.enhance} ${qDef.name}` : qDef.name)
      return `
        <div class="zm-cell ${qClass(it.q)}${selectedIdx === i ? ' sel' : ''}" data-idx="${i}" style="--qc:${qBorder(it.q)}" title="${itemDisplayName(it)}">
          ${itemIconSvg(it)}
          <span class="zm-cell-lv">${tag}</span>
        </div>`
    }).join('')

    // 一键出售仅针对普通绿色灵品装备（q=0），绝不误卖法宝与高阶装
    const hasJunk = bag.some((it) => it.slot !== 'fabao' && (it.q || 0) === 0)

    const renderRightEquip = () => `
      <div class="zm-grid-5x4">
        ${cells}
        ${Array.from({ length: blank }, () => '<div class="zm-cell empty"></div>').join('')}
      </div>
      <div class="zm-detail-box" data-detail>
        点击方格内装备/法宝查看详情、对比战力、穿戴或卖出（强化与洗练请前往大地图「炼丹炉」）
      </div>
      <div class="zm-bag-foot">
        <div class="zm-gold-box"><span>灵石</span><b>${money(save.gold)}</b></div>
        <div class="zm-foot-btns">
          ${hasJunk ? '<button class="zm-btn" data-sell-junk>一键出售绿装</button>' : ''}
          <span class="zm-cap">${bag.length} / 24</span>
        </div>
      </div>`

    const matEntries = Object.entries(mats).filter(([id, cnt]) => cnt > 0 && MATERIALS[id])
    const renderRightMat = () => {
      const mCells = matEntries.slice(0, 20).map(([id, cnt]) => {
        const m = MATERIALS[id]
        return `
          <div class="zm-cell ${qClass(m.q)}${selectedMatId === id ? ' sel' : ''}" data-mat="${id}" style="--qc:${qBorder(m.q)}" title="${m.name}">
            ${matIconSvg(id)}
            <span class="zm-cell-lv">×${cnt}</span>
          </div>`
      }).join('')
      const mBlank = Math.max(0, 20 - matEntries.length)
      const selMat = selectedMatId && MATERIALS[selectedMatId] && mats[selectedMatId] > 0 ? MATERIALS[selectedMatId] : null
      const detailHtml = selMat
        ? `<div class="zm-det-top"><b style="color:${qcss(selMat.q)}">${selMat.name}</b><span>数量 ×${mats[selMat.id]}</span><span>来源：${selMat.source}</span></div><div class="zm-det-stats">${selMat.desc}</div>`
        : '强化石、秘境灵砂、破境丹、洗练石与保底符存放在此处；点击材料查看来源与用途。'
      return `
        <div class="zm-grid-5x4">
          ${mCells}
          ${Array.from({ length: mBlank }, () => '<div class="zm-cell empty"></div>').join('')}
        </div>
        <div class="zm-detail-box" data-mat-detail>${detailHtml}</div>
        <div class="zm-bag-foot">
          <div class="zm-gold-box"><span>灵石</span><b>${money(save.gold)}</b></div>
          <span class="zm-cap">材料 ${matEntries.length} / 20</span>
        </div>`
    }

    const consEntries = Object.entries(cons).filter(([id, cnt]) => cnt > 0 && CONSUMABLES[id])
    const renderRightItem = () => `
      <div class="zm-grid-5x4">
        ${consEntries.slice(0, 20).map(([id, cnt]) => `
          <div class="zm-cell" data-cons="${id}" style="--qc:${qcss(CONSUMABLES[id].q || 1)}">
            <span class="zm-cell-lv">×${cnt}</span>
          </div>`).join('')}
        ${Array.from({ length: Math.max(0, 20 - consEntries.length) }, () => '<div class="zm-cell empty"></div>').join('')}
      </div>
      <div class="zm-detail-box">囊中暂无消耗道具（符箓与特殊消耗品将在后续版本开放）</div>
      <div class="zm-bag-foot">
        <div class="zm-gold-box"><span>灵石</span><b>${money(save.gold)}</b></div>
        <span class="zm-cap">道具 ${consEntries.length} / 20</span>
      </div>`

    wrap.innerHTML = `
      <div class="zm-win">
        <button class="zm-close-x" data-close title="关闭">✕</button>
        <div class="zm-bag-layout">
          <!-- 左：个人资料 -->
          <div class="zm-profile">
            <div class="zm-title-tag">个人资料</div>
            <div class="zm-prof-head">
              <div class="zm-prof-meta">
                <div class="zm-prof-row"><span>道号</span><b>${currentUser() || '散修'}</b></div>
                <div class="zm-prof-row"><span>战斗力</span><b class="gold">${totalPower}</b></div>
              </div>
              <div class="zm-lv-wing"><span>${save.level}</span></div>
            </div>

            <div class="zm-stage">
              <div class="zm-stage-col">
                ${slotBox('weapon', '兵器', eq.weapon ? itemIconSvg(eq.weapon) : '', eq.weapon ? eq.weapon.q : 0, eq.weapon?.enhance > 0 ? `+${eq.weapon.enhance}` : '')}
                ${slotBox('armor', '衣甲', eq.armor ? itemIconSvg(eq.armor) : '', eq.armor ? eq.armor.q : 0, eq.armor?.enhance > 0 ? `+${eq.armor.enhance}` : '')}
              </div>
              <div class="zm-char-box">
                <img src="${charImg}" alt="${cls.name}" onerror="this.style.display='none'" />
                <div class="zm-char-cls">${cls.name} · ${cls.element}行</div>
              </div>
              <div class="zm-stage-col">
                ${slotBox('fabao', '法宝', eqFb ? fabaoSvg(eqFb.fabaoId) : '', eqFb ? (eqFb.q ?? 2) : 0, eqFb ? `${fbEl?.name || ''}Lv${eqFb.lv}` : '')}
                ${slotBox('accessory', '首饰', eq.accessory ? itemIconSvg(eq.accessory) : '', eq.accessory ? eq.accessory.q : 0, eq.accessory?.enhance > 0 ? `+${eq.accessory.enhance}` : '')}
              </div>
            </div>

            <div class="zm-stats-grid">
              <div class="zm-stat-pill"><span>HP</span><b>${st.hpMax}</b></div>
              <div class="zm-stat-pill"><span>MP</span><b>${st.mpMax}</b></div>
              <div class="zm-stat-pill"><span>攻击</span><b>${st.atk}</b></div>
              <div class="zm-stat-pill"><span>防御</span><b>${st.def}</b></div>
              <div class="zm-stat-pill"><span>会心</span><b>${Math.round(st.crit * 100)}%</b></div>
              <div class="zm-stat-pill"><span>暴伤</span><b>${Math.round((st.critMult + (st.critDmgBonus || 0)) * 100)}%</b></div>
              <div class="zm-stat-pill"><span>破防</span><b>${Math.round((st.armorPen || 0) * 100)}%</b></div>
              <div class="zm-stat-pill"><span>冷却</span><b>−${Math.round((st.cdr || 0) * 100)}%</b></div>
            </div>

            <div class="zm-exp-row">
              <span>EXP</span>
              <div class="zm-exp-bar"><i style="width:${expPct}%"></i><b>${save.exp} / ${expMax}</b></div>
            </div>
          </div>

          <!-- 右：囊中装备 / 材料 / 道具 -->
          <div class="zm-bag-right">
            <div class="zm-tabs">
              <button class="zm-tab${bagTab === 'equip' ? ' on' : ''}" data-btab="equip">装 备</button>
              <button class="zm-tab${bagTab === 'mat' ? ' on' : ''}" data-btab="mat">材 料</button>
              <button class="zm-tab${bagTab === 'item' ? ' on' : ''}" data-btab="item">道 具</button>
            </div>
            ${bagTab === 'equip'
              ? renderRightEquip()
              : bagTab === 'mat'
                ? renderRightMat()
                : renderRightItem()}
          </div>
        </div>
      </div>
    `

    wrap.querySelector('[data-close]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); closePanel(); onClose?.()
    })

    wrap.querySelectorAll('[data-btab]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation(); SFX.ui(); bagTab = b.dataset.btab; selectedIdx = -1; render()
      })
    })

    // 左侧已穿戴兵器/衣甲/首饰/法宝点击卸下
    for (const k of ['weapon', 'armor', 'accessory', 'fabao']) {
      wrap.querySelector(`[data-eq="${k}"]`).addEventListener('click', (e) => {
        e.stopPropagation()
        const it = eq[k]
        if (!it || save.bag.length >= 24) { SFX.ui(); return }
        save.bag.push(it)
        eq[k] = null
        SFX.ui(); persist(save); render()
      })
    }

    const sellJunkBtn = wrap.querySelector('[data-sell-junk]')
    if (sellJunkBtn) {
      sellJunkBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        let gained = 0
        save.bag = save.bag.filter((it) => {
          if (it.slot !== 'fabao' && (it.q || 0) === 0) { gained += sellPrice(it); return false }
          return true
        })
        save.gold += gained
        selectedIdx = -1
        SFX.sell?.() || SFX.ui()
        persist(save); render()
      })
    }

    const showDetail = (idx) => {
      const it = save.bag[idx]
      if (!it) return
      const cur = eq[it.slot]
      const dP = itemPower(it) - itemPower(cur)
      const diff = cur ? `对比身上：${dP >= 0 ? '+' : '−'}${Math.abs(dP)} 战力` : '该部位空置'
      const detail = wrap.querySelector('[data-detail]')
      detail.innerHTML = `
        <div class="zm-det-top">
          <b style="color:${qcss(it.q)}">${itemDisplayName(it)}</b>
          <span>${it.slot === 'fabao' ? '法宝' : QUALITY[it.q].name} · ${SLOT_NAME[it.slot] || '装备'}</span>
          <span class="${dP >= 0 ? 'up' : 'down'}">${diff}</span>
        </div>
        <div class="zm-det-stats">${itemStatText(it)}</div>
        <div class="zm-det-acts">
          <button class="zm-btn primary" data-equip>穿 戴</button>
          <button class="zm-btn" data-sell>卖出 +${money(sellPrice(it))} 灵石</button>
        </div>`
      detail.querySelector('[data-equip]').addEventListener('click', (e) => {
        e.stopPropagation()
        const old = eq[it.slot]
        eq[it.slot] = it
        save.bag.splice(idx, 1)
        if (old) save.bag.push(old)
        selectedIdx = -1
        SFX.ui(); persist(save); render()
      })
      detail.querySelector('[data-sell]').addEventListener('click', (e) => {
        e.stopPropagation()
        save.gold += sellPrice(it)
        save.bag.splice(idx, 1)
        selectedIdx = -1
        SFX.sell?.() || SFX.ui()
        persist(save); render()
      })
    }

    wrap.querySelectorAll('.zm-cell[data-idx]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        const idx = Number(el.dataset.idx)
        if (!save.bag[idx]) return
        SFX.ui()
        selectedIdx = idx
        wrap.querySelectorAll('.zm-cell.sel').forEach((n) => n.classList.remove('sel'))
        el.classList.add('sel')
        showDetail(idx)
      })
    })

    wrap.querySelectorAll('.zm-cell[data-mat]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        const id = el.dataset.mat
        const m = MATERIALS[id]
        if (!m) return
        selectedMatId = id
        SFX.ui()
        wrap.querySelectorAll('.zm-cell[data-mat].sel').forEach((n) => n.classList.remove('sel'))
        el.classList.add('sel')
        const box = wrap.querySelector('[data-mat-detail]')
        if (box) {
          box.innerHTML = `<div class="zm-det-top"><b style="color:${qcss(m.q)}">${m.name}</b><span>数量 ×${save.materials?.[m.id] || 0}</span><span>来源：${m.source}</span></div><div class="zm-det-stats">${m.desc}</div>`
        }
      })
    })
  }

  render()
}

// ---------------- 2. 造梦风格：技能界面（黑蓝水墨表格式） ----------------
function effectText(s, lv) {
  const effLv = Math.max(1, lv)
  const m = (v) => Math.round(v * 100) / 100
  switch (s.type) {
    case 'shield': return `护盾 ${Math.round((s.shieldPct + 0.03 * (effLv - 1)) * 100)}%`
    case 'buffCrit': return `会心 +${Math.round((s.critAdd + 0.04 * (effLv - 1)) * 100)}%`
    case 'buffAtk': return `攻击 +${Math.round((s.atkBoost + 0.024 * (effLv - 1)) * 100 - 100)}%`
    case 'blink': return `穿身 ×${m(skillMult(s.mult, effLv))}`
    case 'orbit': return `6剑 ×${m(skillMult(s.mult, effLv))}`
    case 'dashStrike': return `${s.hits}段 ×${m(skillMult(s.mult, effLv))}`
    case 'barrage': return `${s.hits}柱 ×${m(skillMult(s.mult, effLv))}`
    case 'buff': return `攻×${m(s.atkBoost + 0.04 * (effLv - 1))} 减伤${Math.round((s.dr || 0) * 100)}%`
    default: return `威力 ×${m(skillMult(s.mult || 0, effLv))}`
  }
}

export function showSkills({ save, onClose }) {
  const cls = CLASSES[save.cls] || CLASSES.tixiu
  const list = skillListOf(save.cls)
  const p = cls.passive
  const wrap = createPanelWrap()

  const render = () => {
    const rows = list.map((s) => {
      const lv = save.skillLv[s.slot] || 0
      const locked = lv <= 0
      const isUlt = !!s.isUlt
      const max = !locked && lv >= SKILL_MAX_LV
      const reqLv = s.unlockLv || 1
      const learnCost = s.learnCost || 0
      const upCost = skillUpCost(lv)
      const lvOk = save.level >= reqLv
      const canAct = locked ? (lvOk && save.gold >= learnCost) : (!max && save.gold >= upCost)

      return `
        <tr class="zm-sk-row${locked ? ' locked' : ''}" data-slot="${s.slot}">
          <td class="c-name">${s.name}</td>
          <td class="c-icon">
            <div class="zm-sk-icon-box">
              <img src="${BASE}assets/ui/skills/${s.id}.jpg" alt="${s.name}" draggable="false" />
              ${locked
                ? `<span class="zm-sk-learn">学习</span>`
                : `<span class="zm-sk-lv">LV.${lv}</span>`}
            </div>
          </td>
          <td class="c-desc">
            <div class="d-main">${s.desc || ''}</div>
            <div class="d-sub">
              ${effectText(s, lv)} · ${isUlt ? '怒气100' : `灵力${skillMp(s.mp, Math.max(1, lv))}`}
              ${locked ? ` · 需Lv${reqLv}（${money(learnCost)}灵石）` : (!max ? ` · 升级 ${money(upCost)}灵石` : ' · 已圆满')}
            </div>
          </td>
          <td class="c-key"><span class="zm-key-cap">${isUlt ? '空格' : s.key}</span></td>
          <td class="c-act">
            <button class="zm-sk-btn${canAct ? ' ready' : ''}" data-act ${canAct ? '' : 'disabled'}>
              ${locked ? '学习' : (max ? '圆满' : '升级')}
            </button>
          </td>
        </tr>`
    }).join('')

    wrap.innerHTML = `
      <div class="zm-sk-win">
        <div class="zm-sk-top">
          <div class="zm-sk-who">${cls.name} · Lv ${save.level}</div>
          <button class="zm-sk-back" data-close>返 回</button>
        </div>
        <div class="zm-sk-body">
          <div class="zm-sk-left">
            <div class="zm-xinfa-card">
              <div class="xf-head">宗门心法</div>
              <div class="xf-body">
                <div class="xf-badge">${cls.element}</div>
                <div class="xf-title">${p.name}</div>
              </div>
              <div class="xf-desc">${p.desc}</div>
              <div class="xf-meta">当前境界：Lv ${save.level}</div>
            </div>
            <div class="zm-xinfa-card">
              <div class="xf-head">修习指引</div>
              <div class="xf-desc">
                1级自带 U 技；2级可学 I 技；3级可学 O 技；4级领悟空格绝技；5级可学 L 技。
              </div>
            </div>
          </div>

          <div class="zm-sk-right">
            <table class="zm-sk-table">
              <thead>
                <tr>
                  <th>技能名称</th>
                  <th>技能图标</th>
                  <th>技能说明</th>
                  <th>按键</th>
                  <th>技能升级</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
        <div class="zm-sk-foot">
          <div class="zm-sk-tabs">
            <span class="on">主动技能</span>
            <span data-open-bag>个人背包</span>
            <span data-open-fabao>法宝</span>
          </div>
          <div class="zm-soul-badge">
            <b>灵石</b>
            <span>${money(save.gold)}</span>
          </div>
        </div>
      </div>
    `

    wrap.querySelector('[data-close]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); closePanel(); onClose?.()
    })
    wrap.querySelector('[data-open-bag]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); showBag({ save, onClose })
    })
    wrap.querySelector('[data-open-fabao]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); showFabao({ save, onClose })
    })

    wrap.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation()
        const slot = btn.closest('.zm-sk-row').dataset.slot
        const conf = list.find((x) => x.slot === slot)
        if (!conf) return
        const lv = save.skillLv[slot] || 0
        if (lv <= 0) {
          if (save.level < (conf.unlockLv || 1) || save.gold < (conf.learnCost || 0)) { SFX.ui(); return }
          save.gold -= (conf.learnCost || 0)
          save.skillLv[slot] = 1
          SFX.levelup?.(); persist(save); render()
          return
        }
        if (lv >= SKILL_MAX_LV) return
        const cost = skillUpCost(lv)
        if (save.gold < cost) { SFX.ui(); return }
        save.gold -= cost
        save.skillLv[slot] = lv + 1
        SFX.shield?.(); persist(save); render()
      })
    })
  }

  render()
}

// ---------------- 3. 造梦风格：法宝界面（仅展示当前穿戴法宝 + 秘境灵砂升级） ----------------
export function showFabao({ save, onClose }) {
  if (!save.equip?.fabao || !FABAO[save.equip.fabao.fabaoId]) {
    showFurnace({ save, onClose })
    return
  }
  const wrap = createPanelWrap()

  const render = () => {
    const item = save.equip?.fabao
    if (!item || !FABAO[item.fabaoId]) {
      showFurnace({ save, onClose })
      return
    }
    const fb = FABAO[item.fabaoId]
    const el = FABAO_ELEMENTS[item.elem] || FABAO_ELEMENTS.metal
    const lv = item.lv || 1
    const st = fabaoItemStats(item)
    const max = lv >= FABAO_MAX_LV
    const nextSt = max ? null : fabaoItemStats({ ...item, lv: lv + 1 })
    const sandNeed = fabaoSandCost(lv)
    const sandHave = save.materials?.spirit_sand || 0
    const canUp = !max && sandHave >= sandNeed

    const statLine = (label, cur, nxt) => `
      <div class="zm-stat-pill">
        <span>${label}</span>
        <b>${cur}${nxt && nxt > cur ? ` <em class="zm-next">→${nxt}</em>` : ''}</b>
      </div>`

    wrap.innerHTML = `
      <div class="zm-win">
        <button class="zm-close-x" data-close title="关闭">✕</button>
        <div class="zm-fb-layout">
          <!-- 左：当前已穿戴法宝属性与灵砂升级 -->
          <div class="zm-fb-left">
            <div class="zm-title-tag">法 宝（已穿戴）</div>
            <div class="zm-fb-main">
              <div class="zm-fb-preview">
                <div class="zm-fb-name" style="color:${fb.color}">${fb.name}</div>
                <div class="zm-fb-art">${fabaoSvg(fb.id)}</div>
              </div>
              <div class="zm-fb-props">
                <div class="zm-stat-pill"><span>等级</span><b>${lv} / ${FABAO_MAX_LV}</b></div>
                <div class="zm-stat-pill"><span>成长率</span><b class="gold">${item.growth}</b></div>
                <div class="zm-stat-pill"><span>五行</span><b style="color:${el.color}">${el.name}行 · ${el.desc}</b></div>
              </div>
            </div>

            <div class="zm-stats-grid">
              ${statLine('气血', st.hp, nextSt?.hp)}
              ${statLine('灵力', st.mp, nextSt?.mp)}
              ${statLine('攻击', st.atk, nextSt?.atk)}
              ${statLine('防御', st.def, nextSt?.def)}
            </div>

            <div class="zm-fb-up-row">
              <span>灵砂</span>
              <div class="zm-exp-bar"><i style="width:${max ? 100 : Math.min(100, Math.round((sandHave / sandNeed) * 100))}%"></i><b>${max ? '已满级' : `${sandHave} / ${sandNeed} 秘境灵砂`}</b></div>
              <button class="zm-btn${canUp ? ' primary' : ''}" data-fb-up ${canUp ? '' : 'disabled'}>${max ? '满级' : '灵砂升级'}</button>
            </div>
          </div>

          <!-- 右：法宝主动技 -->
          <div class="zm-fb-right">
            <div class="zm-fb-sk-title">法宝技能（战斗按 H 释放）</div>
            <div class="zm-fb-sk-head">
              <div class="zm-fb-sk-icon">${fabaoSvg(fb.id)}</div>
              <div class="zm-fb-sk-name">${fb.skill.name}</div>
            </div>
            <div class="zm-fb-sk-desc">${fb.skill.desc}</div>
            ${el.key === 'wood' ? '<div class="zm-fb-elem-tip">木行加持：本法宝主动技效果额外提升 +25%</div>' : ''}
            <div class="zm-fb-sk-cd">冷却时间：${Math.round(fb.skill.cd / 1000)} 秒　·　秘境灵砂由秘境副本产出</div>
            <div class="zm-fb-actions">
              <button class="zm-btn" data-fb-unequip>卸回背包</button>
              <button class="zm-btn" data-open-bag>返回背包</button>
            </div>
          </div>
        </div>
      </div>
    `

    wrap.querySelector('[data-close]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); closePanel(); onClose?.()
    })
    wrap.querySelector('[data-open-bag]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); showBag({ save, onClose })
    })
    wrap.querySelector('[data-fb-unequip]').addEventListener('click', (e) => {
      e.stopPropagation()
      if (save.bag.length >= 24) { SFX.ui(); return }
      save.bag.push(save.equip.fabao)
      save.equip.fabao = null
      SFX.ui(); persist(save); showBag({ save, onClose })
    })
    wrap.querySelector('[data-fb-up]')?.addEventListener('click', (e) => {
      e.stopPropagation()
      if (max || !consumeMaterial(save, 'spirit_sand', sandNeed)) { SFX.ui(); return }
      item.lv = lv + 1
      SFX.enhanceOk?.() || SFX.shield?.()
      persist(save); render()
    })
  }

  render()
}

// ---------------- 4. 造梦风格：综合炼丹炉（法宝炼制 / 装备强化 / 词条洗练） ----------------
export function showFurnace({ save, onClose, tab = 'forge' }) {
  let activeTab = tab // 'forge' | 'enhance' | 'reforge'
  let picks = []
  let lastForged = null
  let selectedTarget = null // { source: 'equip'|'bag', key: 'weapon'|'armor'|idx }
  let useProtect = false
  let feedbackMsg = ''
  let feedbackOk = true
  const wrap = createPanelWrap()

  const getTargetItem = () => {
    if (!selectedTarget) return null
    if (selectedTarget.source === 'equip') return save.equip?.[selectedTarget.key] || null
    return save.bag?.[selectedTarget.key] || null
  }

  const collectEquipCandidates = (minQ = 0, includeAnyAcc = false) => {
    const out = []
    for (const k of ['weapon', 'armor', 'accessory']) {
      const it = save.equip?.[k]
      if (it && ((it.q || 0) >= minQ || (includeAnyAcc && it.slot === 'accessory'))) {
        out.push({ source: 'equip', key: k, item: it, equipped: true })
      }
    }
    ;(save.bag || []).forEach((it, idx) => {
      if (it && it.slot !== 'fabao' && ((it.q || 0) >= minQ || (includeAnyAcc && it.slot === 'accessory'))) {
        out.push({ source: 'bag', key: idx, item: it, equipped: false })
      }
    })
    return out
  }

  const render = () => {
    const tabBar = `
      <div class="zm-fur-tabs">
        <button class="zm-tab${activeTab === 'forge' ? ' on' : ''}" data-ftab="forge">法宝炼制</button>
        <button class="zm-tab${activeTab === 'enhance' ? ' on' : ''}" data-ftab="enhance">装备强化</button>
        <button class="zm-tab${activeTab === 'reforge' ? ' on' : ''}" data-ftab="reforge">词条洗练</button>
      </div>`

    let bodyHtml = ''

    if (activeTab === 'forge') {
      const bag = save.bag || []
      // 仅允许普通兵器/衣甲作为炼宝材料
      picks = picks.filter((idx) => idx >= 0 && idx < bag.length && bag[idx]?.slot !== 'fabao')
      const cost = 300
      const canForge = picks.length === 3 && save.gold >= cost && bag.length <= 24

      const slotHtml = [0, 1, 2].map((si) => {
        const bIdx = picks[si]
        const it = bIdx !== undefined ? bag[bIdx] : null
        return `
          <div class="zm-fur-slot${it ? ' has' : ''}" data-fslot="${si}" style="${it ? `border-color:${qcss(it.q)}` : ''}" title="${it ? `${it.name}（点击退回）` : '点击右侧装备放入'}">
            ${it ? `${itemIconSvg(it)}<span>${it.name}</span>` : '<span>材料槽</span>'}
          </div>`
      }).join('')

      const pickCells = bag.slice(0, 20).map((it, i) => {
        const isFb = it.slot === 'fabao'
        const picked = picks.includes(i)
        const qDef = QUALITY[it.q] || QUALITY[0]
        return `
          <div class="zm-cell ${qClass(it.q)}${picked ? ' sel' : ''}${isFb ? ' disabled' : ''}" ${isFb ? '' : `data-fpick="${i}"`} style="--qc:${qBorder(it.q)}" title="${itemDisplayName(it)}${isFb ? '（法宝不可作材料）' : ''}">
            ${itemIconSvg(it)}
            <span class="zm-cell-lv">${isFb ? '法宝' : (picked ? '已选' : qDef.name)}</span>
          </div>`
      }).join('')
      const blank = Math.max(0, 20 - bag.length)

      const lastHtml = lastForged
        ? (() => {
            const el = FABAO_ELEMENTS[lastForged.elem]
            return `<div class="zm-fur-result ok">炼成 <b style="color:${qcss(lastForged.q)}">${lastForged.name}</b> · 成长率 <b>${lastForged.growth}</b> · 五行 <b style="color:${el?.color}">${el?.name}（${el?.desc}）</b>，已收进背包！</div>`
          })()
        : '<div class="zm-fur-result">法宝可重复炼制以刷取更高成长率（1.0~2.2）与心仪五行（金攻/木技/水蓝/火血/土防），成品存入背包「装备」页签穿戴。</div>'

      bodyHtml = `
        <div class="zm-fb-layout">
          <div class="zm-fb-left">
            <div class="zm-fur-head">三器合宝：放入 3 件兵器/衣甲 + 300 灵石，随机炼制法宝</div>
            <div class="zm-fur-slots" style="margin:12px 0">
              ${slotHtml}
              <button class="zm-btn${canForge ? ' primary' : ''}" data-forge ${canForge ? '' : 'disabled'}>开炉炼宝</button>
            </div>
            ${lastHtml}
            <div class="zm-bag-foot">
              <div class="zm-gold-box"><span>灵石</span><b>${money(save.gold)}</b></div>
              <div class="zm-foot-btns">
                ${save.equip?.fabao ? '<button class="zm-btn primary" data-open-fabao>查看穿戴法宝</button>' : ''}
                <button class="zm-btn" data-open-bag>打开背包</button>
              </div>
            </div>
          </div>

          <div class="zm-fb-right">
            <div class="zm-fur-head" style="margin-bottom:8px">囊中材料池（点击兵器/衣甲放入材料槽）</div>
            <div class="zm-grid-5x4">
              ${pickCells}
              ${Array.from({ length: blank }, () => '<div class="zm-cell empty"></div>').join('')}
            </div>
          </div>
        </div>`
    } else if (activeTab === 'enhance') {
      const cands = collectEquipCandidates(0)
      let curItem = getTargetItem()
      if (!curItem || curItem.slot === 'fabao') {
        selectedTarget = cands[0] ? { source: cands[0].source, key: cands[0].key } : null
        curItem = getTargetItem()
      }
      const cap = enhanceCapOf(save)
      const curLv = curItem?.enhance || 0
      const atCap = curItem && curLv >= cap
      const nextCfg = curItem && !atCap ? ENHANCE_TABLE[curLv + 1] : null
      const stoneHave = save.materials?.enhance_stone || 0
      const protHave = save.materials?.protect_talisman || 0
      if (protHave <= 0) useProtect = false
      const effRate = nextCfg ? (useProtect ? 1 : nextCfg.rate) : 0
      const canEnh = !!(curItem && nextCfg && save.gold >= nextCfg.gold && stoneHave >= nextCfg.stone)

      const previewHtml = curItem ? (() => {
        const lines = []
        if (curItem.atk) lines.push(`攻击：${enhanceStat(curItem.atk, curLv)}${nextCfg ? ` → <b class="up">${enhanceStat(curItem.atk, curLv + 1)}</b>` : ''}`)
        if (curItem.hp) lines.push(`气血：${enhanceStat(curItem.hp, curLv)}${nextCfg ? ` → <b class="up">${enhanceStat(curItem.hp, curLv + 1)}</b>` : ''}`)
        if (curItem.mp) lines.push(`灵力：${enhanceStat(curItem.mp, curLv)}${nextCfg ? ` → <b class="up">${enhanceStat(curItem.mp, curLv + 1)}</b>` : ''}`)
        if (curItem.def) lines.push(`防御：${enhanceStat(curItem.def, curLv)}${nextCfg ? ` → <b class="up">${enhanceStat(curItem.def, curLv + 1)}</b>` : ''}`)
        if (curItem.crit) lines.push(`会心：${enhanceStat(curItem.crit, curLv)}${nextCfg ? ` → <b class="up">${enhanceStat(curItem.crit, curLv + 1)}</b>` : ''}`)
        return `
          <div class="zm-enh-card">
            <div class="zm-enh-head">
              <div class="zm-enh-icon" style="border-color:${qcss(curItem.q)}">${itemIconSvg(curItem)}</div>
              <div>
                <b style="color:${qcss(curItem.q)}">${itemDisplayName(curItem)}</b>
                <div class="dim">当前 +${curLv} / 境界上限 +${cap}（每级固定主属性 +6%）</div>
              </div>
            </div>
            <div class="zm-enh-stats">${lines.join('　·　')}</div>
            ${nextCfg ? `
              <div class="zm-enh-cost">
                <span>成功率：<b>${Math.round(effRate * 100)}%</b>${curLv + 1 >= 6 ? '（失败掉 1 级，最低 +5）' : '（+5 以下失败不掉级）'}</span>
                <span>消耗：灵石 <b>${money(nextCfg.gold)}</b>　强化石 <b>${stoneHave}/${nextCfg.stone}</b></span>
              </div>
              <label class="zm-prot-check">
                <input type="checkbox" data-prot-toggle ${useProtect ? 'checked' : ''} ${protHave <= 0 ? 'disabled' : ''} />
                使用保底符（100% 成功，当前拥有 ${protHave} 张）
              </label>
              <button class="zm-btn${canEnh ? ' primary' : ''}" data-do-enhance ${canEnh ? '' : 'disabled'}>开始强化（+${curLv} → +${curLv + 1}）</button>
            ` : `<div class="dim">已达到当前境界强化上限（+${cap}）</div>`}
          </div>`
      })() : '<div class="zm-enh-card dim">暂无可强化的兵器或衣甲</div>'

      const candCells = cands.slice(0, 20).map((c, ci) => {
        const isSel = selectedTarget && selectedTarget.source === c.source && selectedTarget.key === c.key
        return `
          <div class="zm-cell ${qClass(c.item.q)}${isSel ? ' sel' : ''}" data-cand="${ci}" style="--qc:${qBorder(c.item.q)}" title="${itemDisplayName(c.item)}">
            ${itemIconSvg(c.item)}
            <span class="zm-cell-lv">${c.equipped ? '穿戴 ' : ''}+${c.item.enhance || 0}</span>
          </div>`
      }).join('')

      bodyHtml = `
        <div class="zm-fb-layout">
          <div class="zm-fb-left">
            ${previewHtml}
            ${feedbackMsg ? `<div class="zm-fur-result ${feedbackOk ? 'ok' : 'fail'}">${feedbackMsg}</div>` : ''}
            <div class="zm-bag-foot">
              <div class="zm-gold-box"><span>灵石</span><b>${money(save.gold)}</b></div>
              <div class="zm-gold-box"><span>强化石</span><b>${stoneHave}</b></div>
            </div>
          </div>
          <div class="zm-fb-right">
            <div class="zm-fur-head" style="margin-bottom:8px">选择待强化装备（含已穿戴与背包兵器/衣甲）</div>
            <div class="zm-grid-5x4">
              ${candCells}
              ${Array.from({ length: Math.max(0, 20 - cands.length) }, () => '<div class="zm-cell empty"></div>').join('')}
            </div>
          </div>
        </div>`
    } else {
      // 词条洗练（宝器 q>=1 及以上）+ 首饰主属性重铸
      const cands = collectEquipCandidates(1, true)
      let curItem = getTargetItem()
      if (!curItem || curItem.slot === 'fabao' || ((curItem.q || 0) < 1 && curItem.slot !== 'accessory')) {
        selectedTarget = cands[0] ? { source: cands[0].source, key: cands[0].key } : null
        curItem = getTargetItem()
      }
      const isAcc = curItem?.slot === 'accessory'
      const canAffix = curItem && (curItem.q || 0) >= 1
      const gCost = canAffix ? reforgeGoldCost(curItem.q) : 0
      const recastCost = isAcc ? recastAccessoryCost(curItem.q) : 0
      const stoneHave = save.materials?.reforge_stone || 0
      const pity = curItem?.reforgePity || 0
      const canGold = !!(canAffix && save.gold >= gCost)
      const canStone = !!(canAffix && stoneHave >= 1)
      const canRecast = !!(isAcc && save.gold >= recastCost)

      const refHtml = curItem ? `
        <div class="zm-enh-card">
          <div class="zm-enh-head">
            <div class="zm-enh-icon" style="border-color:${qcss(curItem.q)}">${itemIconSvg(curItem)}</div>
            <div>
              <b style="color:${qcss(curItem.q)}">${itemDisplayName(curItem)}</b>
              <div class="dim">${QUALITY[curItem.q].name} · ${SLOT_NAME[curItem.slot]}${canAffix ? ` · ${QUALITY[curItem.q].affix} 条随机词条` : '（仅支持首饰主属性重铸）'}</div>
            </div>
          </div>
          ${isAcc ? `<div class="zm-enh-stats">当前主属性：<b>${ACCESSORY_MAIN_LABELS[curItem.mainStat] || '会心'}</b>（${itemStatText(curItem).split('<div')[0]}）</div>` : ''}
          ${canAffix ? `
            <div class="zm-ref-affixes">
              ${(curItem.affixes || []).map((a) => `<span class="zm-affix-chip${CORE_OUTPUT_AFFIXES.includes(a.key) ? ' core' : ''}">${a.text}</span>`).join('') || '<span class="dim">暂无词条</span>'}
            </div>
            <div class="dim" style="font-size:12px">保底计数：${pity} / 5（核心输出：破防 / 暴伤 / 首领伤）</div>
          ` : ''}
          <div class="zm-det-acts" style="margin-top:8px;flex-wrap:wrap">
            ${canAffix ? `<button class="zm-btn${canGold ? ' primary' : ''}" data-reforge-gold ${canGold ? '' : 'disabled'}>灵石洗练（${money(gCost)} 灵石）</button>` : ''}
            ${canAffix ? `<button class="zm-btn${canStone ? ' primary' : ''}" data-reforge-stone ${canStone ? '' : 'disabled'}>洗练石洗练（现有 ${stoneHave}）</button>` : ''}
            ${isAcc ? `<button class="zm-btn${canRecast ? ' primary' : ''}" data-recast-acc ${canRecast ? '' : 'disabled'}>重铸首饰主属性（${money(recastCost)} 灵石）</button>` : ''}
          </div>
        </div>` : '<div class="zm-enh-card dim">暂无宝器（蓝）及以上品质的装备或首饰</div>'

      const candCells = cands.slice(0, 20).map((c, ci) => {
        const isSel = selectedTarget && selectedTarget.source === c.source && selectedTarget.key === c.key
        const qDef = QUALITY[c.item.q] || QUALITY[0]
        return `
          <div class="zm-cell ${qClass(c.item.q)}${isSel ? ' sel' : ''}" data-cand="${ci}" style="--qc:${qBorder(c.item.q)}" title="${itemDisplayName(c.item)}">
            ${itemIconSvg(c.item)}
            <span class="zm-cell-lv">${c.equipped ? '穿戴 ' : ''}${qDef.name}</span>
          </div>`
      }).join('')

      bodyHtml = `
        <div class="zm-fb-layout">
          <div class="zm-fb-left">
            ${refHtml}
            ${feedbackMsg ? `<div class="zm-fur-result ok">${feedbackMsg}</div>` : ''}
            <div class="zm-bag-foot">
              <div class="zm-gold-box"><span>灵石</span><b>${money(save.gold)}</b></div>
              <div class="zm-gold-box"><span>洗练石</span><b>${stoneHave}</b></div>
            </div>
          </div>
          <div class="zm-fb-right">
            <div class="zm-fur-head" style="margin-bottom:8px">选择待洗练装备（仅限宝器 / 灵宝 / 仙器）</div>
            <div class="zm-grid-5x4">
              ${candCells}
              ${Array.from({ length: Math.max(0, 20 - cands.length) }, () => '<div class="zm-cell empty"></div>').join('')}
            </div>
          </div>
        </div>`
    }

    wrap.innerHTML = `
      <div class="zm-win">
        <button class="zm-close-x" data-close title="关闭">✕</button>
        <div class="zm-fur-topbar">
          <div class="zm-title-tag" style="margin:0">炼 丹 炉</div>
          ${tabBar}
        </div>
        ${bodyHtml}
      </div>
    `

    wrap.querySelector('[data-close]').addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); closePanel(); onClose?.()
    })
    wrap.querySelectorAll('[data-ftab]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation(); SFX.ui()
        activeTab = b.dataset.ftab
        feedbackMsg = ''
        selectedTarget = null
        render()
      })
    })
    wrap.querySelector('[data-open-bag]')?.addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); showBag({ save, onClose })
    })
    wrap.querySelector('[data-open-fabao]')?.addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); showFabao({ save, onClose })
    })

    if (activeTab === 'forge') {
      wrap.querySelectorAll('[data-fpick]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          const idx = Number(el.dataset.fpick)
          const pos = picks.indexOf(idx)
          if (pos >= 0) picks.splice(pos, 1)
          else if (picks.length < 3) picks.push(idx)
          SFX.ui(); render()
        })
      })
      wrap.querySelectorAll('[data-fslot]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          const si = Number(el.dataset.fslot)
          if (picks[si] !== undefined) { picks.splice(si, 1); SFX.ui(); render() }
        })
      })
      wrap.querySelector('[data-forge]')?.addEventListener('click', (e) => {
        e.stopPropagation()
        if (picks.length !== 3 || save.gold < 300) { SFX.ui(); return }
        save.gold -= 300
        const sorted = [...picks].sort((a, b) => b - a)
        for (const idx of sorted) save.bag.splice(idx, 1)
        picks = []
        const newFb = makeFabaoItem()
        save.bag.push(newFb)
        lastForged = newFb
        SFX.levelup?.(); persist(save); render()
      })
    } else if (activeTab === 'enhance') {
      const cands = collectEquipCandidates(0)
      wrap.querySelectorAll('[data-cand]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          const c = cands[Number(el.dataset.cand)]
          if (!c) return
          selectedTarget = { source: c.source, key: c.key }
          feedbackMsg = ''
          SFX.ui(); render()
        })
      })
      wrap.querySelector('[data-prot-toggle]')?.addEventListener('change', (e) => {
        useProtect = !!e.target.checked
        render()
      })
      wrap.querySelector('[data-do-enhance]')?.addEventListener('click', (e) => {
        e.stopPropagation()
        const it = getTargetItem()
        if (!it) return
        const cap = enhanceCapOf(save)
        const curLv = it.enhance || 0
        if (curLv >= cap) return
        const cfg = ENHANCE_TABLE[curLv + 1]
        if (!cfg || save.gold < cfg.gold || !consumeMaterial(save, 'enhance_stone', cfg.stone)) {
          SFX.ui(); return
        }
        save.gold -= cfg.gold
        const guaranteed = useProtect && consumeMaterial(save, 'protect_talisman', 1)
        const ok = guaranteed || Math.random() < cfg.rate
        if (ok) {
          it.enhance = curLv + 1
          feedbackOk = true
          feedbackMsg = `强化成功！${it.name} 提升至 +${it.enhance}`
          SFX.enhanceOk?.() || SFX.levelup?.()
        } else {
          feedbackOk = false
          if (curLv + 1 >= 6 && curLv > 5) {
            it.enhance = Math.max(5, curLv - 1)
            feedbackMsg = `强化失败，${it.name} 降至 +${it.enhance}`
          } else {
            feedbackMsg = `强化失败，${it.name} 等级未降低（仍为 +${curLv}）`
          }
          SFX.enhanceFail?.() || SFX.hurt?.()
        }
        persist(save); render()
      })
    } else {
      const cands = collectEquipCandidates(1, true)
      wrap.querySelectorAll('[data-cand]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          const c = cands[Number(el.dataset.cand)]
          if (!c) return
          selectedTarget = { source: c.source, key: c.key }
          feedbackMsg = ''
          SFX.ui(); render()
        })
      })
      const doReforge = (useStone) => {
        const it = getTargetItem()
        if (!it || (it.q || 0) < 1) return
        const gCost = reforgeGoldCost(it.q)
        if (useStone) {
          if (!consumeMaterial(save, 'reforge_stone', 1)) { SFX.ui(); return }
        } else {
          if (save.gold < gCost) { SFX.ui(); return }
          save.gold -= gCost
        }
        const pity = it.reforgePity || 0
        const guaranteeCore = pity >= 5
        const count = QUALITY[it.q]?.affix || 1
        const nextAffixes = rollAffixes(count, it.q, guaranteeCore)
        const hasCore = nextAffixes.some((a) => CORE_OUTPUT_AFFIXES.includes(a.key))
        it.affixes = nextAffixes
        it.reforgePity = hasCore ? 0 : pity + 1
        feedbackOk = true
        feedbackMsg = `洗练完成：${nextAffixes.map((a) => a.text).join(' / ')}${guaranteeCore ? '（触发保底）' : ''}`
        SFX.enhanceOk?.() || SFX.shield?.()
        persist(save); render()
      }
      wrap.querySelector('[data-reforge-gold]')?.addEventListener('click', (e) => { e.stopPropagation(); doReforge(false) })
      wrap.querySelector('[data-reforge-stone]')?.addEventListener('click', (e) => { e.stopPropagation(); doReforge(true) })
      wrap.querySelector('[data-recast-acc]')?.addEventListener('click', (e) => {
        e.stopPropagation()
        const it = getTargetItem()
        if (!it || it.slot !== 'accessory') return
        const rc = recastAccessoryCost(it.q)
        if (save.gold < rc) { SFX.ui(); return }
        save.gold -= rc
        const nextKey = recastAccessoryMain(it)
        feedbackOk = true
        feedbackMsg = `重铸成功！主属性变更为「${ACCESSORY_MAIN_LABELS[nextKey] || nextKey}」`
        SFX.enhanceOk?.() || SFX.shield?.()
        persist(save); render()
      })
    }
  }

  render()
}

// ---------------- 5. 关卡情报与怪物详情弹窗 ----------------
const KIND_LABEL = {
  chaser: '近战追击', charger: '冲锋突袭', ranged: '远程灵法', tank: '重甲前排',
  blinker: '瞬移奇袭', flier: '空中飞行', summoner: '召唤辅助', turret: '固定根系', boss: '镇关首领'
}

function monsterTraitsOf(info) {
  const traits = []
  if (info.flying) traits.push('空中悬停 · 不可打断俯冲')
  if (info.immobile) traits.push('扎根固定 · 攻击附带缠绕定身')
  if (info.frontShield) traits.push(`正面格挡减伤 ${Math.round(info.frontShield * 100)}%（绕后可破）`)
  if (info.splitOnDeath) traits.push('死亡时分裂为 2 只小型个体')
  if (info.stealth) traits.push('潜行隐身 · 出招时现形')
  if (info.enrageAt) traits.push(`血量低于 ${Math.round(info.enrageAt * 100)}% 进入狂暴`)
  if (info.phases?.length) traits.push(`多阶段首领（${info.phases.length + 1} 重境）`)
  const moves = info.moves || (info.attack ? [info.attack] : [])
  for (const m of moves) {
    const tags = []
    if (m.superArmor) tags.push('霸体')
    if (m.homing) tags.push('追踪弹道')
    if (m.mirageCount) tags.push('假身反伤')
    if (m.burrow) tags.push('潜地突袭')
    if (m.venomPool) tags.push('地面毒池')
    if (m.skyFire) tags.push('全屏天火·需站安全区')
    if (m.globalRoots) tags.push('全屏根须·跳起可躲')
    if (m.healPct) tags.push('光合回血·攻击可打断')
    if (m.summon) tags.push('召唤妖众')
    if (m.root) tags.push('缠绕定身')
    if (m.slow) tags.push('减速')
    if (m.poison) tags.push('剧毒')
    if (m.name) traits.push(`【${m.name}】${tags.length ? tags.join(' / ') : (m.projectile ? '远程攻击' : m.dash ? '高速突进' : m.quake ? '震地冲击' : '近战招式')}`)
    else if (tags.length) traits.push(`特性：${tags.join(' / ')}`)
  }
  return traits.length ? traits : ['常规近战妖兽，观察头顶感叹号闪避或打断即可。']
}

export function showLevelPreview({ level, save, onEnter, onClose }) {
  const L = level
  const rec = save?.cleared?.[L.id]
  const lvIdx = L.index || 1
  const regionId = L.regionId || (lvIdx <= 3 ? 1 : lvIdx <= 6 ? 2 : 3)
  const lvScale = 1 + (lvIdx - 1) * 0.25
  const atkScale = 1 + (lvIdx - 1) * 0.16
  const defScale = 1 + (lvIdx - 1) * 0.15

  // 收集本关所有出场怪物（去重）+ Boss
  const seen = new Set()
  const monsters = []
  const bossData = BOSSES[L.boss]
  if (bossData) {
    seen.add(bossData.id)
    monsters.push({
      id: bossData.id,
      info: bossData,
      role: '首领',
      isBoss: true,
      hp: Math.round(bossData.hp * (1 + (lvIdx - 1) * 0.12)),
      atk: Math.round(bossData.atk * (1 + (lvIdx - 1) * 0.1)),
      def: Math.round(bossData.def * (1 + (lvIdx - 1) * 0.1))
    })
  }
  for (const arena of L.arenas || []) {
    for (const wave of arena.waves || []) {
      for (const [id, , opt] of wave.enemies || []) {
        const info = ENEMIES[id]
        if (!info || seen.has(id)) continue
        seen.add(id)
        const isElite = !!(info.elite || opt?.elite)
        monsters.push({
          id,
          info,
          role: isElite ? '精英' : '小怪',
          isBoss: false,
          hp: Math.round(info.hp * lvScale * (opt?.scale || 1) * (isElite ? 1.35 : 1)),
          atk: Math.round(info.atk * atkScale * (opt?.atkScale || 1)),
          def: Math.round(info.def * defScale * (opt?.defScale || 1))
        })
      }
    }
  }

  let selectedId = monsters[0]?.id || null
  const wrap = createPanelWrap()

  const buildDetailHtml = (sel) => sel ? `
      <div class="zm-mon-detail">
        <div class="zm-mon-head">
          <div class="zm-mon-art">
            <img src="${getCharArtSrc(sel.id)}" alt="${sel.info.name}" onerror="this.style.display='none'" />
          </div>
          <div class="zm-mon-title">
            <div class="zm-mon-name">${sel.info.name} <span class="tag ${sel.isBoss ? 'boss' : ''}">${sel.role}</span></div>
            <div class="dim">${sel.info.title ? `${sel.info.title} · ` : ''}${KIND_LABEL[sel.info.kind] || '妖兽'}</div>
            <div class="zm-mon-stats">
              <span>气血 <b>${sel.hp}</b></span>
              <span>攻击 <b>${sel.atk}</b></span>
              <span>防御 <b>${sel.def}</b></span>
              <span>移速 <b>${sel.info.speed || 0}</b></span>
              <span>修为 <b>+${sel.info.exp || 0}</b></span>
              <span>灵石 <b>+${sel.info.gold || 0}</b></span>
            </div>
          </div>
        </div>
        <div class="zm-mon-sec">招式与特性（怪物详情）</div>
        <ul class="zm-mon-traits">
          ${monsterTraitsOf(sel.info).map((t) => `<li>${t}</li>`).join('')}
        </ul>
      </div>` : ''

  const sel0 = monsters.find((m) => m.id === selectedId) || monsters[0]
  const bestTime = rec ? `${Math.floor(rec.bestMs / 60000)}:${String(Math.floor((rec.bestMs % 60000) / 1000)).padStart(2, '0')}` : '未通关'
  const isFirst = !(rec?.clears > 0)
  const rm = REGION_MULT[regionId] || 1

  const drops = [
    `修为约 +${L.reward?.exp || 400}　·　灵石约 +${L.reward?.gold || 1000}`,
    L.index === 9
      ? `首领装备：${isFirst ? '【首杀必掉】本职业仙器（金装）' : '40% 掉装备（10% 仙器 / 90% 灵宝）'} · 地区三 ×${rm}`
      : `首领装备：${isFirst ? '【首杀必掉】' : '40% 概率掉落'} 兵器 / 衣甲 / 首饰（地区${regionId === 1 ? '一' : regionId === 2 ? '二' : '三'} ×${rm}）`
  ]
  if (L.index === 3 || L.index === 6) drops.push('特殊秘材：破境丹 ×1（地区大首领必掉）')

  const listHtml = monsters.map((m) => `
    <div class="zm-lv-mon${m.id === sel0?.id ? ' sel' : ''}${m.isBoss ? ' boss' : ''}" data-mon="${m.id}">
      <img src="${getCharArtSrc(m.id)}" alt="${m.info.name}" onerror="this.style.display='none'" />
      <div class="zm-lv-mon-meta">
        <b>${m.info.name}</b>
        <span class="tag ${m.isBoss ? 'boss' : (m.role === '精英' ? 'elite' : '')}">${m.role}</span>
      </div>
    </div>`).join('')

  wrap.innerHTML = `
    <div class="zm-win zm-lv-win">
      <button class="zm-close-x" data-close title="关闭">✕</button>
      <div class="zm-lv-header">
        <div>
          <div class="zm-title-tag" style="margin:0">${L.region} · ${L.name}</div>
          <div class="dim" style="margin-top:4px;font-size:12px">${L.sub}</div>
        </div>
        <div class="zm-lv-rec">
          ${rec ? `最佳评价 <b>${rec.bestRank}</b> · 最快 ${bestTime} · 已通 ${rec.clears} 次` : '尚未通关（首次击败首领必掉装备）'}
        </div>
      </div>

      <div class="zm-lv-body">
        <div class="zm-lv-left">
          <div class="zm-mon-sec">本关产出</div>
          <div class="zm-lv-drops">
            ${drops.map((d) => `<div>• ${d}</div>`).join('')}
          </div>
          <div class="zm-mon-sec" style="margin-top:10px">出场妖物（点击查看怪物详情）</div>
          <div class="zm-lv-mons">${listHtml}</div>
        </div>

        <div class="zm-lv-right" data-mon-panel>
          ${buildDetailHtml(sel0)}
        </div>
      </div>

      <div class="zm-lv-foot">
        <button class="zm-btn" data-close>返回舆图</button>
        <button class="zm-btn primary zm-enter-btn" data-enter-level>踏 入 此 关</button>
      </div>
    </div>
  `

  wrap.querySelectorAll('[data-close]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation(); SFX.ui(); closePanel(); onClose?.()
    })
  })
  wrap.querySelectorAll('[data-mon]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation()
      selectedId = el.dataset.mon
      SFX.ui()
      wrap.querySelectorAll('.zm-lv-mon.sel').forEach((n) => n.classList.remove('sel'))
      el.classList.add('sel')
      const sel = monsters.find((m) => m.id === selectedId)
      const panel = wrap.querySelector('[data-mon-panel]')
      if (panel && sel) panel.innerHTML = buildDetailHtml(sel)
    })
  })
  wrap.querySelector('[data-enter-level]').addEventListener('click', (e) => {
    e.stopPropagation()
    SFX.ui()
    closePanel()
    onEnter?.()
  })
}

export { closePanel as closePanels }
