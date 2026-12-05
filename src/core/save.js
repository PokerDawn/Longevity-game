// 本地账号与存档（第一版无后端，全部在 localStorage）
// 接入服务端时只需要把 loadSave/saveGame 换成 HTTP 调用
import { EQUIP_AFFIXES, makeFabaoItem, makeItem } from '../data/gameData.js'

const K_ACCOUNTS = 'wdcs_accounts'
const K_SESSION = 'wdcs_session'
const K_SAVE = 'wdcs_save_'

function hash(str) {
  let h = 5381
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0
  return String(h >>> 0)
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJSON(key, val) {
  localStorage.setItem(key, JSON.stringify(val))
}

export function listAccounts() {
  return Object.keys(readJSON(K_ACCOUNTS, {}))
}

export function register(name, pwd) {
  const accounts = readJSON(K_ACCOUNTS, {})
  if (accounts[name]) return { ok: false, msg: '这个道号已经有人用了' }
  accounts[name] = { pwd: hash(pwd), createdAt: Date.now() }
  writeJSON(K_ACCOUNTS, accounts)
  localStorage.setItem(K_SESSION, name)
  return { ok: true }
}

export function login(name, pwd) {
  const accounts = readJSON(K_ACCOUNTS, {})
  const acc = accounts[name]
  if (!acc) return { ok: false, msg: '没有这个道号，换个名字试试' }
  if (acc.pwd !== hash(pwd)) return { ok: false, msg: '口令不对' }
  localStorage.setItem(K_SESSION, name)
  return { ok: true }
}

export function currentUser() {
  let raw = localStorage.getItem(K_SESSION) || ''
  // 兼容旧版把 session 也 JSON.stringify 了的情况
  if (raw.length > 1 && raw[0] === '"' && raw[raw.length - 1] === '"') {
    raw = raw.slice(1, -1)
    localStorage.setItem(K_SESSION, raw)
  }
  return raw
}

export function logout() {
  localStorage.removeItem(K_SESSION)
}

// 技能等级：0 = 未学习，1~10 = 已学习；四主动 U/I/O/L，大招 ULT（空格）
const DEFAULT_SKILL_LV = { U: 1, I: 0, O: 0, L: 0, Q: 1, ULT: 0 }

const DEFAULT_FABAO = { active: null, owned: {} }

export function newSave(cls) {
  return {
    version: 5,
    cls,
    level: 1,
    exp: 0,
    gold: 0,
    jade: 0, // 精魄，预留
    // 开局默认穿戴绿色（q=0 灵品）新手兵器与衣甲
    equip: {
      weapon: makeItem('weapon', 0, cls, 1),
      armor: makeItem('armor', 0, cls, 1),
      accessory: null,
      fabao: null
    },
    fabao: { active: null, owned: {} },
    bag: [], // 背包：未穿戴的装备（含首饰、法宝实例）
    materials: {}, // 材料堆叠计数：{ enhance_stone: 0, spirit_sand: 0, ... }
    consumables: {}, // 道具堆叠计数（预留）
    skillLv: { ...DEFAULT_SKILL_LV },
    cleared: {}, // { levelId: { clears, bestMs, bestRank } }
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
}

// 清理旧存档里的嗜血词条，自动替换为破防或其他合法词条
function sanitizeItemAffixes(item) {
  if (!item || !Array.isArray(item.affixes)) return
  const existingKeys = new Set(item.affixes.map((a) => a.key).filter((k) => k !== 'lifesteal'))
  item.affixes = item.affixes.map((af) => {
    if (af.key !== 'lifesteal') return af
    const candidate = EQUIP_AFFIXES.find((d) => !existingKeys.has(d.key)) || EQUIP_AFFIXES[0]
    existingKeys.add(candidate.key)
    const val = Math.round(((candidate.min + candidate.max) / 2) * 100) / 100
    return { key: candidate.key, val, text: candidate.fmt(val) }
  })
}

// 老存档补字段（v1/v2 → v3 → v4：材料/道具、去嗜血、法宝装备化）
export function migrate(save) {
  if (!save) return save
  if (!Array.isArray(save.bag)) save.bag = []
  if (!save.skillLv) save.skillLv = { ...DEFAULT_SKILL_LV }
  if ((save.version || 1) < 3 && save.skillLv) {
    // v2 里 P 是第四技能，L 是大招；迁移到 v3 的 L=第四技能、ULT=大招
    const oldP = save.skillLv.P
    const oldL = save.skillLv.L
    if (typeof oldP === 'number' && typeof save.skillLv.ULT !== 'number') {
      save.skillLv.ULT = typeof oldL === 'number' ? oldL : 1
      save.skillLv.L = oldP
      delete save.skillLv.P
    }
  }
  for (const k of Object.keys(DEFAULT_SKILL_LV)) {
    if (typeof save.skillLv[k] !== 'number') save.skillLv[k] = DEFAULT_SKILL_LV[k]
  }
  if (!save.equip) save.equip = { weapon: null, armor: null, accessory: null, fabao: null }
  if (save.equip.fabao === undefined) save.equip.fabao = null
  if (save.equip.accessory === undefined) save.equip.accessory = null
  if (!save.fabao || !save.fabao.owned) {
    save.fabao = { active: null, owned: {} }
  }
  if (!save.materials || typeof save.materials !== 'object') save.materials = {}
  if (!save.consumables || typeof save.consumables !== 'object') save.consumables = {}

  // v3 → v4：把旧版 fabao.owned 迁移为法宝装备实例
  if ((save.version || 1) < 4 && !save.equip.fabao && save.fabao?.owned) {
    const ownedIds = Object.keys(save.fabao.owned)
    for (const id of ownedIds) {
      const lv = save.fabao.owned[id]?.lv || 1
      const fbItem = makeFabaoItem(id, { lv })
      if (save.fabao.active === id && !save.equip.fabao) {
        save.equip.fabao = fbItem
      } else {
        save.bag.push(fbItem)
      }
    }
    if (!save.equip.fabao && ownedIds.length) {
      const idx = save.bag.findIndex((x) => x.slot === 'fabao')
      if (idx >= 0) save.equip.fabao = save.bag.splice(idx, 1)[0]
    }
  }

  // 清除旧装备上的嗜血词条，并补齐 enhance 字段
  for (const it of [save.equip.weapon, save.equip.armor, save.equip.accessory, ...save.bag]) {
    if (!it) continue
    sanitizeItemAffixes(it)
    if (it.slot !== 'fabao' && typeof it.enhance !== 'number') it.enhance = 0
  }

  save.version = Math.max(5, save.version || 1)
  return save
}

export function addMaterial(save, id, qty = 1) {
  if (!save || !id || qty <= 0) return
  if (!save.materials) save.materials = {}
  save.materials[id] = (save.materials[id] || 0) + qty
}

export function consumeMaterial(save, id, qty = 1) {
  if (!save || !id || qty <= 0) return false
  const cur = save.materials?.[id] || 0
  if (cur < qty) return false
  save.materials[id] = cur - qty
  if (save.materials[id] <= 0) delete save.materials[id]
  return true
}

export function loadSave(name) {
  return migrate(readJSON(K_SAVE + name, null))
}

export function saveGame(name, data) {
  data.updatedAt = Date.now()
  writeJSON(K_SAVE + name, data)
}

export function resetSave(name) {
  localStorage.removeItem(K_SAVE + name)
}

export function accountStats() {
  const n = currentUser()
  const s = n ? loadSave(n) : null
  return { name: n, save: s }
}
