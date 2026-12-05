// 数值与关卡配置：集中在这里，改数值不用翻代码
// 数值来源：橫版/职业策划案-v1.md、数值策划-怪物与关卡-v1.md

// 逻辑视野 640×360，实际按 ZOOM 倍渲染（画布 1920×1080），所有世界坐标仍是 640×360
export const VIEW_W = 640
export const VIEW_H = 360
export const GROUND_Y = 300

// 渲染倍率：画布 = VIEW×ZOOM（1920×1080），相机 zoom = ZOOM，世界坐标不变 → 原生 1080p 渲染
export const ZOOM = 3
export const RENDER_W = VIEW_W * ZOOM
export const RENDER_H = VIEW_H * ZOOM

// 角色贴图分辨率倍率（@2x 素材，显示时缩放 1/ART，保证世界尺寸不变）
export const ART = 2

// 屏幕空间元素（scrollFactor 0）在任意相机 zoom 下的通用换算：
// Phaser 渲染公式 screen = (pos - RENDER/2) * ZOOM + RENDER/2，反解得 pos = screen / ZOOM + VIEW * (ZOOM - 1) / 2
export const scrX = (x) => x / ZOOM + (VIEW_W * (ZOOM - 1)) / 2
export const scrY = (y) => y / ZOOM + (VIEW_H * (ZOOM - 1)) / 2

export const ARENA_W = 960
export const CORRIDOR = 400
export const ENTRY = 400
// Boss 场必须≈一屏，否则玩家在一侧时 Boss 会在屏幕外（相机夹在场地内，看不到）
export const BOSS_W = 660

export const PHYS = {
  gravity: 1700,
  jumpV: -640,
  jumpCut: 0.55,
  runSpeed: 320,
  walkSpeed: 180,
  accel: 2400,
  friction: 2200,
  maxFall: 900,
  coyote: 100,
  jumpBuffer: 110,
  jumps: 2,          // 二段跳
  // 保留字段：闪避已移除，代码里还有引用的地方读到 0 即可
  dashSpeed: 900,
  dashTime: 130,
  dashCd: 600
}

export const COMBAT = {
  critBase: 0.05,
  critMultBase: 1.5,
  defScale: 0.6, // 玩家打敌人：减法
  defConst: 500, // 敌人打玩家：防御/(防御+500)
  defCap: 0.7,
  comboWindow: 5000,
  comboMax: 20,
  mpRegen: 3,
  mpPerHit: 2,
  ragePerHit: 2,
  rageWhenHurt: 5,
  ragePerKill: 10
}

// ---------- 职业 ----------
// 每个职业自带：普攻帧表、四个主动、一个大招、一个被动
// 帧数据单位是毫秒（60fps 换算）；reach/height/range/radius 都是世界单位（640×360 视野）

const ATK_TIXIU = [
  { startup: 83, active: 67, recover: 115, mult: 0.85, knock: 65, stop: 45, reach: 54, height: 40, poise: 6 },
  { startup: 100, active: 67, recover: 145, mult: 0.95, knock: 100, stop: 55, reach: 58, height: 42, poise: 8 },
  { startup: 145, active: 100, recover: 220, mult: 1.55, knock: 260, stop: 100, reach: 68, height: 52, launch: 340, heavy: true, poise: 12 }
]

// 剑修：更快更远，连击堆会心，第三段突刺
const ATK_JIANXIU = [
  { startup: 64, active: 60, recover: 92, mult: 0.78, knock: 55, stop: 42, reach: 60, height: 42, poise: 6 },
  { startup: 80, active: 60, recover: 114, mult: 0.88, knock: 90, stop: 52, reach: 64, height: 44, poise: 8 },
  { startup: 124, active: 92, recover: 186, mult: 1.48, knock: 240, stop: 95, reach: 76, height: 54, launch: 320, heavy: true, poise: 12 }
]

// 灵修：普攻是弹道，节奏流畅
const ATK_LINGXIU = [
  { startup: 88, active: 60, recover: 102, mult: 0.9, knock: 40, stop: 28, reach: 60, height: 40, bolt: true, poise: 6 },
  { startup: 102, active: 60, recover: 122, mult: 1.0, knock: 50, stop: 35, reach: 60, height: 40, bolt: true, poise: 8 },
  { startup: 150, active: 80, recover: 205, mult: 1.75, knock: 180, stop: 75, reach: 60, height: 40, bolt: true, bigBolt: true, poise: 12 }
]

export const CLASSES = {
  tixiu: {
    id: 'tixiu',
    name: '体修',
    title: '以身为炉',
    element: '土',
    desc: '把身体练成法宝的人。血量与防御三职业最高，靠震地与护体硬吃伤害，最适合新手。',
    playable: true,
    tex: 'player',
    ranged: false,
    difficulty: 1,
    reach: '近战 80',
    fx: { main: 0xffd9a0, sub: 0xd9a05a },   // 土：金褐
    base: { hp: 480, atk: 42, def: 42, mp: 100, crit: 0, critMult: 1.5 },
    growth: { hp: 0.042, atk: 0.025, def: 0.032 },
    atk: ATK_TIXIU,
    passive: {
      id: 'xueQiRuYuan',
      name: '气血如渊',
      desc: '气血低于 40% 时，受到伤害 −25%，每秒回复 1.5% 最大气血',
      threshold: 0.4,
      dr: 0.25,
      regen: 0.015
    },
    skills: {
      U: { id: 'bengshan', name: '崩山拳', desc: '踏步重拳轰出裂岩拳风，强力击退身前敌人', type: 'melee', mult: 1.85, range: 128, cd: 4000, mp: 18, startup: 160, active: 130, recover: 210, knock: 220, poise: 16, unlockLv: 1, learnCost: 0 },
      I: { id: 'tieshankao', name: '铁山靠', desc: '霸体沉肩突进，冲撞沿途敌人并大幅击退', type: 'dash', mult: 1.65, dist: 190, cd: 6500, mp: 20, startup: 140, active: 160, recover: 180, knock: 280, iframe: 180, poise: 16, unlockLv: 2, learnCost: 120 },
      O: { id: 'zhendi', name: '震地', desc: '霸体蓄力重踏大地，掀起岩波震飞周身敌人', type: 'nova', mult: 2.25, radius: 170, cd: 9500, mp: 28, startup: 220, active: 110, recover: 280, launch: 390, superArmor: true, poise: 18, unlockLv: 3, learnCost: 220 },
      L: { id: 'jingang', name: '金刚护体', desc: '瞬发凝练金身护盾吸收伤害，并震退贴身敌人', type: 'shield', shieldPct: 0.38, dur: 7000, cd: 16000, mp: 36, startup: 0, recover: 0, poise: 0, unlockLv: 5, learnCost: 360 }
    },
    ult: { id: 'budong', name: '不动明王', desc: '震飞周敌并开启 8 秒明王金身：霸体免僵直、攻击 ×1.45、减伤 35%，可自由行动', type: 'buff', dur: 8000, atkBoost: 1.45, dr: 0.35, mult: 1.6, radius: 160, startup: 240, recover: 120, poise: 0, unlockLv: 4, learnCost: 400 }
  },

  jianxiu: {
    id: 'jianxiu',
    name: '剑修',
    title: '一剑天涯',
    element: '金',
    desc: '一柄剑走天下的游侠。连段最快，会心可以堆到极高，上限最高。',
    playable: true,
    tex: 'jianxiu',
    ranged: false,
    difficulty: 3,
    reach: '近 90 / 剑气 400',
    fx: { main: 0xcfe8ff, sub: 0x7fb8ff },   // 金：冷白
    base: { hp: 360, atk: 46, def: 28, mp: 120, crit: 0, critMult: 1.5 },
    growth: { hp: 0.034, atk: 0.026, def: 0.024 },
    atk: ATK_JIANXIU,
    passive: {
      id: 'jianYi',
      name: '剑意',
      desc: '每段连击 +2% 会心率，最多 +20%（10 段封顶）',
      perCombo: 0.02,
      max: 0.2
    },
    skills: {
      U: { id: 'jianqi', name: '剑气斩', desc: '斩出一道穿透多人的寒芒剑气，空中亦可施放', type: 'projectile', mult: 1.5, speed: 660, pierce: 3, cd: 3600, mp: 16, startup: 120, active: 80, recover: 150, color: 0xbfe4ff, poise: 14, unlockLv: 1, learnCost: 0 },
      I: { id: 'yujian', name: '御剑术', desc: '化剑疾冲穿刺，期间附带无敌帧并可迅速衔接连招', type: 'dash', mult: 1.6, dist: 220, cd: 5800, mp: 20, startup: 100, active: 150, recover: 120, knock: 240, iframe: 200, poise: 16, unlockLv: 2, learnCost: 120 },
      O: { id: 'wanjian', name: '万剑归宗', desc: '召六柄飞剑脱手绕身旋斩 1.2 秒，期间可自由移动出招', type: 'orbit', mult: 0.72, count: 6, radius: 104, dur: 1200, cd: 11000, mp: 32, startup: 160, active: 80, recover: 120, poise: 4, unlockLv: 3, learnCost: 220 },
      Q: { id: 'tianjianzhui', name: '天剑坠', desc: '举剑蓄力，指向前方召落蓝色巨剑，震击落点附近敌人', type: 'nova', mult: 2.6, radius: 125, atRange: 240, cd: 8500, mp: 22, startup: 520, dropTime: 280, active: 430, recover: 200, knock: 190, poise: 24, unlockLv: 1, learnCost: 0 },
      L: { id: 'jianxin', name: '剑心通明', desc: '瞬发澄澈剑心，暴击率 +45%、暴击伤害 +25%', type: 'buffCrit', critAdd: 0.45, critMultAdd: 0.25, dur: 5500, cd: 15000, mp: 26, startup: 0, recover: 0, poise: 0, unlockLv: 5, learnCost: 360 }
    },
    ult: { id: 'tianwai', name: '天外飞仙', desc: '飞剑破空连斩，倾泻纵横剑痕', type: 'dashStrike', dist: 300, hits: 10, mult: 0.72, startup: 180, recover: 280, poise: 0, unlockLv: 4, learnCost: 400 }
  },

  lingxiu: {
    id: 'lingxiu',
    name: '灵修',
    title: '以神御气',
    element: '火',
    desc: '远程爆发。攻高血薄，靠闪现穿身与灵爆控制距离。',
    playable: true,
    tex: 'lingxiu',
    ranged: true,
    difficulty: 5,
    reach: '远程 420',
    fx: { main: 0xffb066, sub: 0xff5a2a },   // 火：橙红
    base: { hp: 290, atk: 54, def: 22, mp: 140, crit: 0, critMult: 1.5 },
    growth: { hp: 0.028, atk: 0.029, def: 0.02 },
    atk: ATK_LINGXIU,
    passive: {
      id: 'lingTi',
      name: '灵体',
      desc: '灵力低于 30% 时，技能伤害 +20%',
      threshold: 0.3,
      skillDmg: 0.2
    },
    skills: {
      U: { id: 'lingshi', name: '灵矢', desc: '凝火矢高速射出，可穿透两名敌人', type: 'projectile', mult: 1.65, speed: 800, pierce: 2, cd: 2800, mp: 14, startup: 80, active: 70, recover: 130, color: 0xffb066, poise: 14, unlockLv: 1, learnCost: 0 },
      I: { id: 'lingbao', name: '灵爆', desc: '在前方目标处引爆赤焰灵力，炸退敌人拉开身位', type: 'nova', mult: 2.1, radius: 124, cd: 7200, mp: 24, startup: 160, active: 110, recover: 180, atRange: 130, knock: 220, poise: 18, unlockLv: 2, learnCost: 120 },
      O: { id: 'shanxian', name: '闪现', desc: '瞬移拉开身位，可取消受击与收招；穿身命中回灵并增伤 30%', type: 'blink', mult: 0.85, dist: 220, cd: 4200, mp: 18, startup: 40, active: 90, recover: 100, poise: 12, unlockLv: 3, learnCost: 220 },
      L: { id: 'yinling', name: '引灵', desc: '瞬发火灵绕体，攻击 ×1.32 且每秒额外回复 4 点灵力', type: 'buffAtk', atkBoost: 1.32, mpRegen: 4, dur: 8000, cd: 18000, mp: 36, startup: 0, recover: 0, poise: 0, unlockLv: 5, learnCost: 360 }
    },
    ult: { id: 'wanling', name: '万灵归宗', desc: '天降赤金灵柱轰击视野内诸敌', type: 'barrage', hits: 10, mult: 0.65, startup: 200, recover: 280, poise: 0, unlockLv: 4, learnCost: 400 }
  }
}

// 技能等级：系数每级 +8%（加算），灵力每级 −3%，冷却不变
export const SKILL_MAX_LV = 10

export function skillMult(base, lv) {
  return base * (1 + 0.08 * ((lv || 1) - 1))
}

export function skillMp(base, lv) {
  return Math.max(1, Math.round(base * Math.pow(0.97, (lv || 1) - 1)))
}

// 升级到 lv+1 需要的灵石
export function skillUpCost(lv) {
  return Math.round(180 * Math.pow(1.55, (lv || 1) - 1))
}

// 供 UI 使用的技能列表（含大招；四个主动键位 U/I/O/L，大招 空格）
export function skillListOf(clsId) {
  const c = CLASSES[clsId]
  if (!c) return []
  const out = ['U', 'I', 'O', 'L'].map((k) => ({ slot: k, key: k, ...c.skills[k] }))
  if (c.skills.Q) out.push({ slot: 'Q', key: 'Q', ...c.skills.Q })
  out.push({ slot: 'ULT', key: '空格', ...c.ult, isUlt: true })
  return out
}

// 装备强化：每级固定主属性 +6%（向上取整）
export function enhanceStat(baseVal, enhLv = 0) {
  if (!baseVal || !enhLv) return baseVal || 0
  return Math.ceil(baseVal * (1 + 0.06 * enhLv))
}

export const ENHANCE_TABLE = [
  null,
  { lv: 1, rate: 1.00, gold: 200, stone: 1 },
  { lv: 2, rate: 1.00, gold: 350, stone: 2 },
  { lv: 3, rate: 1.00, gold: 550, stone: 3 },
  { lv: 4, rate: 0.90, gold: 800, stone: 4 },
  { lv: 5, rate: 0.85, gold: 1200, stone: 5 },
  { lv: 6, rate: 0.75, gold: 1800, stone: 6 },
  { lv: 7, rate: 0.65, gold: 2600, stone: 8 },
  { lv: 8, rate: 0.55, gold: 3800, stone: 10 },
  { lv: 9, rate: 0.45, gold: 5500, stone: 12 },
  { lv: 10, rate: 0.35, gold: 8000, stone: 15 }
]

export function enhanceCapOf(save) {
  // 地区一（炼气）+5，打通青岚山（地区二）+8，打通落霞谷（地区三）+10
  const cleared = save?.cleared || {}
  if (cleared.lx_3 || cleared.hf_1) return 10
  if (cleared.ql_3 || cleared.lx_1) return 8
  return 5
}

export function statsAt(clsId, level, equip, fabaoState) {
  const c = CLASSES[clsId]
  const n = Math.max(0, level - 1)
  const hpBase = Math.round(c.base.hp * Math.pow(1 + c.growth.hp, n))
  const wEnh = equip?.weapon?.enhance || 0
  const aEnh = equip?.armor?.enhance || 0
  const accEnh = equip?.accessory?.enhance || 0
  let atk = Math.round(c.base.atk * Math.pow(1 + c.growth.atk, n)) + enhanceStat(equip?.weapon?.atk || 0, wEnh)
  let def = Math.round(c.base.def * Math.pow(1 + c.growth.def, n)) +
    enhanceStat(equip?.weapon?.def || 0, wEnh) +
    enhanceStat(equip?.armor?.def || 0, aEnh) +
    enhanceStat(equip?.accessory?.def || 0, accEnh)
  // 装备全采用固定数值加成（不再使用百分比加成），兼容旧存档的 hpPct 字段
  const rawArmorHp = equip?.armor?.hp || (equip?.armor?.hpPct ? Math.round(hpBase * (equip.armor.hpPct / 100)) : 0)
  const armorHp = enhanceStat(rawArmorHp, aEnh)
  let hp = Math.round(hpBase + armorHp)
  let mp = c.base.mp + enhanceStat(equip?.accessory?.mp || 0, accEnh)

  // 法宝常驻属性加成：优先读 equip.fabao（v4 法宝装备实例），兼容旧版 fabaoState
  const eqFb = equip?.fabao
  if (eqFb && FABAO[eqFb.fabaoId]) {
    const fb = fabaoItemStats(eqFb)
    hp += fb.hp
    mp += fb.mp
    atk += fb.atk
    def += fb.def
  } else {
    const fbId = fabaoState?.active
    const fbDef = fbId ? FABAO[fbId] : null
    const fbLv = fbId ? (fabaoState?.owned?.[fbId]?.lv || 1) : 0
    if (fbDef && fbLv > 0) {
      const fb = fabaoStatsAt(fbId, fbLv)
      hp += fb.hp
      mp += fb.mp
      atk += fb.atk
      def += fb.def
    }
  }

  const critVal =
    enhanceStat(equip?.weapon?.crit || 0, wEnh) +
    enhanceStat(equip?.armor?.crit || 0, aEnh) +
    enhanceStat(equip?.accessory?.crit || 0, accEnh)
  const crit = COMBAT.critBase + critVal / (critVal + 300)

  // 汇总装备随机词条（含兵器/衣甲/首饰；已移除嗜血，新增破防）
  let armorPen = 0, critDmgBonus = 0, cdr = 0, mpRegenBonus = 0, bossDmg = 0
  for (const it of [equip?.weapon, equip?.armor, equip?.accessory]) {
    if (!it?.affixes) continue
    for (const af of it.affixes) {
      if (af.key === 'armorPen') armorPen += af.val
      else if (af.key === 'critDmg') critDmgBonus += af.val
      else if (af.key === 'cdr') cdr += af.val
      else if (af.key === 'mpRegen') mpRegenBonus += af.val
      else if (af.key === 'bossDmg') bossDmg += af.val
    }
  }
  return {
    hp, hpMax: hp, atk, def, mp, mpMax: mp,
    crit, critMult: c.base.critMult,
    armorPen: Math.min(0.75, armorPen), critDmgBonus, cdr: Math.min(0.4, cdr), mpRegenBonus, bossDmg
  }
}

// ---------- 法宝系统（可重复炼制、带随机成长率与五行属性） ----------
export const FABAO_MAX_LV = 15

export const FABAO_ELEMENTS = {
  metal: { key: 'metal', name: '金', color: '#f0d878', desc: '攻击加成 +35%', atkMult: 1.35 },
  wood:  { key: 'wood',  name: '木', color: '#6fd69b', desc: '法宝主动技效果 +25%', skillMult: 1.25 },
  water: { key: 'water', name: '水', color: '#68b8f0', desc: '灵力上限 +40%', mpMult: 1.40 },
  fire:  { key: 'fire',  name: '火', color: '#f0785a', desc: '气血上限 +35%', hpMult: 1.35 },
  earth: { key: 'earth', name: '土', color: '#d4a36a', desc: '防御加成 +35%', defMult: 1.35 }
}
export const FABAO_ELEM_KEYS = Object.keys(FABAO_ELEMENTS)

export const FABAO = {
  pearl_umbrella: {
    id: 'pearl_umbrella',
    name: '青岚翠罗伞',
    element: '木 · 水',
    growth: 1.6,
    color: '#5ec996',
    base: { hp: 80, mp: 40, atk: 12, def: 8 },
    unlockCost: 0,
    skill: {
      name: '翠幕护心',
      desc: '祭出青岚翠罗伞垂落翠幕灵盾，抵挡一定量的伤害',
      cd: 18000,
      shieldBase: 140,
      shieldPerLv: 30,
      dur: 6000
    }
  },
  jade_gourd: {
    id: 'jade_gourd',
    name: '赤霞养魂葫',
    element: '火 · 木',
    growth: 1.5,
    color: '#d49a45',
    base: { hp: 50, mp: 70, atk: 18, def: 5 },
    unlockCost: 800,
    skill: {
      name: '纳灵归元',
      desc: '瞬间回复 25% 灵力，并在 5 秒内提升 20% 会心率',
      cd: 16000,
      mpPct: 0.25,
      critAdd: 0.2,
      dur: 5000
    }
  },
  spirit_tower: {
    id: 'spirit_tower',
    name: '太虚镇岳塔',
    element: '土 · 金',
    growth: 1.7,
    color: '#e0c05e',
    base: { hp: 100, mp: 30, atk: 16, def: 12 },
    unlockCost: 1600,
    skill: {
      name: '岳镇八荒',
      desc: '祭出宝塔镇压周遭妖邪，造成高额范围伤害并大幅击退',
      cd: 15000,
      mult: 2.4,
      radius: 170
    }
  }
}

export function makeFabaoItem(fabaoId, opts = {}) {
  const ids = Object.keys(FABAO)
  const id = fabaoId && FABAO[fabaoId] ? fabaoId : ids[Math.floor(Math.random() * ids.length)]
  const f = FABAO[id]
  // 成长率 1.0 ~ 2.2，1 位小数（偏向中间，高成长更稀有）
  const rawG = opts.growth != null
    ? opts.growth
    : 1.0 + Math.round(((Math.random() + Math.random()) / 2) * 12) / 10
  const growth = Math.round(Math.max(1.0, Math.min(2.2, rawG)) * 10) / 10
  const elem = opts.elem && FABAO_ELEMENTS[opts.elem]
    ? opts.elem
    : FABAO_ELEM_KEYS[Math.floor(Math.random() * FABAO_ELEM_KEYS.length)]
  const lv = Math.max(1, Math.min(FABAO_MAX_LV, opts.lv || 1))
  // 成长率对应 6 阶品质光框（蓝/紫/金/红/黑）
  const q = growth >= 2.1 ? 5 : growth >= 1.9 ? 4 : growth >= 1.7 ? 3 : growth >= 1.4 ? 2 : 1
  const uid = 'fb_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)
  return { uid, slot: 'fabao', fabaoId: id, name: f.name, lv, growth, elem, q }
}

export function fabaoItemStats(item) {
  if (!item) return { hp: 0, mp: 0, atk: 0, def: 0, skillMult: 1 }
  const f = FABAO[item.fabaoId] || FABAO.pearl_umbrella
  const lv = Math.max(1, item.lv || 1)
  const g = item.growth || f.growth || 1.5
  const el = FABAO_ELEMENTS[item.elem] || {}
  const mul = 1 + (lv - 1) * 0.16 * g
  return {
    hp: Math.round(f.base.hp * mul * (el.hpMult || 1)),
    mp: Math.round(f.base.mp * mul * (el.mpMult || 1)),
    atk: Math.round(f.base.atk * mul * (el.atkMult || 1)),
    def: Math.round(f.base.def * mul * (el.defMult || 1)),
    skillMult: el.skillMult || 1
  }
}

export function fabaoStatsAt(id, lv = 1) {
  const f = FABAO[id] || FABAO.pearl_umbrella
  const mul = 1 + (Math.max(1, lv) - 1) * 0.16 * f.growth
  return {
    hp: Math.round(f.base.hp * mul),
    mp: Math.round(f.base.mp * mul),
    atk: Math.round(f.base.atk * mul),
    def: Math.round(f.base.def * mul),
    skillMult: 1
  }
}

// 法宝升级消耗的秘境灵砂数量
export function fabaoSandCost(lv = 1) {
  const n = Math.max(1, lv) - 1
  return Math.round(3 + n * 2 + Math.floor(n * n * 0.35))
}

export function fabaoUpCost(lv = 1) {
  return Math.round(240 * Math.pow(1.48, Math.max(0, lv - 1)))
}

// ---------- 材料与道具定义 ----------
export const MATERIALS = {
  enhance_stone: {
    id: 'enhance_stone', name: '强化石', q: 2, source: '秘境产出',
    desc: '蕴含玄铁灵精，在炼丹炉「装备强化」中用于提升兵器与衣甲等级（+1 ~ +10）。'
  },
  spirit_sand: {
    id: 'spirit_sand', name: '秘境灵砂', q: 3, source: '秘境产出',
    desc: '秘境灵脉凝结的星砂，用于在「法宝」界面提升当前穿戴法宝等级（上限 15 级）。'
  },
  breakthrough_pill: {
    id: 'breakthrough_pill', name: '破境丹', q: 4, source: '地区大首领掉落',
    desc: '服之可破境界桎梏，用于解锁下一片修仙地区关卡。'
  },
  reforge_stone: {
    id: 'reforge_stone', name: '洗练石', q: 3, source: '秘境 / 特殊任务',
    desc: '在炼丹炉「词条洗练」中替代灵石，重塑宝器以上装备的随机词条。'
  },
  protect_talisman: {
    id: 'protect_talisman', name: '保底符', q: 4, source: '秘境 / 特殊任务',
    desc: '在炼丹炉「装备强化」时勾选使用，令本次强化 100% 成功且不降级。'
  }
}

// 道具表（当前暂不启用战斗丹药，预留真实数据结构与背包页签渲染）
export const CONSUMABLES = {}

export function expNeed(level) {
  return Math.round(320 * Math.pow(Math.max(1, level), 1.55))
}

// ---------- 品质（6 阶：绿 → 蓝 → 紫 → 金 → 红 → 黑） ----------
export const QUALITY = [
  { key: 'green',  name: '灵品', color: 0x56c96c, css: '#56c96c', border: '#56c96c', glow: 'rgba(86, 201, 108, 0.52)', coef: 1.0,  affix: 0 },
  { key: 'blue',   name: '宝器', color: 0x4da6ff, css: '#4da6ff', border: '#4da6ff', glow: 'rgba(77, 166, 255, 0.58)', coef: 1.25, affix: 1 },
  { key: 'purple', name: '灵宝', color: 0xb56eff, css: '#b56eff', border: '#b56eff', glow: 'rgba(181, 110, 255, 0.62)', coef: 1.55, affix: 2 },
  { key: 'gold',   name: '仙器', color: 0xf2c14e, css: '#f2c14e', border: '#f2c14e', glow: 'rgba(242, 193, 78, 0.68)', coef: 1.95, affix: 3 },
  { key: 'red',    name: '神器', color: 0xef4b4b, css: '#ef4b4b', border: '#ef4b4b', glow: 'rgba(239, 75, 75, 0.75)',  coef: 2.45, affix: 3 },
  { key: 'black',  name: '太古', color: 0x16121b, css: '#d8c8ff', border: '#100c16', glow: 'rgba(12, 8, 18, 0.95)',    coef: 3.05, affix: 3, dark: true }
]

// 装备名字按职业与 6 阶品质分（绿/蓝/紫/金/红/黑）
export const WEAPON_NAMES = {
  tixiu:   ['青铁拳套', '裂石护手', '镇岳重拳', '撼山仙印', '焚天赤拳', '玄渊魔拳'],
  jianxiu: ['青锋剑',   '秋水剑',   '断云剑',   '天外仙剑', '赤霄神剑', '太渊玄剑'],
  lingxiu: ['青木符杖', '引灵法杖', '紫霞玉杖', '太虚仙圭', '朱雀神杖', '幽冥玄杖']
}

export const ARMOR_NAMES = {
  tixiu:   ['青纹劲装', '玄铁护心', '镇山重铠', '不坏金身', '赤炎神甲', '玄冥魔铠'],
  jianxiu: ['青云剑衣', '轻雾战衣', '紫电鹤氅', '无尘仙衣', '朱霞神袍', '太虚玄衣'],
  lingxiu: ['青莲道袍', '碧灵法衣', '紫霄星袍', '金霞仙衣', '赤凤神袍', '幽渊玄袍']
}

// 兵器会心：只有剑修的兵器大量给会心（6 阶）
const WEAPON_CRIT = { tixiu: [0, 0, 0, 0, 0, 0], jianxiu: [8, 16, 28, 40, 56, 76], lingxiu: [0, 0, 0, 0, 0, 0] }
const ARMOR_CRIT  = { tixiu: [0, 0, 0, 0, 0, 0], jianxiu: [2, 4, 6, 9, 13, 18],    lingxiu: [0, 0, 0, 0, 0, 0] }
const WEAPON_ATK  = [10, 16, 24, 34, 48, 66]
const WEAPON_DEF  = [4,  7,  11, 16, 22, 30]
const ARMOR_HP    = [55, 95, 150, 225, 320, 440]
const ARMOR_DEF   = [8,  13, 20,  29,  40,  55]

// 装备随机词条池（宝器 1 条、灵宝 2 条、仙器 3 条；严禁嗜血与移速）
export const EQUIP_AFFIXES = [
  { key: 'armorPen', name: '破防', min: 0.10, max: 0.22, fmt: (v) => `破防 +${Math.round(v * 100)}%` },
  { key: 'critDmg', name: '破军', min: 0.12, max: 0.25, fmt: (v) => `暴伤 +${Math.round(v * 100)}%` },
  { key: 'cdr', name: '灵动', min: 0.06, max: 0.14, fmt: (v) => `冷却 −${Math.round(v * 100)}%` },
  { key: 'mpRegen', name: '聚灵', min: 0.20, max: 0.45, fmt: (v) => `回灵 +${Math.round(v * 100)}%` },
  { key: 'bossDmg', name: '斩妖', min: 0.08, max: 0.18, fmt: (v) => `首领伤 +${Math.round(v * 100)}%` }
]

export const CORE_OUTPUT_AFFIXES = ['armorPen', 'critDmg', 'bossDmg']

export function rollAffixes(count, qIndex, guaranteeCore = false) {
  if (!count) return []
  const pool = [...EQUIP_AFFIXES]
  const out = []
  const scale = 0.7 + qIndex * 0.1
  if (guaranteeCore) {
    const coreIdxList = pool
      .map((d, i) => (CORE_OUTPUT_AFFIXES.includes(d.key) ? i : -1))
      .filter((i) => i >= 0)
    if (coreIdxList.length) {
      const pickIdx = coreIdxList[Math.floor(Math.random() * coreIdxList.length)]
      const def = pool.splice(pickIdx, 1)[0]
      const raw = def.min + Math.random() * (def.max - def.min) * Math.min(1.15, scale)
      const val = Math.round(raw * 100) / 100
      out.push({ key: def.key, val, text: def.fmt(val) })
    }
  }
  for (let i = out.length; i < count && pool.length; i++) {
    const idx = Math.floor(Math.random() * pool.length)
    const def = pool.splice(idx, 1)[0]
    const raw = def.min + Math.random() * (def.max - def.min) * Math.min(1.15, scale)
    const val = Math.round(raw * 100) / 100
    out.push({ key: def.key, val, text: def.fmt(val) })
  }
  return out
}

export function reforgeGoldCost(qIndex) {
  return [0, 250, 500, 1200, 2400, 4500][qIndex] || 0
}

export function sellPrice(it) {
  if (!it) return 0
  if (it.slot === 'fabao') {
    return Math.round(180 * (it.growth || 1.2) + ((it.lv || 1) - 1) * 120)
  }
  const base = [50, 120, 260, 560, 1200, 2600][it.q || 0] || 50
  return base + (it.enhance || 0) * 60
}

// 地区倍率：地区一 ×1.0，地区二（落霞谷）×1.6，地区三（黑风林）×2.56
export const REGION_MULT = { 1: 1.0, 2: 1.6, 3: 2.56 }
const REGION_PREFIX = { 1: '', 2: '落霞·', 3: '黑风·' }

export const ACCESSORY_NAMES = {
  1: ['青玉坠', '灵纹环', '山岚佩', '聚气仙珏', '赤霞神珮', '玄渊古玉'],
  2: ['赤霞坠', '火云环', '丹枫佩', '烈阳仙珏', '焚天神珮', '幽炎古玉'],
  3: ['玄铁坠', '幽冥环', '黑风佩', '破煞仙珏', '血月神珮', '太阴古玉']
}
const ACC_CRIT = [12, 20, 32, 46, 64, 86]
const ACC_MP   = [20, 35, 55, 80, 115, 160]
const ACC_DEF  = [10, 16, 24, 34, 48, 66]
export const ACCESSORY_MAIN_KEYS = ['crit', 'mp', 'def']
export const ACCESSORY_MAIN_LABELS = { crit: '会心', mp: '灵力上限', def: '防御' }

export function recastAccessoryCost(qIndex = 0) {
  return [120, 220, 420, 800, 1600, 3200][qIndex] || 400
}

export function recastAccessoryMain(item) {
  if (!item || item.slot !== 'accessory') return null
  const r = item.region || 1
  const rm = REGION_MULT[r] || 1
  const q = item.q || 0
  const choices = ACCESSORY_MAIN_KEYS.filter((k) => k !== item.mainStat)
  const nextKey = choices[Math.floor(Math.random() * choices.length)] || 'crit'
  item.crit = 0
  item.mp = 0
  item.def = 0
  item.mainStat = nextKey
  if (nextKey === 'crit') item.crit = Math.round((ACC_CRIT[q] || 12) * rm)
  else if (nextKey === 'mp') item.mp = Math.round((ACC_MP[q] || 20) * rm)
  else item.def = Math.round((ACC_DEF[q] || 10) * rm)
  return nextKey
}

export function makeItem(slot, qIndex, clsId = 'tixiu', region = 1) {
  const q = QUALITY[qIndex] || QUALITY[0]
  const cls = WEAPON_CRIT[clsId] ? clsId : 'tixiu'
  const r = REGION_MULT[region] ? region : 1
  const rm = REGION_MULT[r]
  const pref = REGION_PREFIX[r] || ''
  const affixes = rollAffixes(q.affix || 0, qIndex)
  if (slot === 'accessory') {
    const mainStat = ACCESSORY_MAIN_KEYS[Math.floor(Math.random() * ACCESSORY_MAIN_KEYS.length)]
    const name = (ACCESSORY_NAMES[r] || ACCESSORY_NAMES[1])[qIndex] || '灵玉佩'
    const crit = mainStat === 'crit' ? Math.round((ACC_CRIT[qIndex] || 12) * rm) : 0
    const mp = mainStat === 'mp' ? Math.round((ACC_MP[qIndex] || 20) * rm) : 0
    const def = mainStat === 'def' ? Math.round((ACC_DEF[qIndex] || 10) * rm) : 0
    return { slot: 'accessory', q: qIndex, region: r, name, mainStat, atk: 0, def, hp: 0, mp, crit, cls: 'all', enhance: 0, affixes }
  }
  if (slot === 'weapon') {
    const atk = Math.round((WEAPON_ATK[qIndex] || 10) * rm)
    const def = Math.round((WEAPON_DEF[qIndex] || 4) * rm)
    const crit = Math.round((WEAPON_CRIT[cls][qIndex] || 0) * rm)
    return { slot, q: qIndex, region: r, name: pref + WEAPON_NAMES[cls][qIndex], atk, def, hp: 0, crit, cls, enhance: 0, affixes }
  }
  const hp = Math.round((ARMOR_HP[qIndex] || 55) * rm)
  const def = Math.round((ARMOR_DEF[qIndex] || 8) * rm)
  const crit = Math.round((ARMOR_CRIT[cls][qIndex] || 0) * rm)
  return { slot, q: qIndex, region: r, name: pref + ARMOR_NAMES[cls][qIndex], atk: 0, def, hp, crit, cls, enhance: 0, affixes }
}

export function itemPower(it) {
  if (!it) return 0
  if (it.slot === 'fabao') {
    const st = fabaoItemStats(it)
    return st.atk * 6 + st.def * 4 + Math.round(st.hp * 0.5) + Math.round(st.mp * 1.2) + (st.skillMult > 1 ? 45 : 0)
  }
  const enh = it.enhance || 0
  const affixScore = (it.affixes?.length || 0) * 18
  const hpVal = enhanceStat(it.hp || (it.hpPct ? it.hpPct * 4 : 0), enh)
  const atkVal = enhanceStat(it.atk || 0, enh)
  const defVal = enhanceStat(it.def || 0, enh)
  const critVal = enhanceStat(it.crit || 0, enh)
  const mpVal = enhanceStat(it.mp || 0, enh)
  return atkVal * 6 + defVal * 4 + Math.round(hpVal * 0.5) + critVal * 2 + Math.round(mpVal * 1.6) + affixScore
}

// ---------- 敌人 ----------
// 属性为地区一基准；地区倍率 1.5^(n-1)
export const ENEMIES = {
  wolf: {
    id: 'wolf', name: '青岚野狼', kind: 'chaser', hp: 150, atk: 22, def: 8, speed: 200,
    w: 46, h: 38, exp: 15, gold: 20,
    attack: { range: 62, startup: 300, active: 130, recover: 300, mult: 1.0, cd: 1250, knock: 120 }
  },
  boar: {
    id: 'boar', name: '山猪', kind: 'charger', hp: 210, atk: 26, def: 12, speed: 150,
    w: 56, h: 40, exp: 18, gold: 22,
    attack: { range: 240, startup: 400, active: 300, recover: 500, mult: 1.4, cd: 2200, knock: 300, dash: 420 }
  },
  fox: {
    id: 'fox', name: '赤尾狐', kind: 'ranged', hp: 130, atk: 20, def: 6, speed: 220,
    w: 42, h: 34, exp: 20, gold: 18, keepDist: 260,
    attack: { range: 420, startup: 330, active: 60, recover: 420, mult: 1.0, cd: 1400, projectile: true, projSpeed: 400 }
  },
  python: {
    id: 'python', name: '谷蟒', kind: 'chaser', hp: 260, atk: 24, def: 14, speed: 120,
    w: 64, h: 36, exp: 24, gold: 25,
    attack: { range: 96, startup: 430, active: 160, recover: 500, mult: 0.9, cd: 1600, knock: 60, slow: 1200 }
  },
  golem: {
    id: 'golem', name: '石傀', kind: 'tank', hp: 340, atk: 26, def: 22, speed: 100,
    w: 52, h: 54, exp: 28, gold: 30, frontShield: 0.8, turnTime: 900,
    attack: { range: 100, startup: 520, active: 140, recover: 620, mult: 1.6, cd: 1800, knock: 220, quake: true }
  },
  sword_shade: {
    id: 'sword_shade', name: '剑侍残影', kind: 'blinker', hp: 180, atk: 30, def: 10, speed: 250,
    w: 40, h: 54, exp: 30, gold: 28, blinkCd: 5000,
    attack: { range: 82, startup: 260, active: 90, recover: 260, mult: 0.6, hits: 3, cd: 1500, knock: 90 }
  },
  medicine_man: {
    id: 'medicine_man', name: '药人', kind: 'chaser', hp: 400, atk: 30, def: 14, speed: 200,
    w: 44, h: 58, exp: 55, gold: 80, elite: true,
    attack: { range: 90, startup: 360, active: 140, recover: 380, mult: 0.9, cd: 1400, poison: true }
  },
  // ---------- 地区二：落霞谷小怪（基准已含 ×1.6 区域梯度） ----------
  bat: {
    id: 'bat', name: '蝠妖', kind: 'flier', hp: 230, atk: 36, def: 12, speed: 235,
    w: 46, h: 38, exp: 42, gold: 38, flying: true, hoverY: 168,
    attack: { range: 260, startup: 380, active: 260, recover: 420, mult: 1.25, cd: 2000, knock: 160, dive: true, superArmor: true }
  },
  fox_daoist: {
    id: 'fox_daoist', name: '狐妖道', kind: 'summoner', hp: 310, atk: 34, def: 14, speed: 155,
    w: 48, h: 58, exp: 52, gold: 48, keepDist: 250,
    attack: { range: 440, startup: 420, active: 90, recover: 480, mult: 1.0, cd: 3800, summon: ['fox', 'fox'], selfShield: 0.25 }
  },
  vine: {
    id: 'vine', name: '藤蔓精', kind: 'turret', hp: 380, atk: 38, def: 18, speed: 0,
    w: 52, h: 58, exp: 48, gold: 42, immobile: true,
    attack: { range: 155, startup: 380, active: 150, recover: 420, mult: 1.15, cd: 1750, knock: 80, root: 1200 }
  },
  stone_spirit: {
    id: 'stone_spirit', name: '落霞石灵', kind: 'tank', hp: 460, atk: 40, def: 28, speed: 125,
    w: 56, h: 56, exp: 58, gold: 52, splitOnDeath: true,
    attack: { range: 105, startup: 460, active: 150, recover: 520, mult: 1.45, cd: 1900, knock: 200, quake: true }
  },
  // ---------- 地区三：黑风林小怪（基准已含 ×2.56 区域梯度） ----------
  black_wolf: {
    id: 'black_wolf', name: '黑风狼', kind: 'charger', hp: 420, atk: 56, def: 22, speed: 245,
    w: 52, h: 42, exp: 72, gold: 66,
    attack: { range: 270, startup: 340, active: 280, recover: 380, mult: 1.35, cd: 1800, knock: 220, dash: 490 }
  },
  dead_tree: {
    id: 'dead_tree', name: '枯木妖', kind: 'turret', hp: 640, atk: 54, def: 38, speed: 0,
    w: 60, h: 66, exp: 80, gold: 72, immobile: true,
    attack: { range: 168, startup: 420, active: 160, recover: 440, mult: 1.3, cd: 1850, knock: 120, root: 1400 }
  },
  bandit: {
    id: 'bandit', name: '寨匪', kind: 'tank', hp: 560, atk: 60, def: 32, speed: 175,
    w: 48, h: 62, exp: 78, gold: 74, frontShield: 0.6,
    attack: { range: 96, startup: 340, active: 140, recover: 360, mult: 1.35, cd: 1550, knock: 160 }
  },
  spider: {
    id: 'spider', name: '毒蛛', kind: 'ranged', hp: 390, atk: 52, def: 18, speed: 210,
    w: 50, h: 38, exp: 74, gold: 68, keepDist: 250,
    attack: { range: 430, startup: 320, active: 70, recover: 400, mult: 1.1, cd: 1500, projectile: true, projSpeed: 430, slow: 1800, poison: true }
  },
  ghost_vine: {
    id: 'ghost_vine', name: '鬼面藤', kind: 'summoner', hp: 520, atk: 58, def: 24, speed: 140,
    w: 52, h: 60, exp: 88, gold: 80, stealth: true, keepDist: 230,
    attack: { range: 400, startup: 400, active: 100, recover: 460, mult: 1.15, cd: 3600, summon: ['black_wolf'], projectile: true, projSpeed: 420 }
  },
  warlock: {
    id: 'warlock', name: '黑风术士', kind: 'blinker', hp: 460, atk: 64, def: 20, speed: 200,
    w: 46, h: 62, exp: 92, gold: 86, blinkCd: 4600, keepDist: 260,
    attack: { range: 460, startup: 360, active: 80, recover: 420, mult: 1.2, cd: 1750, projectile: true, projSpeed: 360, homing: true }
  }
}

export const BOSSES = {
  wolf_king: {
    id: 'wolf_king', name: '青岚狼王', kind: 'boss', hp: 1600, atk: 34, def: 16, speed: 220,
    w: 92, h: 74, exp: 180, gold: 600, title: '山道之主',
    moves: [
      { id: 'bite', name: '撕咬', range: 96, startup: 320, active: 130, recover: 320, mult: 1.0, cd: 1700 },
      { id: 'pounce', name: '三连扑', range: 300, startup: 420, active: 260, recover: 440, mult: 0.75, hits: 3, dash: 460, cd: 4000 },
      { id: 'howl', name: '嚎叫', range: 9999, startup: 520, active: 100, recover: 600, mult: 0, cd: 12000, summon: ['wolf', 'wolf'], superArmor: true }
    ],
    enrageAt: 0.4
  },
  boar_king: {
    id: 'boar_king', name: '獠牙山君', kind: 'boss', hp: 2300, atk: 38, def: 20, speed: 190,
    w: 104, h: 78, exp: 260, gold: 750, title: '深谷霸主',
    moves: [
      { id: 'charge', name: '山崩冲撞', range: 420, startup: 460, active: 320, recover: 560, mult: 1.55, dash: 520, cd: 3400, knock: 300, superArmor: true },
      { id: 'stomp', name: '践踏', range: 170, startup: 540, active: 140, recover: 500, mult: 1.2, cd: 4200, quake: true },
      { id: 'iron', name: '铁皮', range: 0, startup: 320, active: 60, recover: 300, buff: 'iron', dur: 5000, cd: 12000, superArmor: true }
    ]
  },
  mountain_keeper: {
    id: 'mountain_keeper', name: '青岚守山人', kind: 'boss', hp: 4200, atk: 44, def: 24, speed: 190,
    w: 118, h: 132, exp: 420, gold: 1500, title: '崖顶守门人',
    phases: [0.65, 0.3],
    moves: [
      { id: 'axe', name: '斧劈', range: 130, startup: 400, active: 170, recover: 380, mult: 1.45, cd: 2500 },
      { id: 'sweep', name: '横扫', range: 150, startup: 340, active: 200, recover: 360, mult: 1.1, cd: 2900, knock: 250 },
      { id: 'summon', name: '召狼', range: 9999, startup: 520, active: 80, recover: 500, mult: 0, cd: 12000, summon: ['wolf', 'wolf'], superArmor: true },
      { id: 'leap', name: '跃斩', range: 9999, startup: 660, active: 160, recover: 520, mult: 1.9, cd: 7200, leap: true, quake: true, superArmor: true },
      { id: 'wind', name: '风刃', range: 560, startup: 430, active: 80, recover: 400, mult: 0.9, cd: 5200, projectile: true, projSpeed: 460, fan: 3 }
    ]
  },
  // ---------- 地区二：落霞谷 Boss ----------
  fox_king: {
    id: 'fox_king', name: '赤尾狐王', kind: 'boss', hp: 2800, atk: 54, def: 26, speed: 235,
    w: 98, h: 86, exp: 520, gold: 1300, title: '赤霞妖尊',
    enrageAt: 0.45,
    moves: [
      { id: 'tail_fire', name: '三尾追踪火', range: 540, startup: 400, active: 90, recover: 380, mult: 1.0, cd: 2600, projectile: true, projSpeed: 370, fan: 3, homing: true },
      { id: 'claw_dash', name: '赤影扑杀', range: 290, startup: 380, active: 240, recover: 380, mult: 1.25, dash: 480, cd: 3400, knock: 220 },
      { id: 'mirage', name: '幻影分身', range: 9999, startup: 520, active: 100, recover: 480, mult: 0, cd: 13000, mirageCount: 2, superArmor: true }
    ]
  },
  python_king: {
    id: 'python_king', name: '谷蟒王', kind: 'boss', hp: 3600, atk: 60, def: 32, speed: 185,
    w: 112, h: 88, exp: 680, gold: 1600, title: '毒潭巨妖',
    enrageAt: 0.4,
    moves: [
      { id: 'burrow', name: '潜地突袭', range: 500, startup: 520, active: 180, recover: 440, mult: 1.55, cd: 4800, burrow: true, knock: 260, superArmor: true },
      { id: 'coil', name: '缠绕绞杀', range: 135, startup: 360, active: 160, recover: 400, mult: 1.3, cd: 2900, root: 1400 },
      { id: 'venom_pool', name: '毒液池', range: 460, startup: 440, active: 100, recover: 420, mult: 0.95, cd: 6200, venomPool: true, poison: true }
    ]
  },
  valley_lord: {
    id: 'valley_lord', name: '落霞谷主', kind: 'boss', hp: 7200, atk: 68, def: 38, speed: 225,
    w: 114, h: 132, exp: 1100, gold: 2600, title: '丹霞剑尊',
    phases: [0.65, 0.32],
    moves: [
      { id: 'sword_dance', name: '落霞剑舞', range: 155, startup: 340, active: 200, recover: 320, mult: 1.2, hits: 2, cd: 2300, knock: 190 },
      { id: 'flame_wave', name: '赤霄剑气', range: 540, startup: 380, active: 90, recover: 340, mult: 1.1, cd: 3600, projectile: true, projSpeed: 500, fan: 3 },
      { id: 'tri_clone', name: '幻影三分', range: 9999, startup: 520, active: 100, recover: 460, mult: 0, cd: 14000, mirageCount: 2, superArmor: true },
      { id: 'sky_fire', name: '落霞天火', range: 9999, startup: 1200, active: 180, recover: 560, mult: 2.2, cd: 11000, skyFire: true, superArmor: true }
    ]
  },
  // ---------- 地区三：黑风林 Boss ----------
  black_wolf_king: {
    id: 'black_wolf_king', name: '黑风狼王', kind: 'boss', hp: 4600, atk: 82, def: 42, speed: 255,
    w: 108, h: 86, exp: 920, gold: 2200, title: '黑风妖首',
    enrageAt: 0.45,
    moves: [
      { id: 'rend', name: '裂风撕咬', range: 115, startup: 300, active: 140, recover: 300, mult: 1.2, cd: 1800 },
      { id: 'pack_pounce', name: '首领扑杀', range: 360, startup: 420, active: 280, recover: 420, mult: 1.45, hits: 2, dash: 540, cd: 3800, knock: 280, superArmor: true },
      { id: 'wolf_pack', name: '狼群召唤', range: 9999, startup: 540, active: 100, recover: 520, mult: 0, cd: 14000, summon: ['black_wolf', 'black_wolf', 'black_wolf', 'black_wolf'], superArmor: true }
    ]
  },
  tree_king: {
    id: 'tree_king', name: '枯木妖王', kind: 'boss', hp: 5800, atk: 86, def: 52, speed: 150,
    w: 124, h: 136, exp: 1150, gold: 2700, title: '古林树妖',
    enrageAt: 0.4,
    moves: [
      { id: 'branch_slam', name: '古木重砸', range: 165, startup: 440, active: 160, recover: 440, mult: 1.5, cd: 2800, quake: true, knock: 260 },
      { id: 'global_roots', name: '全屏根须', range: 9999, startup: 680, active: 180, recover: 500, mult: 1.35, cd: 6800, globalRoots: true, root: 1200, superArmor: true },
      { id: 'photosynthesis', name: '光合回复', range: 9999, startup: 1600, active: 120, recover: 400, mult: 0, cd: 13500, healPct: 0.14 }
    ]
  },
  bandit_lord: {
    id: 'bandit_lord', name: '黑风寨主', kind: 'boss', hp: 11500, atk: 96, def: 56, speed: 240,
    w: 122, h: 138, exp: 1800, gold: 4500, title: '黑风霸主',
    phases: [0.65, 0.32],
    moves: [
      { id: 'saber_combo', name: '狂风刀法', range: 150, startup: 320, active: 180, recover: 300, mult: 1.3, hits: 2, cd: 2100, knock: 220 },
      { id: 'blood_cleave', name: '血煞裂地', range: 340, startup: 480, active: 240, recover: 380, mult: 1.75, dash: 520, cd: 4200, quake: true, knock: 300, superArmor: true },
      { id: 'call_bandits', name: '召唤寨匪', range: 9999, startup: 520, active: 100, recover: 460, mult: 0, cd: 14000, summon: ['bandit', 'bandit'], superArmor: true },
      { id: 'saber_wave', name: '黑风刀芒', range: 560, startup: 360, active: 90, recover: 320, mult: 1.15, cd: 3800, projectile: true, projSpeed: 540, fan: 3 }
    ]
  }
}

// ---------- 关卡 ----------
function buildLevel(spec) {
  const arenas = spec.arenas.map((a, i) => ({
    ...a,
    index: i,
    x: ENTRY + i * (ARENA_W + CORRIDOR),
    width: ARENA_W
  }))
  const bossX = ENTRY + 4 * (ARENA_W + CORRIDOR)
  return {
    ...spec,
    arenas,
    bossArena: { x: bossX, width: BOSS_W },
    length: bossX + BOSS_W
  }
}

export const LEVELS = [
  // ==================== 地区一：青岚山（炼气 · ×1.0） ====================
  buildLevel({
    id: 'ql_1', name: '青岚山·山道', index: 1, regionId: 1,
    sub: '云雾压着山脊，狼群在雾里换气。',
    bg: 'bg_lv1', region: '青岚山',
    reward: { exp: 420, gold: 1200 },
    arenas: [
      {
        waves: [{ enemies: [['wolf', 260], ['wolf', 560], ['wolf', 780]] }],
        platforms: []
      },
      {
        waves: [{ enemies: [['wolf', 180], ['boar', 460], ['boar', 700], ['wolf', 840]] }],
        platforms: [
          { type: 'ledge', x: 260, y: -96, w: 180 },
          { type: 'ledge', x: 640, y: -135, w: 150 }
        ]
      },
      {
        waves: [{ enemies: [['boar', 200], ['boar', 430], ['wolf', 640], ['wolf', 850]] }],
        platforms: [
          { type: 'stairs', x: 380, y: -96, steps: 3 }
        ]
      },
      {
        waves: [{ enemies: [['wolf', 200, { elite: true, affix: 'frenzy' }], ['boar', 420], ['wolf', 600], ['boar', 800]] }],
        platforms: [
          { type: 'ledge', x: 140, y: -110, w: 160 },
          { type: 'oneway', x: 460, y: -165, w: 170 },
          { type: 'ledge', x: 750, y: -105, w: 150 }
        ]
      }
    ],
    boss: 'wolf_king'
  }),

  buildLevel({
    id: 'ql_2', name: '青岚山·深谷', index: 2, regionId: 1,
    sub: '溪水底下压着骨头，狐狸在霞光里看你。',
    bg: 'bg_lv2', region: '青岚山',
    reward: { exp: 580, gold: 1500 },
    arenas: [
      {
        waves: [{ enemies: [['fox', 240], ['fox', 560], ['fox', 820]] }],
        platforms: [{ type: 'oneway', x: 410, y: -128, w: 190 }]
      },
      {
        waves: [{ enemies: [['fox', 160], ['python', 470], ['python', 700], ['fox', 860]] }],
        platforms: [
          { type: 'ledge', x: 120, y: -120, w: 150 },
          { type: 'stairs', x: 700, y: -96, steps: 3 }
        ]
      },
      {
        waves: [{ enemies: [['python', 180], ['python', 400], ['fox', 610], ['fox', 840]] }],
        platforms: [
          { type: 'ledge', x: 220, y: -95, w: 140 },
          { type: 'air', x: 440, y: -175, w: 160 },
          { type: 'ledge', x: 680, y: -115, w: 150 }
        ]
      },
      {
        waves: [{ enemies: [['python', 200, { elite: true, affix: 'thorn' }], ['fox', 460], ['fox', 700], ['boar', 860]] }],
        platforms: [
          { type: 'oneway', x: 280, y: -110, w: 180 },
          { type: 'oneway', x: 580, y: -155, w: 180 }
        ]
      }
    ],
    boss: 'boar_king'
  }),

  buildLevel({
    id: 'ql_3', name: '青岚山·崖顶', index: 3, regionId: 1,
    sub: '守了一辈子山门的人，还在等没人来上的香。',
    bg: 'bg_lv3', region: '青岚山',
    reward: { exp: 840, gold: 2500 },
    arenas: [
      {
        waves: [{ enemies: [['golem', 250], ['golem', 560], ['golem', 820]] }],
        platforms: [
          { type: 'ledge', x: 180, y: -105, w: 140 },
          { type: 'ledge', x: 660, y: -105, w: 140 }
        ]
      },
      {
        waves: [{ enemies: [['golem', 200], ['sword_shade', 430], ['sword_shade', 660], ['golem', 860]] }],
        platforms: [
          { type: 'oneway', x: 340, y: -130, w: 280 }
        ]
      },
      {
        waves: [{ enemies: [['sword_shade', 180], ['sword_shade', 400], ['sword_shade', 620], ['golem', 850]] }],
        platforms: [
          { type: 'stairs', x: 110, y: -120, steps: 4 },
          { type: 'air', x: 480, y: -190, w: 150 },
          { type: 'ledge', x: 740, y: -120, w: 140 }
        ]
      },
      {
        waves: [{ enemies: [['medicine_man', 240], ['golem', 500], ['sword_shade', 700], ['sword_shade', 860]] }],
        platforms: [
          { type: 'ledge', x: 240, y: -135, w: 160 },
          { type: 'ledge', x: 560, y: -135, w: 160 }
        ]
      }
    ],
    boss: 'mountain_keeper'
  }),

  // ==================== 地区二：落霞谷（筑基 · ×1.6） ====================
  buildLevel({
    id: 'lx_1', name: '落霞谷·赤岩口', index: 4, regionId: 2,
    sub: '残阳把峡谷烧成赤铜，蝠影在岩缝间盘旋。',
    bg: 'bg_lv4', region: '落霞谷',
    reward: { exp: 1100, gold: 3200 },
    arenas: [
      {
        waves: [{ enemies: [['bat', 260], ['fox', 520, { scale: 1.5, atkScale: 1.4 }], ['bat', 780]] }],
        platforms: [{ type: 'ledge', x: 360, y: -115, w: 220 }]
      },
      {
        waves: [{ enemies: [['vine', 220], ['bat', 480], ['fox_daoist', 760]] }],
        platforms: [
          { type: 'ledge', x: 150, y: -100, w: 150 },
          { type: 'air', x: 460, y: -165, w: 150 },
          { type: 'ledge', x: 740, y: -110, w: 150 }
        ]
      },
      {
        waves: [{ enemies: [['stone_spirit', 300], ['bat', 540], ['bat', 780]] }],
        platforms: [
          { type: 'stairs', x: 640, y: -96, steps: 3 },
          { type: 'oneway', x: 220, y: -140, w: 180 }
        ]
      },
      {
        waves: [{ enemies: [['fox_daoist', 240, { elite: true, affix: 'shield' }], ['vine', 500], ['bat', 740]] }],
        platforms: [
          { type: 'ledge', x: 260, y: -120, w: 170 },
          { type: 'ledge', x: 580, y: -160, w: 170 }
        ]
      }
    ],
    boss: 'fox_king'
  }),

  buildLevel({
    id: 'lx_2', name: '落霞谷·毒雾涧', index: 5, regionId: 2,
    sub: '紫瘴贴着溪面流动，断藤之下潜着巨蟒。',
    bg: 'bg_lv5', region: '落霞谷',
    reward: { exp: 1350, gold: 3800 },
    arenas: [
      {
        waves: [{ enemies: [['vine', 240], ['python', 520, { scale: 1.6, atkScale: 1.5 }], ['vine', 800]] }],
        platforms: [{ type: 'oneway', x: 310, y: -110, w: 300 }]
      },
      {
        waves: [{ enemies: [['stone_spirit', 260], ['fox_daoist', 540], ['bat', 800]] }],
        platforms: [
          { type: 'stairs', x: 140, y: -96, steps: 3 },
          { type: 'ledge', x: 560, y: -145, w: 200 }
        ]
      },
      {
        waves: [{ enemies: [['bat', 220], ['stone_spirit', 480], ['vine', 720], ['bat', 840]] }],
        platforms: [
          { type: 'ledge', x: 180, y: -130, w: 160 },
          { type: 'ledge', x: 640, y: -130, w: 160 }
        ]
      },
      {
        waves: [{ enemies: [['stone_spirit', 280, { elite: true, affix: 'iron' }], ['fox_daoist', 560], ['python', 780, { scale: 1.6, atkScale: 1.5 }]] }],
        platforms: [
          { type: 'oneway', x: 220, y: -100, w: 160 },
          { type: 'air', x: 450, y: -175, w: 160 },
          { type: 'oneway', x: 680, y: -100, w: 160 }
        ]
      }
    ],
    boss: 'python_king'
  }),

  buildLevel({
    id: 'lx_3', name: '落霞谷·丹霞台', index: 6, regionId: 2,
    sub: '满天火云压在剑台之上，谷主已候多时。',
    bg: 'bg_lv6', region: '落霞谷',
    reward: { exp: 1750, gold: 4800 },
    arenas: [
      {
        waves: [{ enemies: [['fox_daoist', 240], ['stone_spirit', 540], ['bat', 800]] }],
        platforms: [{ type: 'ledge', x: 400, y: -135, w: 200 }]
      },
      {
        waves: [{ enemies: [['vine', 200], ['bat', 460], ['stone_spirit', 680], ['fox_daoist', 840]] }],
        platforms: [
          { type: 'ledge', x: 140, y: -105, w: 160 },
          { type: 'oneway', x: 430, y: -155, w: 180 },
          { type: 'ledge', x: 740, y: -105, w: 160 }
        ]
      },
      {
        waves: [{ enemies: [['stone_spirit', 260], ['stone_spirit', 540], ['fox_daoist', 800]] }],
        platforms: [
          { type: 'stairs', x: 360, y: -120, steps: 4 }
        ]
      },
      {
        waves: [{ enemies: [['fox_daoist', 240, { elite: true, affix: 'frenzy' }], ['stone_spirit', 520], ['bat', 740], ['vine', 860]] }],
        platforms: [
          { type: 'ledge', x: 200, y: -125, w: 170 },
          { type: 'ledge', x: 600, y: -125, w: 170 }
        ]
      }
    ],
    boss: 'valley_lord'
  }),

  // ==================== 地区三：黑风林（金丹 · ×2.56） ====================
  buildLevel({
    id: 'hf_1', name: '黑风林·幽松径', index: 7, regionId: 3,
    sub: '黑松遮断月色，风声里全是狼嚎与铁刃相撞。',
    bg: 'bg_lv7', region: '黑风林',
    reward: { exp: 2100, gold: 5600 },
    arenas: [
      {
        waves: [{ enemies: [['black_wolf', 240], ['black_wolf', 540], ['spider', 800]] }],
        platforms: [{ type: 'ledge', x: 280, y: -110, w: 180 }, { type: 'ledge', x: 620, y: -145, w: 150 }]
      },
      {
        waves: [{ enemies: [['bandit', 240], ['black_wolf', 500], ['spider', 780]] }],
        platforms: [{ type: 'oneway', x: 350, y: -135, w: 260 }]
      },
      {
        waves: [{ enemies: [['dead_tree', 260], ['black_wolf', 520], ['bandit', 780]] }],
        platforms: [
          { type: 'stairs', x: 130, y: -96, steps: 3 },
          { type: 'air', x: 520, y: -165, w: 180 }
        ]
      },
      {
        waves: [{ enemies: [['black_wolf', 220, { elite: true, affix: 'swift' }], ['bandit', 480], ['spider', 700], ['black_wolf', 850]] }],
        platforms: [
          { type: 'ledge', x: 180, y: -120, w: 150 },
          { type: 'ledge', x: 460, y: -160, w: 150 },
          { type: 'ledge', x: 740, y: -120, w: 150 }
        ]
      }
    ],
    boss: 'black_wolf_king'
  }),

  buildLevel({
    id: 'hf_2', name: '黑风林·枯木泽', index: 8, regionId: 3,
    sub: '盘根错节的古泽里，鬼藤在雾中忽隐忽现。',
    bg: 'bg_lv8', region: '黑风林',
    reward: { exp: 2500, gold: 6500 },
    arenas: [
      {
        waves: [{ enemies: [['dead_tree', 240], ['spider', 540], ['ghost_vine', 800]] }],
        platforms: [{ type: 'ledge', x: 400, y: -125, w: 200 }]
      },
      {
        waves: [{ enemies: [['ghost_vine', 220], ['warlock', 520], ['dead_tree', 780]] }],
        platforms: [
          { type: 'oneway', x: 160, y: -115, w: 170 },
          { type: 'oneway', x: 620, y: -155, w: 180 }
        ]
      },
      {
        waves: [{ enemies: [['spider', 200], ['dead_tree', 460], ['warlock', 700], ['spider', 850]] }],
        platforms: [
          { type: 'stairs', x: 660, y: -120, steps: 4 },
          { type: 'ledge', x: 200, y: -130, w: 180 }
        ]
      },
      {
        waves: [{ enemies: [['ghost_vine', 240, { elite: true, affix: 'poison' }], ['warlock', 520], ['dead_tree', 780]] }],
        platforms: [
          { type: 'ledge', x: 240, y: -140, w: 160 },
          { type: 'air', x: 480, y: -185, w: 140 },
          { type: 'ledge', x: 700, y: -115, w: 160 }
        ]
      }
    ],
    boss: 'tree_king'
  }),

  buildLevel({
    id: 'hf_3', name: '黑风林·黑风寨', index: 9, regionId: 3,
    sub: '血月悬在寨门正中，破了此关便是金丹大道。',
    bg: 'bg_lv9', region: '黑风林',
    reward: { exp: 3200, gold: 8500 },
    arenas: [
      {
        waves: [{ enemies: [['bandit', 240], ['bandit', 540], ['warlock', 800]] }],
        platforms: [{ type: 'ledge', x: 180, y: -110, w: 160 }, { type: 'ledge', x: 640, y: -110, w: 160 }]
      },
      {
        waves: [{ enemies: [['black_wolf', 200], ['bandit', 460], ['warlock', 680], ['ghost_vine', 850]] }],
        platforms: [{ type: 'oneway', x: 320, y: -145, w: 320 }]
      },
      {
        waves: [{ enemies: [['bandit', 220], ['warlock', 480], ['spider', 700], ['bandit', 860]] }],
        platforms: [
          { type: 'stairs', x: 120, y: -120, steps: 4 },
          { type: 'ledge', x: 560, y: -145, w: 200 }
        ]
      },
      {
        waves: [{ enemies: [['bandit', 240, { elite: true, affix: 'frenzy' }], ['warlock', 500], ['ghost_vine', 720], ['black_wolf', 860]] }],
        platforms: [
          { type: 'ledge', x: 220, y: -130, w: 170 },
          { type: 'ledge', x: 580, y: -130, w: 170 }
        ]
      }
    ],
    boss: 'bandit_lord'
  })
]

export function levelByIndex(i) {
  return LEVELS[i - 1]
}

export const AFFIXES = {
  frenzy: { name: '狂暴', atkSpeed: 1.4, atk: 1.1 },
  iron: { name: '铁壁', def: 2.0 },
  thorn: { name: '荆棘', reflect: 0.15 },
  vampire: { name: '吸血', lifesteal: 0.3 },
  swift: { name: '迅捷', speed: 1.5, cd: 0.8 },
  poison: { name: '毒牙', poison: true },
  shield: { name: '护盾', shield: 0.15 },
  split: { name: '分裂', split: true }
}
