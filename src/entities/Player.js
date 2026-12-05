// 玩家：三职业共用一套骨架，差异全在 gameData.CLASSES 里（普攻帧表 / 四技能 / 大招 / 被动）
// 键位：A/D 移动，K 跳（二段），J 普攻（↑+J 上挑），U/I/O/L 技能，空格 大招

import Phaser from 'phaser'
import { PHYS, COMBAT, CLASSES, FABAO, FABAO_ELEMENTS, GROUND_Y, ART, skillMult, skillMp } from '../data/gameData.js'
import { play } from '../core/audio.js'

const AIR_ATK = { startup: 90, active: 9999, recover: 120, mult: 1.2, knock: 120, stop: 60, reach: 60, height: 56 }
const UP_ATK = { startup: 120, active: 90, recover: 180, mult: 1.1, knock: 40, stop: 55, reach: 48, height: 70, launch: 420 }

// Pose thresholds in milliseconds, measured from the start of each skill phase.
const SKY_SWORD_POSES = {
  startup: [[0, 0], [60, 1], [135, 2], [220, 3], [330, 4], [440, 5]],
  active: [[0, 6], [55, 7], [110, 8], [315, 9]],
  recover: [[0, 10], [95, 11]]
}

export default class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, stats, clsId = 'tixiu', skillLv = {}, fabao = null) {
    const cls = CLASSES[clsId] || CLASSES.tixiu
    super(scene, x, y, scene.textures.exists(cls.tex) ? cls.tex : 'player')
    scene.add.existing(this)
    scene.physics.add.existing(this)

    this.clsId = cls.id
    this.clsDef = cls
    this.skillLv = Object.assign({ U: 1, I: 0, O: 0, L: 0, Q: 1, ULT: 0 }, skillLv || {})
    this.fabao = fabao
    this.fabaoCd = 0

    this.setOrigin(0.5, 1)
    this.setDepth(20)
    // 贴图是 @2x 素材，显示时缩一半 → 世界尺寸与 640×360 设计一致
    this.setScale(1 / ART)

    // 碰撞体按贴图实际尺寸推算（AI 图与程序化图尺寸不同，写死会错位）
    const fw = this.width
    const fh = this.height
    const bw = Math.round(fw * 0.56)
    const bh = Math.round(fh * 0.86)
    this.body.setSize(bw, bh)
    this.body.setOffset(Math.round((fw - bw) / 2), fh - bh)
    this.body.setMaxVelocity(600, PHYS.maxFall)
    this.body.pushable = false
    this.setCollideWorldBounds(true)

    this.stats = stats
    this.hp = stats.hp
    this.hpMax = stats.hpMax
    this.mp = stats.mp
    this.mpMax = stats.mpMax
    this.rage = 0

    this.facing = 1
    this.state = 'idle'
    this.dead = false

    this.atkStage = 0
    this.atkTimer = 0
    this.atkPhase = ''
    this.atkHit = new Set()
    this.atkData = null
    this.atkBuffer = 0
    this.ultBuffer = 0
    this.skillBuffer = null
    this.skillBufferT = 0

    this.skill = null
    this.skillSlot = ''
    this.skillLvCur = 1
    this.skillTimer = 0
    this.skillPhase = ''
    this.skillHit = new Set()
    this.orbitTick = 0
    this.cd = {}

    this.invuln = 0
    this.hurtTimer = 0
    this.slowT = 0
    this.poisonT = 0
    this.poisonTick = 0
    this.poisonDps = 0
    this.coyote = 0
    this.jumpBuffer = 0
    this.dropThroughT = 0
    this.jumping = false
    this.jumpsLeft = PHYS.jumps

    this.shield = 0
    this.shieldT = 0
    this.critBuffT = 0
    this.critBuffAdd = 0
    this.critBuffMult = 0
    this.atkBuffT = 0
    this.atkBuffMul = 1
    this.skillBonusT = 0 // 闪现穿身后的技能增伤

    this.ultDef = cls.ult
    this.ultT = 0
    this.ultTickT = 0
    this.ultTickCount = 0

    this.comboCount = 0
    this.comboTimer = 0

    // 受击条：挨满 3 下强制脱离，进入透明无敌（连击保护）
    this.hitsTaken = 0
    this.hitsCap = 3
    this.hitDecay = 0
    this.breakT = 0

    this.animT = 0
    this.landSquash = 0

    this.shadow = scene.add.image(x, y, 'shadow').setDepth(5).setAlpha(0.5)
  }

  get grounded() {
    return this.body.blocked.down || this.body.touching.down
  }

  get passive() {
    return this.clsDef.passive
  }

  // ---------------- 主循环 ----------------
  update(dt, keys, canAct) {
    if (this.dead) return

    this.animT += dt
    // JustDown 每帧只能读一次，所以输入统一在这里采样，再进缓冲
    this.inputAtk = Phaser.Input.Keyboard.JustDown(keys.atk)
    this.inputUlt = keys.ult && Phaser.Input.Keyboard.JustDown(keys.ult)
    this.inputSkill = null
    for (const [slot, key] of [['U', keys.s1], ['I', keys.s2], ['O', keys.s3], ['L', keys.s4], ['Q', keys.s5]]) {
      if (key && Phaser.Input.Keyboard.JustDown(key)) { this.inputSkill = slot; break }
    }
    // 大招是保命键，缓冲给宽一点：收招/硬直里按下去也算数
    if (this.inputUlt) this.ultBuffer = 600
    if (this.inputSkill) { this.skillBuffer = this.inputSkill; this.skillBufferT = 300 }
    if (this.ultBuffer > 0) this.ultBuffer -= dt
    if (this.skillBufferT > 0) {
      this.skillBufferT -= dt
      if (this.skillBufferT <= 0) this.skillBuffer = null
    }

    if (this.atkBuffer > 0) this.atkBuffer -= dt
    this.invuln = Math.max(0, this.invuln - dt)
    if (this.breakT > 0) this.breakT = Math.max(0, this.breakT - dt)
    if (this.hitsTaken > 0) {
      this.hitDecay -= dt
      if (this.hitDecay <= 0) this.hitsTaken = 0
    }
    this.landSquash = Math.max(0, this.landSquash - dt * 3)
    const cdr = 1 / Math.max(0.5, 1 - (this.stats.cdr || 0))
    for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt * cdr)
    if (this.fabaoCd > 0) this.fabaoCd = Math.max(0, this.fabaoCd - dt * cdr)

    // 负面状态：减速 / 中毒
    if (this.slowT > 0) this.slowT = Math.max(0, this.slowT - dt)
    if (this.poisonT > 0) {
      this.poisonT = Math.max(0, this.poisonT - dt)
      this.poisonTick += dt
      if (this.poisonTick >= 800) {
        this.poisonTick -= 800
        const pd = Math.max(1, this.poisonDps)
        this.hp = Math.max(1, this.hp - pd)
        this.scene.floatText(this.x, this.y - 54, `-${pd}`, '#7fbf6a', 0.85)
      }
    }

    // 资源与增益计时
    const yinlingMp = (this.atkBuffT > 0 && this.clsDef.skills?.L?.mpRegen) ? this.clsDef.skills.L.mpRegen : 0
    const mpRate = COMBAT.mpRegen * (1 + (this.stats.mpRegenBonus || 0)) + yinlingMp
    this.mp = Math.min(this.mpMax, this.mp + mpRate * dt / 1000)
    this.shieldT = Math.max(0, this.shieldT - dt)
    if (this.shieldT <= 0) this.shield = 0
    this.critBuffT = Math.max(0, this.critBuffT - dt)
    this.atkBuffT = Math.max(0, this.atkBuffT - dt)
    this.skillBonusT = Math.max(0, this.skillBonusT - dt)
    if (this.orbitBuffT > 0) {
      this.orbitBuffT = Math.max(0, this.orbitBuffT - dt)
      this.tickOrbitBuff(dt)
    }
    if (this.ultT > 0 && this.ultDef.type === 'buff') {
      this.ultT = Math.max(0, this.ultT - dt)
      if (this.ultT === 0) {
        this.clearTint()
        this.scene.onUltEnd?.()
      }
    }

    // 被动：气血如渊
    const p = this.passive
    if (p.id === 'xueQiRuYuan' && this.hp / this.hpMax < p.threshold && this.hp > 0) {
      this.hp = Math.min(this.hpMax, this.hp + this.hpMax * p.regen * dt / 1000)
    }

    // 连击计时
    if (this.comboTimer > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) {
        this.comboCount = 0
        this.scene.onComboReset?.()
      }
    }

    // 土狼时间 / 跳跃次数
    if (this.grounded) {
      this.coyote = PHYS.coyote
      this.jumpsLeft = PHYS.jumps
      if (this.jumping && this.body.velocity.y >= 0) this.jumping = false
    } else {
      this.coyote = Math.max(0, this.coyote - dt)
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)
    if (this.dropThroughT > 0) this.dropThroughT = Math.max(0, this.dropThroughT - dt)
    if (this.rootT > 0) this.rootT = Math.max(0, this.rootT - dt)

    if (!canAct) {
      this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.2))
      this.updateVisual(dt)
      return
    }

    // 受击硬直（期间仍缓存攻击输入；灵修闪现 O 可直接取消硬直保命）
    if (this.hurtTimer > 0) {
      if (this.inputAtk) this.atkBuffer = 260
      if (this.skillBuffer === 'O' && this.clsDef.skills?.O?.type === 'blink') {
        const slot = this.skillBuffer
        this.skillBuffer = null
        this.skillBufferT = 0
        this.hurtTimer = 0
        this.state = 'idle'
        this.trySkill(slot)
        this.updateVisual(dt)
        return
      }
      this.hurtTimer -= dt
      this.updateVisual(dt)
      return
    }

    // 大招演出
    if (this.state === 'ult') { this.tickUlt(dt); this.updateVisual(dt); return }

    if (this.state === 'attack') { this.tickAttack(dt, keys); this.updateVisual(dt); return }
    if (this.state === 'skill') { this.tickSkill(dt); this.updateVisual(dt); return }

    this.handleMove(dt, keys)
    this.handleActions(keys)
    this.updateVisual(dt)
  }

  handleMove(dt, keys) {
    const left = keys.left.isDown
    const right = keys.right.isDown
    if (this.rootT > 0) {
      if (left && !right) this.facing = -1
      else if (right && !left) this.facing = 1
      this.setVelocityX(0)
      this.state = this.grounded ? 'idle' : (this.body.velocity.y < 0 ? 'jump' : 'fall')
      return
    }
    const slowMul = this.slowT > 0 ? 0.5 : 1
    const speed = PHYS.runSpeed * (keys.shift.isDown ? PHYS.walkSpeed / PHYS.runSpeed : 1) * slowMul

    if (left && !right) {
      this.facing = -1
      this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, -speed, 0.35))
    } else if (right && !left) {
      this.facing = 1
      this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, speed, 0.35))
    } else {
      this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.32))
    }

    if (this.grounded && Math.abs(this.body.velocity.x) < 12) this.setVelocityX(0)
    this.state = this.grounded ? (Math.abs(this.body.velocity.x) > 30 ? 'run' : 'idle') : (this.body.velocity.y < 0 ? 'jump' : 'fall')
  }

  handleActions(keys) {
    // 跳跃：K，二段跳，含缓冲与可变高度；在平台上按 S + K 直接向下穿台下落
    if (Phaser.Input.Keyboard.JustDown(keys.jump)) this.jumpBuffer = PHYS.jumpBuffer
    if (this.jumpBuffer > 0 && keys.down?.isDown && this.grounded && this.y < GROUND_Y - 4) {
      this.jumpBuffer = 0
      this.coyote = 0
      this.dropThroughT = 240
      this.setVelocityY(90)
      return
    }
    if (this.jumpBuffer > 0 && (this.coyote > 0 || this.jumpsLeft > 0)) {
      const isAir = this.coyote <= 0
      this.setVelocityY(PHYS.jumpV * (isAir ? 0.92 : 1))
      this.jumpBuffer = 0
      this.coyote = 0
      this.jumpsLeft = Math.max(0, this.jumpsLeft - 1)
      this.jumping = true
      this.landSquash = isAir ? -0.35 : -0.6
      play('jump')
      if (isAir) {
        this.scene.ring(this.x, this.y - 10, 0.9, 0xcfeade)
        this.scene.dust(this.x, this.y, 6)
      } else {
        this.scene.dust(this.x, this.y, 6)
      }
    }
    if (this.jumping && !keys.jump.isDown && this.body.velocity.y < 0) {
      this.setVelocityY(this.body.velocity.y * PHYS.jumpCut)
      this.jumping = false
    }

    // 普攻 / 上挑 / 空中攻击
    if (this.inputAtk || this.atkBuffer > 0) {
      if (!this.grounded) {
        if (this.state !== 'attack') this.startAttack(AIR_ATK, 0, true)
      } else if (keys.up.isDown) {
        this.startAttack(UP_ATK, 0, false)
      } else {
        this.startAttack(this.clsDef.atk[0], 0, false)
      }
      return
    }

    // 技能 / 大招：按下的输入会先缓冲 240ms，收招后再放，不会被吞
    if (this.skillBuffer) {
      const slot = this.skillBuffer
      this.skillBuffer = null
      this.skillBufferT = 0
      this.trySkill(slot)
      return
    }
    if (this.ultBuffer > 0) {
      this.ultBuffer = 0
      this.tryUlt()
    }
  }

  // ---------------- 普攻 ----------------
  startAttack(data, stage, air) {
    this.atkBuffer = 0
    const isUp = data === UP_ATK
    this.atkData = data
    this.atkStage = stage
    this.atkTimer = 0
    this.atkPhase = 'startup'
    this.atkHit.clear()
    this.state = 'attack'
    this.airAttack = !!air
    this.upAttack = isUp
    this.setVelocityX(this.grounded ? this.body.velocity.x * 0.3 : this.body.velocity.x)
    if (air && !this.grounded) this.setVelocityY(-140)
    play('attack', this.clsId, (this.atkStep || 0) + 1)
  }

  tickAttack(dt, keys) {
    const d = this.atkData
    this.atkTimer += dt
    // 踏进的速度指数衰减（按 dt 归一，掉帧也不会冲太远）
    if (this.grounded) this.setVelocityX(this.body.velocity.x * Math.pow(0.05, dt / 1000))

    // 连招输入缓冲：在起手/判定阶段按下也记下来，收招时自动接上
    if (this.inputAtk && !this.airAttack && this.atkStage < 2) {
      this.atkBuffer = 220
    }

    if (this.atkPhase === 'startup' && this.atkTimer >= d.startup) {
      this.atkPhase = 'active'
      this.atkTimer = 0
      this.spawnSlash(d)
      this.activeAttack(d)
      if (d === AIR_ATK && this.grounded) this.atkPhase = 'recover'
    } else if (this.atkPhase === 'active') {
      if (d === AIR_ATK && this.grounded) {
        this.atkPhase = 'recover'
        this.atkTimer = 0
        this.scene.ring(this.x, this.y, 1.1, 0xfff0c0)
        this.scene.shake(120, 0.004)
      } else {
        if (!d.bolt) this.checkHit(d)
        if (this.atkTimer >= d.active) {
          this.atkPhase = 'recover'
          this.atkTimer = 0
        }
      }
    } else if (this.atkPhase === 'recover') {
      // 收招过半后可接下一段（缓冲窗口放宽）
      if (!this.airAttack && this.atkStage < 2 && this.atkTimer > d.recover * 0.25 &&
        (this.atkBuffer > 0 || this.inputAtk)) {
        this.atkBuffer = 0
        this.startAttack(this.clsDef.atk[this.atkStage + 1], this.atkStage + 1, false)
        return
      }
      if (this.atkTimer >= d.recover) {
        this.state = this.grounded ? 'idle' : 'fall'
        this.atkPhase = ''
        this.atkBuffer = 0
      }
    }

    // 空中攻击落地
    if (this.airAttack && this.grounded && this.state === 'attack') {
      this.state = 'idle'
      this.atkPhase = ''
    }
  }

  // 判定瞬间：近战打矩形，灵修放弹道
  activeAttack(d) {
    if (d.bolt) {
      this.fireBolt(d)
      return
    }
    this.checkHit(d)
  }

  // 普攻的视觉全交给 BattleScene.castAttackFx：三段各有各的打法
  spawnSlash(d) {
    const fx = this.clsDef.fx || { main: 0xffe0a8, sub: 0xff8a4a }
    const kind = this.airAttack ? 'air' : this.upAttack ? 'up' : `a${this.atkStage + 1}`

    this.scene.castAttackFx(kind, {
      x: this.x, y: this.y, dir: this.facing,
      main: fx.main, sub: fx.sub, cls: this.clsId
    })

    // 出招残影：比单纯的形变更能读出"这一下挥过去了"
    this.scene.afterImage(this, fx.main, this.atkStage === 2 ? 0.4 : 0.24, this.atkStage === 2 ? 200 : 150)

    // 踏进：近战段往前送一点，连段才有推进感；法系是后坐
    if (this.grounded && !this.upAttack) {
      if (d.bolt) {
        this.setVelocityX(-this.facing * 40)
      } else {
        this.setVelocityX(this.facing * (this.atkStage === 2 ? 170 : this.atkStage === 1 ? 130 : 100))
      }
    }

    if (d.heavy) this.scene.cameras.main.shake(110, 0.004)
  }

  hitRect(d) {
    const w = d.reach
    const h = d.height
    const cx = this.x + this.facing * (w * 0.5 + 12)
    const cy = this.y - (this.upAttack ? 44 : 26)
    return new Phaser.Geom.Rectangle(cx - w / 2, cy - h / 2, w, h)
  }

  checkHit(d) {
    const rect = this.hitRect(d)
    for (const e of this.scene.enemies) {
      if (!e.alive || this.atkHit.has(e)) continue
      const b = e.getBounds()
      if (!Phaser.Geom.Rectangle.Overlaps(rect, b)) continue
      this.atkHit.add(e)
      this.applyDamage(e, d)
    }
  }

  // ---------------- 伤害计算 ----------------
  critChance() {
    let c = this.stats.crit
    const p = this.passive
    if (p.id === 'jianYi') c += Math.min(p.max, this.comboCount * p.perCombo)
    if (this.critBuffT > 0) c += this.critBuffAdd
    return Math.min(0.95, c)
  }

  baseAtk() {
    let a = this.stats.atk
    if (this.ultT > 0 && this.ultDef.atkBoost) a *= this.ultDef.atkBoost
    if (this.atkBuffT > 0) a *= this.atkBuffMul
    return a
  }

  rollDamage(mult, { skill = false, isBoss = false } = {}) {
    let dmg = this.baseAtk() * mult
    const p = this.passive
    if (skill && p.id === 'lingTi' && this.mp / this.mpMax < p.threshold) dmg *= 1 + p.skillDmg
    if (skill && this.skillBonusT > 0) dmg *= 1.3
    if (isBoss && this.stats.bossDmg) dmg *= (1 + this.stats.bossDmg)
    const crit = Math.random() < this.critChance()
    if (crit) dmg *= this.stats.critMult + (this.critBuffT > 0 ? this.critBuffMult : 0) + (this.stats.critDmgBonus || 0)
    dmg *= Phaser.Math.FloatBetween(0.95, 1.05)
    return { dmg, crit }
  }

  effectiveDef(targetDef) {
    return (targetDef || 0) * (1 - (this.stats.armorPen || 0)) * COMBAT.defScale
  }

  applyDamage(target, d) {
    const { dmg, crit } = this.rollDamage(d.mult, { isBoss: target.isBoss })
    const final = Math.max(1, dmg - this.effectiveDef(target.def))

    target.takeDamage(Math.round(final), {
      crit,
      fromX: this.x,
      knock: d.knock,
      launch: d.launch,
      stop: d.stop,
      poise: d.poise !== undefined ? d.poise : 8
    })

    this.mp = Math.min(this.mpMax, this.mp + COMBAT.mpPerHit)
    this.rage = Math.min(100, this.rage + COMBAT.ragePerHit)
    this.addCombo()
    play(crit ? 'crit' : 'hit', !!d.heavy)
  }

  addCombo() {
    this.comboCount++
    this.comboTimer = COMBAT.comboWindow
    this.scene.onCombo?.(this.comboCount)
  }

  // ---------------- 技能 ----------------
  trySkill(slot) {
    const s = this.clsDef.skills[slot]
    if (!s) return
    const lv = this.skillLv[slot] || 0
    if (lv <= 0) {
      this.scene.toastText?.(`${s.name}尚未领悟（需 Lv ${s.unlockLv || 1} 在技能面板学习）`)
      return
    }
    if ((this.cd[slot] || 0) > 0) return
    const cost = skillMp(s.mp, lv)
    if (this.mp < cost) {
      this.scene.toastText?.('灵力不足')
      return
    }
    this.mp -= cost
    this.cd[slot] = s.cd || 0

    // 增益类瞬发：不打断移动与连招节奏
    if (s.type === 'shield' || s.type === 'buffCrit' || s.type === 'buffAtk') {
      play('shield')
      this.fireSkillFx(s)
      if (s.type === 'shield') {
        const pct = s.shieldPct + 0.03 * (lv - 1)
        this.shield = this.hpMax * pct
        this.shieldT = s.dur
        this.scene.ring(this.x, this.y - 24, 1.4, 0x8fe0c0)
        // 金刚护体震退贴身敌人
        for (const e of this.scene.enemies) {
          if (!e.alive || Math.abs(e.x - this.x) > 110) continue
          e.takeDamage(Math.max(1, Math.round(this.baseAtk() * 0.5)), { fromX: this.x, knock: 180, stop: 30 })
        }
      } else if (s.type === 'buffCrit') {
        this.critBuffAdd = s.critAdd + 0.04 * (lv - 1)
        this.critBuffMult = s.critMultAdd
        this.critBuffT = s.dur
        this.scene.ring(this.x, this.y - 24, 1.5, 0xffe6a8)
      } else if (s.type === 'buffAtk') {
        this.atkBuffMul = s.atkBoost + 0.024 * (lv - 1)
        this.atkBuffT = s.dur
        this.scene.ring(this.x, this.y - 24, 1.6, 0xffb066)
      }
      return
    }

    this.skill = s
    this.skillSlot = slot
    this.skillLvCur = lv
    this.skillTimer = 0
    this.skillPhase = 'startup'
    this.skillHit.clear()
    this.orbitTick = 0
    this.state = 'skill'
    this.setVelocityX(0)
    play('skill')
  }

  tickSkill(dt) {
    const s = this.skill
    this.skillTimer += dt

    if (this.skillPhase === 'startup') {
      if (s.type === 'shield' || s.type === 'buffCrit' || s.type === 'buffAtk') {
        if (this.skillTimer >= (s.startup || 0)) {
          this.skillPhase = 'recover'
          this.skillTimer = 0
          this.state = 'idle'
          // 增益类没有 active 阶段，特效在这里补放
          this.fireSkillFx(s)
        }
        return
      }
      if (this.skillTimer >= s.startup) {
        this.skillPhase = 'active'
        this.skillTimer = 0
        this.onSkillActive(s)
      }
      return
    }

    if (this.skillPhase === 'active') {
      if (s.type === 'dash') {
        this.setVelocityX(this.facing * (s.dist / Math.max(0.08, s.active / 1000)) * 0.72)
      }
      if (s.id === 'tianjianzhui') {
        if (this.skillTimer >= s.dropTime && !this.skySwordLanded) {
          this.skySwordLanded = true
          this.checkSkillHit(s)
          this.scene.skySwordImpact(this.novaX, this.skySwordY)
          this.scene.shake(360, 0.013)
          play('quake')
        }
      } else if (s.type === 'melee' || s.type === 'nova') this.checkSkillHit(s)
      if (s.type === 'orbit') this.tickOrbit(s)
      if (this.skillTimer >= s.active) {
        this.skillPhase = 'recover'
        this.skillTimer = 0
        if (s.type === 'dash') this.setVelocityX(this.body.velocity.x * 0.25)
      }
      return
    }

    if (this.skillPhase === 'recover') {
      if (this.skillTimer >= (s.recover || 0)) {
        this.skillPhase = ''
        this.state = this.grounded ? 'idle' : 'fall'
        this.skill = null
      }
    }
  }

  // 特效统一从这里出去，方便调色
  fireSkillFx(s, fxX = this.x) {
    const fx = this.clsDef.fx || { main: 0xffe0a8, sub: 0xff8a4a }
    this.scene.castFx(s.id, { x: fxX, y: this.y, dir: this.facing, main: fx.main, sub: fx.sub })
  }

  // 计算远程爆破落点（优先锁定前方最近敌人，否则取前方 atRange 距离）
  findNovaX(s) {
    if (!s.atRange) return this.x
    let best = null
    let bestDist = 280
    for (const e of this.scene.enemies) {
      if (!e.alive) continue
      const dx = (e.x - this.x) * this.facing
      if (dx >= -20 && dx < bestDist) {
        bestDist = dx
        best = e.x
      }
    }
    return best !== null ? best : this.x + this.facing * s.atRange
  }

  onSkillActive(s) {
    const mult = skillMult(s.mult || 0, this.skillLvCur)
    const fx = this.clsDef.fx || { main: 0xffe0a8, sub: 0xff8a4a }

    this.novaX = this.findNovaX(s)
    if (s.id === 'tianjianzhui') {
      this.novaX = Phaser.Math.Clamp(this.novaX, 26, this.scene.worldW - 26)
      this.skySwordY = GROUND_Y
      for (const solid of this.scene.solids) {
        const bounds = solid.getBounds()
        if (this.novaX >= bounds.left && this.novaX <= bounds.right &&
          bounds.top >= this.y - 28 && bounds.top < this.skySwordY) {
          this.skySwordY = bounds.top
        }
      }
      this.skySwordLanded = false
      play('swing', true)
      return
    }
    // 特效全交给 BattleScene.castFx：一个技能 = 一组叠加的光效/碎屑/光柱
    this.fireSkillFx(s, s.atRange ? this.novaX : this.x)

    if (s.id === 'bengshan') {
      this.setVelocityX(this.facing * 140)
      this.scene.shake(120, 0.006)
      play('hit', true)
    } else if (s.id === 'jianqi') {
      this.scene.shake(120, 0.006)
      play('hit', true)
    } else if (s.id === 'zhendi') {
      this.scene.quake(this.x, this.y)
      this.scene.shake(300, 0.014)
      play('quake')
    } else if (s.id === 'tieshankao' || s.id === 'yujian') {
      this.scene.dashTrail(this)
      if (s.iframe) this.invuln = Math.max(this.invuln, s.iframe)
      play('dash')
    } else if (s.id === 'wanjian') {
      // 脱手剑阵：开启 1.2 秒绕身旋斩，玩家可自由行动
      this.orbitBuffT = s.dur || 1200
      this.orbitDef = s
      this.orbitLv = this.skillLvCur
      this.orbitTickT = 160 // 立刻触发第一轮飞剑
      this.orbitTick = 0
      play('swing', true)
    } else if (s.id === 'jingang' || s.id === 'jianxin' || s.id === 'yinling') {
      play('shield')
    } else if (s.id === 'lingbao') {
      this.scene.shake(180, 0.008)
      play('quake')
    } else if (s.id === 'shanxian') {
      play('dash')
    } else if (s.id === 'lingshi') {
      play('swing')
    }

    // 弹道类
    if (s.type === 'projectile') {
      this.spawnBolt({
        speed: s.speed || 620,
        mult,
        pierce: s.pierce || 1,
        color: fx.main,
        big: false,
        shape: s.id === 'jianqi' ? 'wave' : 'orb'
      })
    }

    // 闪现：瞬移 + 穿身伤害 + 下一发技能增伤
    if (s.type === 'blink') {
      this.doBlink(mult)
    }
  }

  // 灵修的普攻弹道
  fireBolt(d) {
    const fx = this.clsDef.fx || { main: 0xffb066 }
    this.spawnBolt({
      speed: d.bigBolt ? 620 : 700,
      mult: d.mult,
      pierce: 1,
      color: d.bigBolt ? (fx.sub || 0xff8a3a) : fx.main,
      big: !!d.bigBolt,
      shape: 'orb'
    })
  }

  spawnBolt({ speed, mult, pierce, color, big, shape = 'orb' }) {
    const { dmg, crit } = this.rollDamage(mult)
    const y = this.y - (this.displayHeight * 0.62)
    this.scene.spawnProjectile({
      x: this.x + this.facing * 18,
      y,
      dir: this.facing,
      speed,
      damage: Math.max(1, Math.round(dmg)),
      crit,
      owner: 'player',
      color,
      pierce,
      knock: big ? 160 : 60,
      radius: big ? 14 : 9,
      shape,
      poise: big ? 12 : (pierce > 0 ? 14 : 7)
    })
    this.scene.hitSpark(this.x + this.facing * 22, y, crit, 4)
    play('swing', big)
  }

  doBlink(mult) {
    const from = this.x
    let to = this.x + this.facing * (this.skill.dist || 220)
    // 钳制在当前锁屏战斗段或世界边界内，防止穿墙出界
    const act = this.scene.locked?.arena || (this.scene.locked?.isBoss ? this.scene.levelData?.bossArena : null)
    const minX = act ? act.x + 28 : 28
    const maxX = act ? act.x + act.width - 28 : (this.scene.worldW || 6760) - 28
    to = Phaser.Math.Clamp(to, minX, maxX)
    // 穿身：路径上的敌人吃一次伤害
    const rect = new Phaser.Geom.Rectangle(
      Math.min(from, to) - 20, this.y - 70, Math.abs(to - from) + 40, 80
    )
    let hitAny = false
    for (const e of this.scene.enemies) {
      if (!e.alive) continue
      if (!Phaser.Geom.Rectangle.Overlaps(rect, e.getBounds())) continue
      const { dmg, crit } = this.rollDamage(mult, { skill: true })
      e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
        crit, fromX: from, knock: 60, stop: 45, poise: this.skill?.poise ?? 12
      })
      hitAny = true
    }
    this.scene.dashTrail(this)
    this.body.reset(to, this.y)
    this.scene.dashTrail(this)
    this.scene.ring(to, this.y - 20, 1.5, 0xffb066)
    this.invuln = Math.max(this.invuln, 220)
    if (hitAny) {
      this.skillBonusT = 3000
      this.mp = Math.min(this.mpMax, this.mp + 10)
      this.scene.floatText(this.x, this.y - 80, '穿身 · 灵力+10 · 增伤30%', '#ffb066', 1)
    }
    play('dash')
  }

  // 脱手剑阵持续旋斩
  tickOrbitBuff(dt) {
    const s = this.orbitDef
    if (!s) return
    this.orbitTickT = (this.orbitTickT || 0) + dt
    if (this.orbitTickT < 180) return
    this.orbitTickT -= 180
    this.orbitTick++

    const mult = skillMult(s.mult, this.orbitLv || 1)
    const r = s.radius || 104
    const color = 0xbfe4ff
    const tex = this.scene.textures.exists('fx_sword') ? 'fx_sword' : 'fx_slash'
    for (let i = 0; i < (s.count || 6); i++) {
      const a = (Math.PI * 2 * i) / (s.count || 6) + this.orbitTick * 0.9
      const bx = this.x + Math.cos(a) * r * 0.82
      const by = this.y - 32 + Math.sin(a) * r * 0.48
      const img = this.scene.add.image(bx, by, tex)
        .setDepth(31).setBlendMode(Phaser.BlendModes.ADD)
        .setTint(color).setScale(0.45).setRotation(a + Math.PI / 2).setAlpha(0.95)
      this.scene.tweens.add({
        targets: img, alpha: 0, scale: 0.62, duration: 220, onComplete: () => img.destroy()
      })
    }

    for (const e of this.scene.enemies) {
      if (!e.alive) continue
      const dx = e.x - this.x
      const dy = e.y - this.y
      if (Math.hypot(dx, dy) > r + 28) continue
      const { dmg, crit } = this.rollDamage(mult, { skill: true, isBoss: e.isBoss })
      e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
        crit, fromX: this.x, knock: 75, stop: 35, poise: s.poise ?? 4
      })
      this.addCombo()
    }
    play('hit')
  }

  tickOrbit() {
    // 已由 tickOrbitBuff 脱手处理
  }

  skillRect(s) {
    if (s.type === 'nova') {
      const cx = s.atRange ? (this.novaX ?? (this.x + this.facing * s.atRange)) : this.x
      const floorY = s.id === 'tianjianzhui' ? this.skySwordY : this.y
      return new Phaser.Geom.Circle(cx, floorY - 20, s.radius || 120)
    }
    const w = s.range || s.radius || 120
    const h = 70
    return new Phaser.Geom.Rectangle(
      this.x + this.facing * (w * 0.5 + 10) - w / 2,
      this.y - 62,
      w,
      h
    )
  }

  checkSkillHit(s) {
    if (!s.mult) return
    const shape = this.skillRect(s)
    const mult = skillMult(s.mult, this.skillLvCur)
    for (const e of this.scene.enemies) {
      if (!e.alive || this.skillHit.has(e)) continue
      const b = e.getBounds()
      const hit = shape instanceof Phaser.Geom.Circle
        ? Phaser.Geom.Intersects.CircleToRectangle(shape, b)
        : Phaser.Geom.Rectangle.Overlaps(shape, b)
      if (!hit) continue
      this.skillHit.add(e)

      const { dmg, crit } = this.rollDamage(mult, { skill: true })
      e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
        crit,
        fromX: this.x,
        knock: s.knock || 0,
        launch: s.launch || 0,
        stop: 70,
        poise: s.poise !== undefined ? s.poise : 16
      })
      this.rage = Math.min(100, this.rage + COMBAT.ragePerHit)
      this.addCombo()
    }
  }

  // ---------------- 法宝主动技（H）----------------
  tryFabao() {
    if (this.dead || this.fabaoCd > 0) return
    // 支持 v4 法宝装备实例（equip.fabao）与旧版 fabao 状态对象
    const isItem = this.fabao && this.fabao.fabaoId
    const id = isItem ? this.fabao.fabaoId : this.fabao?.active
    const fb = id ? FABAO[id] : null
    if (!fb) return
    const lv = isItem ? (this.fabao.lv || 1) : (this.fabao?.owned?.[id]?.lv || 1)
    const elem = isItem ? FABAO_ELEMENTS[this.fabao.elem] : null
    const skillBonus = elem?.skillMult || 1
    const sk = fb.skill
    this.fabaoCd = sk.cd || 16000
    play('fabao')

    if (id === 'pearl_umbrella') {
      const val = Math.round(((sk.shieldBase || 140) + (sk.shieldPerLv || 30) * (lv - 1)) * skillBonus)
      this.shield = Math.max(this.shield, val)
      this.shieldT = sk.dur || 6000
      this.scene.fxRune?.(this.x, GROUND_Y + 3, 0x5ec996, 1.8, 700, 1.4)
      this.scene.ring(this.x, this.y - 26, 1.5, 0x8fe0c0)
    } else if (id === 'jade_gourd') {
      const mpGain = Math.round(this.mpMax * (sk.mpPct || 0.25) * skillBonus)
      this.mp = Math.min(this.mpMax, this.mp + mpGain)
      this.critBuffAdd = Math.max(this.critBuffAdd, (sk.critAdd || 0.2) * skillBonus)
      this.critBuffT = Math.max(this.critBuffT, sk.dur || 5000)
      this.scene.fxEmbers?.(this.x, this.y - 26, 14, 0xffd26a, 46, 120)
      this.scene.floatText(this.x, this.y - 72, `+${mpGain} 灵力`, '#7fb8ff', 1)
    } else if (id === 'spirit_tower') {
      const rad = sk.radius || 170
      const mult = (sk.mult || 2.4) * (1 + (lv - 1) * 0.08) * skillBonus
      this.scene.quake?.(this.x, this.y)
      this.scene.fxPillar?.(this.x, GROUND_Y, 0xffd26a, 240, 500, 1.5)
      for (const e of this.scene.enemies) {
        if (!e.alive || Math.abs(e.x - this.x) > rad) continue
        const { dmg, crit } = this.rollDamage(mult, { skill: true, isBoss: e.isBoss })
        e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
          crit, fromX: this.x, knock: 260, launch: 280, stop: 60, poise: 12
        })
        this.addCombo()
      }
    }
    this.scene.floatText(this.x, this.y - 90, `${fb.name} · ${sk.name}`, fb.color || '#e8c663', 1)
  }

  // ---------------- 大招（空格）----------------
  tryUlt() {
    const u = this.ultDef
    if ((this.skillLv.ULT || 0) <= 0) {
      this.scene.toastText?.(`${u.name}尚未领悟（需 Lv ${u.unlockLv || 4} 在技能面板学习）`)
      return
    }
    if (this.rage < 100 || this.ultT > 0) return
    this.rage = 0
    this.state = 'ult'
    this.ultTickT = 0
    this.ultTickCount = 0
    this.setVelocityX(0)
    play('ult')
    this.fireSkillFx(u)
    this.scene.cameras.main.flash(170, 255, 240, 200)
    this.scene.shake(320, 0.011)
    this.scene.onUltStart?.()
    this.scene.hud?.title(u.name, this.clsDef.name + ' · 怒气技')

    if (u.type === 'buff') {
      // 不动明王：短促起手 240ms 震飞周敌，随后立刻切回自由行动并保持 8 秒金身霸体
      this.ultT = u.dur
      this.ultIntroT = u.startup || 240
      this.invuln = Math.max(this.invuln, 400)
      this.setTint(0xffd98a)
      const rad = u.radius || 160
      for (const e of this.scene.enemies) {
        if (!e.alive || Math.abs(e.x - this.x) > rad) continue
        const { dmg, crit } = this.rollDamage(skillMult(u.mult || 1.6, this.skillLv.ULT || 1), { skill: true, isBoss: e.isBoss })
        e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
          crit, fromX: this.x, knock: 220, launch: 280, stop: 60, poise: 0
        })
        this.addCombo()
      }
    } else if (u.type === 'dashStrike') {
      this.ultT = 800
      this.invuln = Math.max(this.invuln, 800)
      this.setTint(0xcfe8ff)
    } else if (u.type === 'barrage') {
      this.ultT = 900
      this.invuln = Math.max(this.invuln, 900)
      this.setTint(0xffc27a)
    }
  }

  tickUlt(dt) {
    const u = this.ultDef
    if (u.type === 'buff') {
      // 明王起手演出结束后立刻交还控制权，不再罚站 8 秒！
      this.ultIntroT -= dt
      if (this.ultIntroT <= 0) {
        this.state = this.grounded ? 'idle' : 'fall'
      }
      return
    }
    this.ultT -= dt
    if (this.ultT <= 0) {
      this.endUlt()
      return
    }

    if (u.type === 'dashStrike') {
      this.setVelocityX(this.facing * (u.dist / 0.8) * 0.55)
      this.ultTickT += dt
      if (this.ultTickT >= 60) {
        this.ultTickT = 0
        this.ultTickCount++
        for (const e of this.scene.enemies) {
          if (!e.alive) continue
          if (Math.abs(e.x - this.x) > 90 || Math.abs(e.y - this.y) > 100) continue
          const { dmg, crit } = this.rollDamage(skillMult(u.mult, this.skillLv.ULT || 1), { skill: true, isBoss: e.isBoss })
          e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
            crit, fromX: this.x, knock: 40, stop: 30, poise: 0
          })
          this.addCombo()
        }
        this.scene.hitSpark(this.x + this.facing * 30, this.y - 40, true, 6)
      }
    } else if (u.type === 'barrage') {
      this.ultTickT += dt
      if (this.ultTickT >= 80) {
        this.ultTickT = 0
        this.ultTickCount++
        // 只锁定当前视野/战区附近的活怪，避免全图隔空劈死未触发波次的怪
        const picked = this.scene.enemies.filter((e) => e.alive && Math.abs(e.x - this.x) <= 520)
        for (const e of picked) {
          const { dmg, crit } = this.rollDamage(skillMult(u.mult, this.skillLv.ULT || 1), { skill: true, isBoss: e.isBoss })
          e.takeDamage(Math.max(1, Math.round(dmg - this.effectiveDef(e.def))), {
            crit, fromX: this.x, knock: 20, stop: 25, poise: 0
          })
          // 天降赤金灵柱 + 地面爆点
          this.scene.fxPillar?.(e.x, e.y, 0xff9a44, 180, 260, 0.7)
          this.scene.hitSpark(e.x, e.y - e.artH * 0.5, crit, 4)
        }
        play('hit')
      }
    }
  }

  endUlt() {
    this.ultT = 0
    this.state = this.grounded ? 'idle' : 'fall'
    this.clearTint()
    this.scene.onUltEnd?.()
  }

  applySlow(ms) {
    if (this.dead || this.invuln > 0) return
    this.slowT = Math.max(this.slowT, ms)
    this.scene.floatText(this.x, this.y - 72, '迟缓', '#8fc8a8', 0.9)
  }

  applyPoison(ms, dps) {
    if (this.dead || this.invuln > 0) return
    this.poisonT = Math.max(this.poisonT, ms)
    this.poisonDps = Math.max(this.poisonDps, dps)
    this.scene.floatText(this.x, this.y - 72, '中毒', '#7fbf6a', 0.9)
  }

  // ---------------- 受伤 ----------------
  takeDamage(amount, { fromX = 0, knock = 160, root = 0 } = {}) {
    if (this.dead || this.invuln > 0) return

    // 护盾优先
    if (this.shield > 0) {
      const absorb = Math.min(this.shield, amount)
      this.shield -= absorb
      amount -= absorb
      this.scene.floatText(this.x, this.y - 60, `-${Math.round(absorb)}`, '#8fe0c0')
      if (amount <= 0) {
        this.invuln = 260
        return
      }
    }

    // 被动减伤 + 大招减伤
    let dr = 0
    const p = this.passive
    if (p.id === 'xueQiRuYuan' && this.hp / this.hpMax < p.threshold) dr += p.dr
    if (this.ultT > 0 && this.ultDef.dr) dr += this.ultDef.dr
    amount *= (1 - Math.min(0.75, dr))

    this.hp -= amount
    this.scene.floatText(this.x, this.y - 60, `-${Math.round(amount)}`, '#ff8a7a', 1.1)
    if (root > 0) {
      this.rootT = Math.max(this.rootT || 0, root)
      this.scene.floatText(this.x, this.y - 82, '缠绕', '#8ad67a', 0.95)
    }
    this.scene.damageVignette?.()
    play('hurt')
    this.comboCount = 0
    this.comboTimer = 0
    this.rage = Math.min(100, this.rage + COMBAT.rageWhenHurt)

    this.hitsTaken++
    this.hitDecay = 3000

    // 不动明王金身霸体或霸体技能期间：免疫硬直、不打断动作、不击退
    const hasArmor = (this.ultT > 0 && this.ultDef?.type === 'buff') ||
      (this.state === 'skill' && this.skill?.superArmor)
    if (hasArmor) {
      this.invuln = 260
      this.scene.floatText(this.x, this.y - 76, '明王霸体', '#ffd98a', 0.9)
    } else if (this.hitsTaken >= this.hitsCap) {
      this.breakFree(fromX)
    } else {
      this.invuln = 460
      this.hurtTimer = 190
      this.state = 'hurt'
      this.setVelocityX((this.x < fromX ? -1 : 1) * knock)
      this.setVelocityY(-180)
      this.scene.shake(160, 0.008)
      this.setTint(0xff9a8a)
      this.scene.time.delayedCall(120, () => { if (this.active && this.ultT <= 0) this.clearTint() })
    }

    if (this.hp <= 0) this.die()
  }

  // 受击条满：击退 + 短时间无敌 + 半透明，让玩家能脱出包围
  breakFree(fromX) {
    this.hitsTaken = 0
    this.hitDecay = 0
    this.invuln = 1300
    this.breakT = 1300
    this.hurtTimer = 0
    this.state = 'idle'
    const dir = this.x < (fromX ?? this.x) ? -1 : 1
    this.setVelocityX(dir * 300)
    this.setVelocityY(-260)
    this.scene.ring(this.x, this.y - 28, 1.8, 0x9fe0ff)
    this.scene.ring(this.x, this.y - 28, 1.1, 0xffffff)
    this.scene.floatText(this.x, this.y - 72, '脱身', '#9fe0ff', 1.1)
    this.scene.shake(140, 0.006)
    this.scene.cameras.main.flash(110, 180, 240, 255)
    this.setTint(0xa8e8ff)
    play('break_escape')
  }

  die() {
    this.skySwordFx?.clear()
    this.dead = true
    this.hp = 0
    this.state = 'dead'
    this.setVelocity(0, -220)
    this.angle = -70
    this.setTint(0x8a8a8a)
    play('defeat')
    this.scene.onPlayerDead?.()
  }

  drawSkySword() {
    const s = this.skill
    if (this.state !== 'skill' || s?.id !== 'tianjianzhui' || this.skillPhase === 'recover') {
      this.skySwordFx?.clear()
      return
    }

    const g = this.skySwordFx ??= this.scene.add.graphics().setDepth(27)
    g.clear()
    if (this.skillPhase === 'startup') {
      const charge = Phaser.Math.Clamp(this.skillTimer / s.startup, 0, 1)
      g.lineStyle(2, 0x70cfff, charge * 0.7)
      g.strokeEllipse(this.x, this.y - 2, 47 + charge * 35, 13 + charge * 5)
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3 + charge * 4
        const px = this.x + Math.cos(angle) * (32 - charge * 15)
        const py = this.y - 14 - charge * 57 + Math.sin(angle) * 7
        g.fillStyle(i % 2 ? 0x6ccfff : 0xc1f4ff, charge * 0.75)
        g.fillCircle(px, py, 1.5 + charge)
      }
      return
    }

    const progress = Phaser.Math.Clamp(this.skillTimer / s.dropTime, 0, 1)
    const tipY = this.skySwordY - (1 - progress * progress) * 630
    const x = this.novaX
    const y = this.skySwordY - 2
    const fade = Phaser.Math.Clamp((this.skillTimer - s.dropTime) / (s.active - s.dropTime), 0, 1)
    const alpha = 1 - fade
    const shoulder = tipY - 222

    // Ground mark narrows into the point of contact while the blade is still overhead.
    if (!this.skySwordLanded) {
      g.lineStyle(2, 0x70ccff, 0.35 + progress * 0.5)
      g.strokeEllipse(x, y, 186 - progress * 58, 29 - progress * 8)
      g.strokeEllipse(x, y, 68 - progress * 35, 12)
      g.lineBetween(x - 104, y, x - 78, y)
      g.lineBetween(x + 78, y, x + 104, y)
    }

    for (let i = -2; i <= 2; i++) {
      const streakX = x + i * 24
      g.lineStyle(i === 0 ? 7 : 2, i % 2 ? 0x9eeaff : 0x398af4, alpha * (0.2 + progress * 0.35))
      g.lineBetween(streakX, shoulder - 80 - Math.abs(i) * 17, streakX, tipY - 45 - Math.abs(i) * 18)
    }

    g.lineStyle(15, 0x347ff5, alpha * 0.23)
    g.lineBetween(x, shoulder - 18, x, tipY - 10)
    const blade = [{ x: x - 23, y: shoulder }, { x: x + 23, y: shoulder },
      { x: x + 18, y: tipY - 45 }, { x, y: tipY }, { x: x - 18, y: tipY - 45 }]
    g.fillStyle(0x1e5ebd, alpha)
    g.fillPoints(blade, true)
    g.fillStyle(0x75cbff, alpha)
    g.fillPoints([{ x, y: shoulder + 10 }, { x: x + 23, y: shoulder },
      { x: x + 18, y: tipY - 45 }, { x, y: tipY }], true)
    g.lineStyle(2, 0xc6f6ff, alpha)
    g.strokePoints(blade, true)
    g.lineBetween(x, shoulder + 15, x, tipY - 15)

    g.fillStyle(0x244b8f, alpha)
    g.fillRoundedRect(x - 8, shoulder - 59, 16, 47, 4)
    g.fillStyle(0x5aa9eb, alpha)
    g.fillPoints([{ x: x - 46, y: shoulder - 28 }, { x, y: shoulder - 15 },
      { x: x + 46, y: shoulder - 28 }, { x: x + 34, y: shoulder - 9 },
      { x, y: shoulder + 5 }, { x: x - 34, y: shoulder - 9 }], true)
    g.fillStyle(0xe7fcff, alpha)
    g.fillCircle(x, shoulder - 59, 7)
    g.fillTriangle(x - 7, shoulder - 11, x + 7, shoulder - 11, x, shoulder + 3)
  }

  // ---------------- 表现 ----------------
  updateVisual(dt) {
    this.setFlipX(this.facing < 0)

    // 影子：贴合当前脚下支撑面（地面或平台）
    if (this.shadow) {
      const floorY = this.grounded ? this.y : GROUND_Y
      const gap = Phaser.Math.Clamp((floorY - this.y) / 140, 0, 1)
      this.shadow.setPosition(this.x, floorY + 2)
      this.shadow.setScale(1 - gap * 0.45, 1 - gap * 0.3)
      this.shadow.setAlpha(0.5 * (1 - gap * 0.7))
    }

    // 真实多姿态纹理切换（同步物理偏移防帧宽变化引起抖动闪烁，使用 coyote 容错防地面微跳闪切空中帧）
    const baseTex = this.scene.textures.exists(this.clsDef.tex) ? this.clsDef.tex : 'player'
    let wantTex = baseTex
    const onGroundVisual = this.grounded || this.coyote > 30
    if ((this.state === 'attack' && this.atkPhase !== 'startup') ||
      (this.state === 'skill' && this.skillPhase === 'active') ||
      this.state === 'ult') {
      wantTex = `${baseTex}_atk`
    } else if (!onGroundVisual && (this.state === 'jump' || this.state === 'fall')) {
      wantTex = `${baseTex}_jump`
    } else if (this.state === 'run' || (onGroundVisual && Math.abs(this.body.velocity.x) > 35 && this.state === 'idle')) {
      const frame = Math.floor(this.animT / 170) % 2 === 0 ? 'run1' : 'run2'
      wantTex = `${baseTex}_${frame}`
    }
    let frame
    if (this.state === 'skill' && this.skill?.id === 'tianjianzhui' &&
      this.scene.textures.exists('jianxiu_tianjianzhui')) {
      wantTex = 'jianxiu_tianjianzhui'
      for (const [time, pose] of SKY_SWORD_POSES[this.skillPhase]) {
        if (time > this.skillTimer) break
        frame = pose
      }
    }
    const finalTex = this.scene.textures.exists(wantTex) ? wantTex : baseTex
    const textureChanged = this.texture?.key !== finalTex
    if (textureChanged || (frame !== undefined && this.frame.name !== frame)) {
      this.setTexture(finalTex, frame)
      // 必须用未缩放的 sourceWidth / sourceHeight 重算 offset，避免碰撞体下移导致角色浮空！
      if (textureChanged && this.body) {
        const bw = this.body.sourceWidth || this.body.width
        const bh = this.body.sourceHeight || this.body.height
        this.body.setOffset(Math.round((this.width - bw) / 2), this.height - bh)
      }
    }

    // 轻微呼吸与落地弹性（不再左右晃动抽搐）
    let sx = 1, sy = 1, rot = 0
    if (this.state === 'idle') {
      const t = this.animT / 460
      sy = 1 + Math.sin(t) * 0.015
    } else if (this.state === 'attack' && this.atkPhase === 'startup') {
      rot = -0.06 * this.facing
      sx = 0.96; sy = 1.03
    } else if (this.state === 'hurt') {
      rot = -0.2 * this.facing
    }

    if (this.landSquash > 0) { sy *= 1 - this.landSquash * 0.1; sx *= 1 + this.landSquash * 0.08 }

    this.setScale(sx / ART, sy / ART)
    this.setRotation(rot)
    this.drawSkySword()

    // 护盾光环
    if (this.shield > 0) {
      if (!this.shieldFx) {
        this.shieldFx = this.scene.add.image(this.x, this.y - 28, 'fx_shield')
          .setDepth(19).setScale(0.95).setAlpha(0.9).setBlendMode(Phaser.BlendModes.ADD)
      }
      this.shieldFx.setPosition(this.x, this.y - 28)
      this.shieldFx.setAlpha(0.5 + Math.sin(this.animT / 120) * 0.22)
      this.shieldFx.setScale(0.95 + Math.sin(this.animT / 200) * 0.04)
    } else if (this.shieldFx) {
      this.shieldFx.destroy()
      this.shieldFx = null
    }

    // 体修「不动明王」大招旋转法轮背环
    if (this.ultT > 0 && this.ultDef.type === 'buff') {
      if (!this.ultAura) {
        const tex = this.scene.textures.exists('fx_halo') ? 'fx_halo' : 'fx_rune'
        this.ultAura = this.scene.add.image(this.x, this.y - 34, tex)
          .setDepth(18).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd26a).setScale(0.72).setAlpha(0.72)
      }
      this.ultAura.setPosition(this.x, this.y - 34)
      this.ultAura.setRotation(this.animT / 520)
      this.ultAura.setAlpha(0.58 + Math.sin(this.animT / 140) * 0.16)
    } else if (this.ultAura) {
      this.ultAura.destroy()
      this.ultAura = null
    }

    // 透明无敌（受击条满后）与普通无敌闪烁
    if (this.breakT > 0) {
      this.setAlpha(0.4 + Math.sin(this.animT / 80) * 0.08)
    } else {
      this.setAlpha(this.invuln > 0 && Math.floor(this.animT / 60) % 2 === 0 ? 0.55 : 1)
    }
  }
}
