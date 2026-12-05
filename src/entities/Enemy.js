// 敌人：七种小怪 + 三种 Boss，共用一个状态机
// kind: chaser / charger / ranged / tank / blinker / boss

import Phaser from 'phaser'
import { COMBAT, AFFIXES, ART } from '../data/gameData.js'
import { play } from '../core/audio.js'

const KIND_DEFAULTS = {
  chaser: { think: 260 },
  charger: { think: 400 },
  ranged: { think: 300 },
  tank: { think: 600 },
  blinker: { think: 200 },
  boss: { think: 300 }
}

export default class Enemy extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, data, opts = {}) {
    super(scene, x, y, data.id)
    scene.add.existing(this)
    scene.physics.add.existing(this)

    this.info = data
    this.kind = data.kind
    this.isBoss = data.kind === 'boss'

    this.setOrigin(0.5, 1)
    this.setDepth(this.isBoss ? 18 : 16)
    // @2x 素材，显示缩一半
    this.setScale(1 / ART)

    // 影子宽度跟着贴图实际宽度走（Boss 用 data.w 会放大成一坨黑块）
    const shadowW = Math.max(16, this.displayWidth * (this.isBoss ? 0.72 : 0.66))
    this.shadow = scene.add.image(x, y, 'shadow')
      .setDepth(5)
      .setAlpha(0.42)
      .setScale(shadowW / 44, 1)

    const bw = Math.round(this.width * 0.64)
    const bh = Math.round(this.height * 0.86)
    this.body.setSize(bw, bh)
    this.body.setOffset(Math.round((this.width - bw) / 2), this.height - bh)
    this.body.setMaxVelocity(900, 1100)
    // 头顶位置（血条与飘字用），跟随贴图实际世界高度
    this.artH = this.height / ART

    // 数值
    const scale = opts.scale || 1
    this.hpMax = Math.round(data.hp * scale)
    this.hp = this.hpMax
    this.atk = data.atk * (opts.atkScale || 1)
    this.def = data.def * (opts.defScale || 1)
    this.speed = data.speed

    this.affix = opts.affix ? AFFIXES[opts.affix] : null
    if (this.affix) {
      if (this.affix.atk) this.atk *= this.affix.atk
      if (this.affix.def) this.def *= this.affix.def
      if (this.affix.speed) this.speed *= this.affix.speed
      this.hpMax = Math.round(this.hpMax * 1.35)
      this.hp = this.hpMax
      this.elite = true
    }

    this.alive = true
    this.state = 'idle'
    this.timer = 0
    this.thinkT = 0
    this.cdT = Phaser.Math.Between(700, 1300) // 出生后先给玩家一点反应时间
    this.facing = -1
    this.invuln = 0
    this.hurtT = 0
    this.animT = 0
    this.cur = null
    this.phase = 0
    this.enraged = false
    this.buffT = 0
    this.blinkT = data.blinkCd || 5000
    this.shieldT = 0
    this.shieldVal = 0
    this.isSplitChild = !!opts.splitChild
    this.isMirage = !!opts.mirage
    if (this.isSplitChild) {
      this.setScale((1 / ART) * 0.78)
      this.artH = (this.height / ART) * 0.78
    }
    if (this.isMirage) {
      this.hpMax = Math.max(120, Math.round(this.hpMax * 0.12))
      this.hp = this.hpMax
      this.setAlpha(0.55)
      this.setTint(0xff99cc)
    }
    if (data.flying) {
      this.body.setAllowGravity(false)
      this.hoverY = data.hoverY || 170
      this.y = this.hoverY
    }
    // 统一受击保护值条（0 ~ 100，满 100 触发 3 秒无敌脱离；3 秒未受击平滑回落）
    this.poise = 0
    this.poiseCap = 100
    this.hitDecay = 0

    // 精英视觉
    if (this.elite) {
      this.setTint(0xffb4a0)
      this.eliteMark = scene.add.text(x, y - data.h - 10, this.affix.name, {
        fontFamily: '"Songti SC", serif', fontSize: '9px', color: '#ffb4a0'
      }).setOrigin(0.5).setDepth(26)
    }

    // 血条（Boss 用大血条，杂兵用小血条）
    if (this.isBoss) {
      this.setDepth(18)
    } else {
      this.hpBar = scene.add.graphics().setDepth(26)
      this.hpBarW = Math.min(48, data.w)
    }
  }

  get grounded() {
    return this.body.blocked.down || this.body.touching.down
  }

  get hitsTaken() {
    return Math.round(this.poise || 0)
  }

  get hitsCap() {
    return this.poiseCap || 100
  }

  // ---------------- 主循环 ----------------
  update(dt, player) {
    if (!this.alive) return
    this.animT += dt

    // 不许离开当前战斗段：防穿墙、防被击飞出界后"消失"
    const act = this.scene.locked?.arena
    if (act) {
      const left = act.x + 26
      const right = act.x + act.width - 26
      if (this.x < left) {
        this.body.reset(left, this.y)
      } else if (this.x > right) {
        this.body.reset(right, this.y)
      }
    }

    // 长时间在屏幕外就拉回玩家附近，避免"最后一只怪不知道跑哪去了"
    if (!this.isBoss && player && !player.dead) {
      const view = this.scene.cameras.main.worldView
      if (this.x < view.x - 60 || this.x > view.right + 60) {
        this.offT = (this.offT || 0) + dt
        if (this.offT > 2400) {
          this.offT = 0
          this.repositionToPlayer(player)
        }
      } else {
        this.offT = 0
      }
    }
    this.invuln = Math.max(0, this.invuln - dt)
    const isBanditBloodRage = this.info.id === 'bandit_lord' && this.enraged
    const cdRate = (isBanditBloodRage ? 1.85 : (this.enraged ? 1.25 : 1)) / (this.affix?.cd || 1)
    this.cdT = Math.max(0, this.cdT - dt * cdRate)
    if (this.moveCd) {
      for (const k in this.moveCd) {
        if (this.moveCd[k] > 0) this.moveCd[k] = Math.max(0, this.moveCd[k] - dt * cdRate)
      }
    }
    this.blinkT = Math.max(0, this.blinkT - dt)
    // 3 秒未受击后保护值平滑回落
    if (this.hitDecay > 0) {
      this.hitDecay -= dt
    } else if (this.poise > 0) {
      this.poise = Math.max(0, this.poise - (dt / 1000) * 38)
    }
    // 鬼面藤隐身效果：非攻击期间半透明，出招时现形
    if (this.info.stealth && !this.isMirage) {
      const wantAlpha = (this.state === 'windup' || this.state === 'active' || this.hurtT > 0) ? 1 : 0.25
      this.setAlpha(Phaser.Math.Linear(this.alpha, wantAlpha, 0.12))
    }
    if (this.buffT > 0) this.buffT -= dt
    if (this.shieldT > 0) {
      this.shieldT -= dt
      if (this.shieldT <= 0) this.shieldVal = 0
    }

    this.drawHpBar()

    if (this.hurtT > 0) {
      this.hurtT -= dt
      if (this.grounded) this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.16))
      this.updateVisual(dt)
      return
    }
    if (!player || player.dead) {
      this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.2))
      this.updateVisual(dt)
      return
    }

    if (this.state === 'windup' || this.state === 'active' || this.state === 'recover') {
      this.tickAttack(dt, player)
      this.updateVisual(dt)
      return
    }

    // 移动朝向
    const dx = player.x - this.x
    this.facing = dx >= 0 ? 1 : -1
    const dist = Math.abs(dx)

    if (this.kind === 'boss') this.bossThink(dt, player, dist)
    else this.normalThink(dt, player, dist, dx)

    this.updateVisual(dt)
  }

  normalThink(dt, player, dist, dx) {
    const a = this.info.attack

    // 固定型（藤蔓精 / 枯木妖）：不移动，进入范围即抽打缠绕
    if (this.info.immobile) {
      this.setVelocityX(0)
      if (dist <= a.range && this.cdT <= 0) this.startAttack(a, player)
      return
    }

    // 飞行型（蝠妖）：悬停空中追踪，进入俯冲范围发起不可打断俯冲
    if (this.info.flying) {
      const targetY = (this.hoverY || 170) + Math.sin(this.animT / 320) * 14
      this.setVelocityY(Phaser.Math.Clamp((targetY - this.y) * 4, -180, 180))
      if (dist > 140) this.setVelocityX(this.facing * this.speed)
      else this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.18))
      if (dist <= a.range && this.cdT <= 0) this.startAttack(a, player)
      return
    }

    // 剑侍 / 黑风术士：瞬移
    if (this.kind === 'blinker' && this.blinkT <= 0 && dist > 120) {
      this.blinkT = this.info.blinkCd
      this.scene.blink(this, player)
      this.scene.time.delayedCall(160, () => {
        if (!this.alive) return
        this.startAttack(a, player)
      })
      return
    }

    // 远程 / 召唤型：保持距离
    if (this.kind === 'ranged' || this.kind === 'summoner') {
      const keep = this.info.keepDist || 240
      if (dist < keep - 40) {
        this.setVelocityX(-this.facing * this.speed)
      } else if (dist > a.range * 0.85) {
        this.setVelocityX(this.facing * this.speed)
      } else {
        this.setVelocityX(0)
        if (this.cdT <= 0) { this.startAttack(a, player); return }
      }
      if (this.cdT <= 0 && dist < a.range) this.startAttack(a, player)
      return
    }

    // 冲锋型：远处蓄力冲撞
    if (this.kind === 'charger') {
      if (dist < a.range && this.cdT <= 0 && this.grounded) {
        this.startAttack(a, player)
        return
      }
    }

    // 通用接近
    if (dist > (a.range || 70) * 0.85) {
      this.setVelocityX(this.facing * this.speed)
    } else {
      this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.3))
      if (this.cdT <= 0) this.startAttack(a, player)
    }
  }

  // ---------------- Boss ----------------
  bossThink(dt, player, dist) {
    const moves = this.info.moves
    if (this.cdT > 0) {
      // 追近或保持
      const mv = this.pendingMove
      const want = mv && mv.range && mv.range < 400 ? mv.range * 0.6 : 120
      if (dist > want) this.setVelocityX(this.facing * this.speed * (this.enraged ? 1.2 : 1))
      else this.setVelocityX(Phaser.Math.Linear(this.body.velocity.x, 0, 0.25))
      return
    }

    // 选招：按阶段过滤可用招式，范围内优先
    if (!this.moveCd) this.moveCd = {}
    const usable = moves.filter((m) => {
      if (this.moveCd[m.id] > 0) return false
      if (this.info.id === 'mountain_keeper' && this.phase === 0 && (m.id === 'leap' || m.id === 'wind')) return false
      if (this.info.id === 'valley_lord' && this.phase === 0 && (m.id === 'tri_clone' || m.id === 'sky_fire')) return false
      if (this.info.id === 'valley_lord' && this.phase === 1 && m.id === 'sky_fire') return false
      if (this.info.id === 'bandit_lord' && this.phase === 0 && m.id === 'call_bandits') return false
      return m.range >= dist || m.range > 900
    })
    if (!usable.length) {
      this.setVelocityX(this.facing * this.speed * (this.enraged ? 1.15 : 0.85))
      return
    }
    // 优先近战招，适当穿插远程/跃斩
    usable.sort((a, b) => a.range - b.range)
    const pick = usable.length > 1 && Math.random() < 0.28 ? usable[1] : usable[0]
    this.startAttack(pick, player)
  }

  // ---------------- 攻击 ----------------
  startAttack(move, player) {
    // 抢出手权：没抢到的先绕圈等，避免全堆上来群殴
    if (!this.isBoss && !this.scene.requestAttackSlot(this)) {
      this.cdT = 350
      this.setVelocityX(0)
      return
    }
    this.cur = move
    this.state = 'windup'
    this.timer = 0
    this.cdT = move.cd || 1000
    if (!this.moveCd) this.moveCd = {}
    if (move.id) this.moveCd[move.id] = move.cd || 1000
    this.setVelocityX(0)
    this.hitDone = false
    this.hitCount = 0
    this.hitStepT = 0

    // 预警：地面危险区，随起手时间逐渐填满
    this.setTint(0xff8a6a)
    this.telegraphFx = this.scene.makeTelegraph(this, move)
    this.telegraphMove = move

    if (move.leap && player) {
      this.setVelocityY(-620)
      const dur = Math.max(0.25, (move.startup || 600) / 1000)
      this.leapVx = Phaser.Math.Clamp((player.x - this.x) / dur, -340, 340)
    } else {
      this.leapVx = 0
    }

    if (move.dive && player) {
      const dx = player.x - this.x
      const dy = (player.y - 24) - this.y
      const len = Math.max(1, Math.hypot(dx, dy))
      this.diveVx = (dx / len) * 440
      this.diveVy = (dy / len) * 440
    } else {
      this.diveVx = 0
      this.diveVy = 0
    }

    if (move.burrow) {
      this.setAlpha(0.22)
      this.scene.dust(this.x, 300, 10)
    }
    if (move.skyFire) {
      const act = this.scene.locked?.arena || { x: this.x - 240, width: 480 }
      this.safeZoneX = Phaser.Math.Clamp(act.x + Phaser.Math.Between(110, Math.max(120, act.width - 110)), act.x + 80, act.x + act.width - 80)
      this.scene.showSafeZone?.(this.safeZoneX, move.startup || 1200)
      this.scene.floatText(this.x, this.y - this.artH - 22, '落霞天火 · 快进光幕安全区！', '#ffd86b', 1.1)
    }
    if (move.healPct) {
      this.scene.floatText(this.x, this.y - this.artH - 18, '光合回复（攻击可打断）', '#7ae8a8', 1.05)
    }
  }

  tickAttack(dt, player) {
    const m = this.cur
    this.timer += dt

    if (this.state === 'windup') {
      if (m.leap && this.leapVx) this.setVelocityX(this.leapVx)
      const p = Phaser.Math.Clamp(this.timer / m.startup, 0, 1)
      if (this.telegraphFx) this.scene.updateTelegraph(this.telegraphFx, this, m, p)
      if (Math.floor(this.timer / 90) % 2 === 0) this.setTint(0xff9a7a)
      else this.setTint(0xffffff)

      if (this.timer >= m.startup) {
        this.state = 'active'
        this.timer = 0
        this.clearTint()
        this.killTelegraph()
        this.onAttackActive(m, player)
      }
    } else if (this.state === 'active') {
      if (m.dash) this.setVelocityX(this.facing * m.dash * (this.enraged ? 1.15 : 1))
      if (m.dive) {
        this.setVelocity(this.diveVx, this.diveVy)
        if (this.y >= 286) this.setVelocityY(0)
      }
      if (m.leap && this.grounded) {
        this.setVelocityX(0)
      }
      // 多段攻击（如三连扑、剑侍三连斩）
      const totalHits = m.hits || 1
      if (totalHits > 1) {
        const stepMs = Math.max(45, m.active / totalHits)
        this.hitStepT += dt
        if (this.hitStepT >= stepMs && this.hitCount < totalHits - 1) {
          this.hitStepT -= stepMs
          this.hitCount++
          this.hitDone = false
          if (!m.dash) this.setVelocityX(this.facing * 120)
        }
      }
      this.checkHitPlayer(m, player)
      if (this.timer >= m.active) {
        this.state = 'recover'
        this.timer = 0
        this.setVelocityX(m.dash ? this.body.velocity.x * 0.2 : 0)
      }
    } else if (this.state === 'recover') {
      if (this.timer >= m.recover) {
        this.state = 'idle'
        this.cur = null
        this.scene.releaseAttackSlot(this)
      }
    }
  }

  onAttackActive(m, player) {
    if (m.burrow) {
      this.setAlpha(1)
      if (player) {
        const act = this.scene.locked?.arena
        const tx = act ? Phaser.Math.Clamp(player.x, act.x + 40, act.x + act.width - 40) : player.x
        this.body.reset(tx, 300)
      }
      this.scene.quake?.(this.x, 300)
      this.scene.dust(this.x, 300, 14)
      play('quake')
    }
    if (m.projectile) {
      const n = m.fan || 1
      for (let i = 0; i < n; i++) {
        const spread = n === 1 ? 0 : (i - (n - 1) / 2) * 0.16
        this.scene.spawnProjectile({
          x: this.x + this.facing * 20,
          y: this.y - this.artH * 0.55,
          dir: this.facing,
          angle: spread,
          speed: m.projSpeed || 380,
          damage: this.atk * m.mult * (this.enraged ? 1.15 : 1),
          owner: 'enemy',
          homing: !!m.homing,
          slow: m.slow || 0,
          poison: !!m.poison,
          color: this.info.id === 'warlock' ? 0x7ab8ff : (this.info.id === 'spider' ? 0x7fd85a : 0xff8a3a)
        })
      }
      play('swing', false)
    }
    if (m.quake) {
      this.scene.ring(this.x, this.y, 2.2, 0xffc27a)
      this.scene.shake(200, 0.01)
      play('quake')
    }
    if (m.summon) {
      const aliveMobs = this.scene.enemies.filter((x) => x.alive && !x.isBoss).length
      if (aliveMobs < 6) {
        m.summon.forEach((id, i) => {
          const offset = (i % 2 === 0 ? -1 : 1) * (65 + Math.floor(i / 2) * 45)
          this.scene.summonEnemy(id, this.x + offset, 300)
        })
      }
      play('boss')
    }
    if (m.selfShield) {
      this.shieldVal = Math.round(this.hpMax * m.selfShield)
      this.shieldT = 7000
      this.scene.ring(this.x, this.y - 24, 1.3, 0xffb36b)
      this.scene.floatText(this.x, this.y - this.artH - 12, '灵盾', '#ffb36b', 0.9)
    }
    if (m.mirageCount) {
      const aliveMirages = this.scene.enemies.filter((x) => x.alive && x.isMirage).length
      if (aliveMirages < 2) {
        for (let i = 0; i < m.mirageCount; i++) {
          const ox = i === 0 ? -110 : 110
          const act = this.scene.locked?.arena
          const tx = act ? Phaser.Math.Clamp(this.x + ox, act.x + 50, act.x + act.width - 50) : this.x + ox
          const clone = new Enemy(this.scene, tx, 300, this.info, { mirage: true })
          this.scene.enemies.push(clone)
          this.scene.enemyGroup.add(clone)
          this.scene.ring(tx, 280, 1.4, 0xff88cc)
        }
        this.scene.floatText(this.x, this.y - this.artH - 16, '幻影分身（击中假身反伤）', '#ff99cc', 1)
      }
      play('boss')
    }
    if (m.venomPool && player) {
      this.scene.spawnVenomPool?.(player.x, 300, Math.max(8, Math.round(this.atk * 0.28)), 5200)
      play('skill')
    }
    if (m.skyFire && player) {
      const act = this.scene.locked?.arena || { x: this.x - 320, width: 640 }
      this.scene.shake(360, 0.014)
      for (let fx = act.x + 40; fx < act.x + act.width - 20; fx += 72) {
        if (Math.abs(fx - (this.safeZoneX || 0)) < 58) continue
        this.scene.fxPillar?.(fx, 300, 0xff5a2a, 240, 420, 1.0)
      }
      if (Math.abs(player.x - (this.safeZoneX || -9999)) > 58) {
        const dr = Math.min(COMBAT.defCap, player.stats.def / (player.stats.def + COMBAT.defConst))
        player.takeDamage(Math.round(this.atk * m.mult * (1 - dr)), { fromX: this.x, knock: 220 })
      } else {
        this.scene.floatText(player.x, player.y - 72, '避开天火！', '#7ae8a8', 1.05)
      }
      play('quake')
    }
    if (m.globalRoots && player) {
      const act = this.scene.locked?.arena || { x: this.x - 320, width: 640 }
      this.scene.shake(260, 0.01)
      for (let rx = act.x + 40; rx < act.x + act.width - 20; rx += 64) {
        this.scene.fxPillar?.(rx, 300, 0x58a852, 85, 320, 0.6)
      }
      if (player.y >= 262) {
        const dr = Math.min(COMBAT.defCap, player.stats.def / (player.stats.def + COMBAT.defConst))
        player.takeDamage(Math.round(this.atk * m.mult * (1 - dr)), { fromX: this.x, knock: 120, root: m.root || 1200 })
      }
      play('quake')
    }
    if (m.healPct && this.hp > 0) {
      const heal = Math.round(this.hpMax * m.healPct)
      this.hp = Math.min(this.hpMax, this.hp + heal)
      this.scene.floatText(this.x, this.y - this.artH - 16, `光合回复 +${heal}`, '#7ae8a8', 1.15)
      this.scene.ring(this.x, this.y - 30, 2.0, 0x7ae8a8)
      play('shield')
    }
    if (m.buff === 'iron') {
      this.buffT = m.dur
      this.setTint(0x9ab6c9)
      this.scene.floatText(this.x, this.y - this.artH - 12, '铁皮', '#9ab6c9')
    }
    if (m.dash || m.dive) play('swing', true)
  }

  checkHitPlayer(m, player) {
    if (this.hitDone || !m.mult) return
    const pb = player.getBounds()
    let hit = false

    if (m.dash || m.dive || (m.leap && !this.grounded)) {
      // 冲锋、俯冲与空中跃斩：必须等怪物实体真正撞到玩家才造成伤害
      const eb = this.getBounds()
      const pad = 6
      const rect = new Phaser.Geom.Rectangle(
        eb.x + (this.facing < 0 ? -pad : 0),
        eb.y + 4,
        eb.width + pad,
        Math.max(24, eb.height - 8)
      )
      hit = Phaser.Geom.Rectangle.Overlaps(rect, pb)
    } else if (m.quake || m.burrow) {
      // 震地 / 潜地破土：贴地冲击波，跳起可躲
      const rad = m.range > 900 ? 130 : Math.max(85, Math.min(165, m.range))
      hit = Math.abs(player.x - this.x) <= rad && player.y >= this.y - 48
    } else if (m.skyFire || m.globalRoots || m.venomPool) {
      return
    } else {
      const reach = m.range > 900 ? 110 : Math.min(168, Math.max(56, m.range))
      const h = Math.max(50, this.artH * 0.8)
      const rect = new Phaser.Geom.Rectangle(
        this.x + this.facing * (reach * 0.5) - reach / 2,
        this.y - h - 6,
        reach,
        h
      )
      hit = Phaser.Geom.Rectangle.Overlaps(rect, pb)
    }

    if (!hit) return
    this.hitDone = true

    let dmg = this.atk * m.mult * (this.enraged ? 1.18 : 1)
    const dr = Math.min(COMBAT.defCap, player.stats.def / (player.stats.def + COMBAT.defConst))
    dmg *= (1 - dr)
    const dealt = Math.round(dmg)
    player.takeDamage(dealt, { fromX: this.x, knock: m.knock || 180, root: m.root || 0 })
    if (m.slow && player.applySlow) player.applySlow(m.slow)
    if ((m.poison || this.affix?.poison) && player.applyPoison) {
      player.applyPoison(3000, Math.max(4, Math.round(this.atk * 0.22)))
    }
    if (this.affix?.lifesteal && this.hp < this.hpMax) {
      const heal = Math.max(1, Math.round(dealt * this.affix.lifesteal))
      this.hp = Math.min(this.hpMax, this.hp + heal)
      this.scene.floatText(this.x, this.y - this.artH - 4, `+${heal}`, '#7fbf6a', 0.85)
    }
    this.scene.shake(150, 0.007)
  }

  // 预警图形由主 Graphics + 头顶警示两块组成，一起销毁
  killTelegraph() {
    const fx = this.telegraphFx
    if (!fx) return
    if (fx._warn) fx._warn.destroy()
    fx.destroy()
    this.telegraphFx = null
  }

  // ---------------- 受伤 ----------------
  takeDamage(amount, opts = {}) {
    if (!this.alive) return
    if (this.invuln > 0) return
    let dmg = amount

    // 石傀正面减伤（攻击者站在石傀面朝的一侧即触发正面格挡，绕后破防）
    if (this.info.frontShield) {
      const facingAttack = (this.facing > 0 && opts.fromX > this.x) || (this.facing < 0 && opts.fromX < this.x)
      if (facingAttack) {
        dmg *= (1 - this.info.frontShield)
        this.scene.floatText(this.x, this.y - this.artH - 8, '格挡', '#9ab6c9', 0.9)
      }
    }
    // 铁皮 buff
    if (this.buffT > 0) dmg *= 0.7
    // 护盾词条
    if (this.affix?.shield && this.shieldVal <= 0 && this.shieldT <= 0) {
      this.shieldVal = this.hpMax * this.affix.shield
      this.shieldT = 8000
    }
    if (this.shieldVal > 0) {
      const a = Math.min(this.shieldVal, dmg)
      this.shieldVal -= a
      dmg -= a
    }

    dmg = Math.max(1, Math.round(dmg))
    this.hp -= dmg

    // 幻影假身反伤（赤尾狐王 / 落霞谷主分身）
    if (this.isMirage && this.scene.player && !this.scene.player.dead) {
      const back = Math.max(8, Math.round(dmg * 0.32))
      this.scene.player.takeDamage(back, { fromX: this.x, knock: 90 })
      this.scene.floatText(this.x, this.y - this.artH - 12, '假身反伤！', '#ff88cc', 1)
    }

    // 统一 0~100 受击保护值条：按招式 poise 累加（绝技 poise=0 不涨保护值），满 100 触发 3 秒脱离
    const addPoise = opts.poise !== undefined ? opts.poise : 8
    if (addPoise > 0) {
      this.poise = Math.min(this.poiseCap, (this.poise || 0) + addPoise)
      this.hitDecay = 3000
    }
    const triggeredBreak = this.poise >= this.poiseCap && this.hp > 0

    this.scene.floatText(
      this.x + Phaser.Math.Between(-8, 8),
      this.y - this.artH * 0.8,
      String(dmg),
      opts.crit ? '#ffd45e' : '#ffffff',
      opts.crit ? 1.32 : 1,
      opts.crit
    )
    this.scene.hitSpark(this.x, this.y - this.artH * 0.55, opts.crit)
    this.scene.hitStop(opts.stop || 45)

    // 霸体判定：仅带 superArmor 的 Boss 大招或蝠妖俯冲不可被打断；
    // 石傀/寨匪正面举盾仅提供减伤，不再免除受击僵直，确保玩家攻击能正常打断并产生僵直！
    const inMove = this.state === 'windup' || this.state === 'active'
    const hasSuperArmor = inMove && !!this.cur?.superArmor

    if (triggeredBreak) {
      this.breakAway()
    } else if (hasSuperArmor) {
      // 霸体期间不打断出招、不击退，仅限频提示霸体
      if (!this._armorTipAt || this.animT - this._armorTipAt > 650) {
        this._armorTipAt = this.animT
        this.scene.floatText(this.x, this.y - this.artH - 14, '霸体', '#d98aff', 0.92)
      }
    } else {
      // 真正打断怪物起手/出招并进入清晰可见的受击僵直
      if (inMove || this.state === 'recover') {
        this.killTelegraph()
        this.cur = null
        this.scene.releaseAttackSlot?.(this)
      }
      this.state = 'hurt'
      this.cdT = Math.max(this.cdT, 280)
      if (!this.isBoss || opts.launch) {
        this.setVelocityX((opts.fromX > this.x ? -1 : 1) * (opts.knock || 95))
        if (opts.launch) this.setVelocityY(-opts.launch)
        this.hurtT = Math.max(this.hurtT, opts.launch ? 400 : 320)
      } else {
        this.hurtT = Math.max(this.hurtT, 220)
        this.setVelocityX((opts.fromX > this.x ? -1 : 1) * (opts.knock || 40) * 0.35)
      }
    }

    this.setTintFill(0xffffff)
    this.scene.time.delayedCall(60, () => {
      if (!this.active) return
      this.clearTint()
      if (this.elite) this.setTint(0xffb4a0)
      if (this.enraged) this.setTint(0xffb0b0)
    })

    // 荆棘反伤
    if (this.affix?.thorn) {
      const back = dmg * this.affix.reflect
      this.scene.player?.takeDamage(Math.round(back), { fromX: this.x, knock: 40 })
    }

    // Boss 狂暴 / 多阶段切换
    if (this.isBoss && this.hp > 0) {
      const pct = this.hp / this.hpMax
      if (this.info.enrageAt && !this.enraged && pct <= this.info.enrageAt) {
        this.enterEnrage()
      }
      if (this.info.phases) {
        while (this.phase < this.info.phases.length && pct <= this.info.phases[this.phase]) {
          this.phase++
          this.cdT = 0
          this.moveCd = {}
          this.scene.onBossPhase?.(this, this.phase)
          if (this.phase >= this.info.phases.length && !this.enraged) {
            this.enterEnrage()
          }
        }
      }
    }

    if (this.hp <= 0) this.die(opts)
  }

  enterEnrage() {
    this.enraged = true
    this.setTint(0xff9b9b)
    this.scene.onBossEnrage?.(this)
  }

  // 离屏太久：回到玩家视野内（带落点预警）
  repositionToPlayer(player) {
    const act = this.scene.locked?.arena
    const dir = this.x < player.x ? -1 : 1
    let nx = player.x + dir * 150
    if (act) {
      nx = Phaser.Math.Clamp(nx, act.x + 40, act.x + act.width - 40)
    }
    this.scene.dust(this.x, this.y, 8)
    this.body.reset(nx, this.y)
    this.setVelocity(0, 0)
    this.scene.dust(nx, this.y, 10)
    this.scene.floatText(nx, this.y - this.artH - 6, '妖气', '#c9a227', 0.9)
    this.scene.ring(nx, this.y - 10, 0.9, 0xc9a227)
    this.offT = 0
  }

  // 受击条满：3 秒无敌受击保护 + 半透明 + 后跳拉开，逼玩家拉扯走位
  breakAway() {
    const protMs = 3000
    this.poise = 0
    this.hitDecay = 0
    this.invuln = protMs
    this.hurtT = 0
    this.state = 'idle'
    this.cur = null
    this.killTelegraph()
    this.scene.releaseAttackSlot?.(this)
    this.setVelocityX((this.facing > 0 ? -1 : 1) * (this.isBoss ? 260 : 220))
    if (!this.isBoss) this.setVelocityY(-200)
    this.setAlpha(0.42)
    this.scene.ring(this.x, this.y - this.artH * 0.5, 1.4, 0xffe0a0)
    this.scene.floatText(this.x, this.y - this.artH - 8, '受击保护 3s', '#ffe0a0', 0.95)
    this.scene.time.delayedCall(protMs, () => {
      if (this.active) this.setAlpha(1)
    })
  }

  die() {
    this.alive = false
    this.state = 'dead'
    this.body.enable = false
    this.scene.releaseAttackSlot?.(this)
    if (this.hpBar) this.hpBar.destroy()
    if (this.eliteMark) this.eliteMark.destroy()
    this.killTelegraph()

    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      angle: this.facing > 0 ? -60 : 60,
      y: this.y - 6,
      duration: this.isBoss ? 700 : 320,
      ease: 'Quad.easeOut',
      onComplete: () => this.destroy()
    })
    this.scene.hitSpark(this.x, this.y - this.artH * 0.5, true)
    if (this.shadow) {
      this.scene.tweens.add({ targets: this.shadow, alpha: 0, duration: 320 })
    }
    this.scene.onEnemyDead?.(this)

    // 分裂词条或落霞石灵死亡分裂：死亡时在左右分裂两只子体
    if ((this.affix?.split || this.info.splitOnDeath) && !this.isSplitChild && !this.isBoss && !this.isMirage) {
      for (const side of [-1, 1]) {
        const child = this.scene.summonEnemy(this.info.id, this.x + side * 28, this.y, {
          scale: 0.45, atkScale: 0.75, defScale: 0.8, splitChild: true
        })
        if (child) child.setVelocityX(side * 120)
      }
    }
  }

  // ---------------- 表现 ----------------
  updateVisual(dt) {
    this.setFlipX(this.facing < 0)

    // T0.3：如已注册 2×2 动作帧（${id}_f0..f3），按状态机驱动切换；否则兜底单图
    const baseKey = this.info.id
    const hasAnim = this.scene.textures?.exists?.(`${baseKey}_f0`)
    if (hasAnim) {
      let frameIdx = 0
      if (this.state === 'active') frameIdx = 3
      else if (this.state === 'windup') frameIdx = this.isBoss ? 3 : 1
      else if (this.hurtT > 0) frameIdx = 0
      else if (Math.abs(this.body.velocity.x) > 20) frameIdx = Math.floor(this.animT / 150) % 2 === 0 ? 1 : 2
      const wantKey = `${baseKey}_f${frameIdx}`
      if (this.texture.key !== wantKey && this.scene.textures.exists(wantKey)) {
        this.setTexture(wantKey)
        if (this.body) {
          const bw = this.body.sourceWidth || this.body.width
          const bh = this.body.sourceHeight || this.body.height
          this.body.setOffset(Math.round((this.width - bw) / 2), this.height - bh)
        }
      }
    }

    const baseScale = (this.isSplitChild ? 0.78 : 1) / ART
    let sx = 1, sy = 1, rot = 0
    if (this.hurtT > 0) {
      // 受击僵直后仰微颤
      sx = 0.94; sy = 1.05
      rot = -0.14 * this.facing + Math.sin(this.animT / 22) * 0.04
    } else if (this.state === 'windup') {
      // Boss 明显蓄力后仰/下蹲前摇，便于不依赖地面红框读招
      if (this.isBoss) {
        sy = 0.90; sx = 1.12
        rot = -0.15 * this.facing
      } else {
        sy = 1.08; sx = 0.92
        rot = -0.12 * this.facing
      }
    } else if (this.state === 'active') {
      sy = 0.92; sx = 1.14
      rot = 0.16 * this.facing
    } else if (this.state === 'recover') {
      sy = 1.02
    } else if (Math.abs(this.body.velocity.x) > 20) {
      const t = this.animT / 110
      sy = 1 + Math.sin(t) * (hasAnim ? 0.02 : 0.035)
      rot = Math.sin(t) * (hasAnim ? 0.015 : 0.03) * this.facing
    } else {
      sy = 1 + Math.sin(this.animT / 380) * 0.02
    }
    this.setScale(sx * baseScale, sy * baseScale)
    this.setRotation(rot)

    if (this.shadow) {
      const gap = Phaser.Math.Clamp((300 - this.y) / 160, 0, 1)
      this.shadow.setPosition(this.x, 302)
      this.shadow.setAlpha(0.4 * (1 - gap * 0.75))
    }

    if (this.eliteMark) this.eliteMark.setPosition(this.x, this.y - this.artH - 10)
    if (!this.isBoss) this.drawHpBar()
  }

  drawHpBar() {
    if (this.isBoss || !this.hpBar) return
    const w = this.hpBarW
    const x = this.x - w / 2
    const y = this.y - this.artH - 7
    this.hpBar.clear()

    const showHp = this.hp > 0 && this.hp < this.hpMax
    const showGauge = (this.poise || 0) > 0 && this.hp > 0
    if (!showHp && !showGauge) return

    if (showHp) {
      this.hpBar.fillStyle(0x000000, 0.55)
      this.hpBar.fillRect(x, y, w, 3)
      const pct = Phaser.Math.Clamp(this.hp / this.hpMax, 0, 1)
      this.hpBar.fillStyle(this.elite ? 0xffb4a0 : 0xd05a4a, 1)
      this.hpBar.fillRect(x, y, w * pct, 3)
    }

    // 0~100 连续受击保护值条：金黄色填满 100 即触发 3 秒脱离
    if (showGauge) {
      const gy = y + 4
      const pct = Phaser.Math.Clamp((this.poise || 0) / (this.poiseCap || 100), 0, 1)
      this.hpBar.fillStyle(0x000000, 0.65)
      this.hpBar.fillRect(x, gy, w, 2.5)
      this.hpBar.fillStyle(pct >= 0.8 ? 0xff9248 : 0xffd45e, 1)
      this.hpBar.fillRect(x, gy, w * pct, 2.5)
    }
  }

  destroy(fromScene) {
    if (this.hpBar) this.hpBar.destroy()
    if (this.eliteMark) this.eliteMark.destroy()
    this.killTelegraph()
    if (this.shadow) this.shadow.destroy()
    super.destroy(fromScene)
  }
}
