// T0.9 三职业 Boss 击杀时长数值模拟脚本
import { CLASSES, BOSSES, COMBAT, statsAt, makeItem, skillMult } from '../src/data/gameData.js'

function simulateDps(clsId, level, boss) {
  const c = CLASSES[clsId]
  const eq = {
    weapon: makeItem('weapon', Math.min(3, Math.floor(level / 2)), clsId),
    armor: makeItem('armor', Math.min(3, Math.floor(level / 2)), clsId),
    fabao: null
  }
  // 去掉随机词条波动，按标准期望值计算
  eq.weapon.affixes = []
  eq.armor.affixes = []
  const st = statsAt(clsId, level, eq, null)

  // 普攻三段平均 DPS
  const atkCycleMs = c.atk.reduce((s, a) => s + a.startup + a.active + a.recover, 0)
  const atkCycleMult = c.atk.reduce((s, a) => s + a.mult, 0)
  const critAvg = st.crit + (clsId === 'jianxiu' ? 0.14 : 0)
  const critFactor = 1 + critAvg * (st.critMult - 1)
  const effDef = boss.def * COMBAT.defScale

  const hitDmg = (mult) => Math.max(1, st.atk * mult * critFactor - effDef)
  const basicDps = (hitDmg(atkCycleMult / 3) * 3) / (atkCycleMs / 1000)

  // 技能循环贡献（按冷却分摊）
  let skillDps = 0
  for (const slot of ['U', 'I', 'O']) {
    const sk = c.skills[slot]
    if (!sk || (sk.unlockLv || 1) > level) continue
    const mult = skillMult(sk.mult || 0, 1) * (sk.type === 'orbit' ? 3.5 : 1)
    if (mult > 0 && sk.cd > 0) {
      skillDps += hitDmg(mult) / (sk.cd / 1000)
    }
  }
  // 职业被动/主动增益折算（灵修引灵、剑修剑心、体修明王）
  const buffBoost = clsId === 'tixiu' ? 1.08 : (clsId === 'jianxiu' ? 1.12 : 1.10)
  const totalDps = (basicDps * 0.72 + skillDps * 0.85) * buffBoost
  const ttk = boss.hp / totalDps
  return { clsId, dps: Math.round(totalDps), ttk: Math.round(ttk * 10) / 10 }
}

const scenarios = [
  { bossId: 'wolf_king', lv: 2 },
  { bossId: 'boar_king', lv: 4 },
  { bossId: 'mountain_keeper', lv: 6 }
]

let allOk = true
for (const sc of scenarios) {
  const boss = BOSSES[sc.bossId]
  const res = ['tixiu', 'jianxiu', 'lingxiu'].map((c) => simulateDps(c, sc.lv, boss))
  const ttks = res.map((r) => r.ttk)
  const minT = Math.min(...ttks)
  const maxT = Math.max(...ttks)
  const diffPct = Math.round(((maxT - minT) / minT) * 1000) / 10
  console.log(`${boss.name} (Lv${sc.lv}):`, res.map((r) => `${r.clsId}=${r.ttk}s(${r.dps}dps)`).join(' | '), `| 差值 ${diffPct}%`)
  if (diffPct > 25) allOk = false
}
console.log('SIM COMBAT:', allOk ? 'OK' : 'WARN (spread > 25%)')
