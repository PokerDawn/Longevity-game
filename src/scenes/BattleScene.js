// 战斗场景：分段关卡、锁屏刷怪、体修操作、HUD、斩杀、结算

import Phaser from 'phaser'
import Player from '../entities/Player.js'
import Enemy from '../entities/Enemy.js'
import {
  VIEW_W, VIEW_H, GROUND_Y, COMBAT, CLASSES, LEVELS, ZOOM, RENDER_W, RENDER_H, scrX, scrY, PHYS,
  ENEMIES, BOSSES, statsAt, expNeed, QUALITY, makeItem, itemPower
} from '../data/gameData.js'
import { loadSave, saveGame, currentUser, addMaterial } from '../core/save.js'
import { play, startBgm, setMuted, isMuted } from '../core/audio.js'
import { showResult, showDefeat, showPauseMenu, toast, clearOverlay } from '../ui/screens.js'
import { showBag, showSkills, showFabao, closePanels } from '../ui/panels.js'
import BattleHUD from '../ui/hud.js'

const FONT = '"Songti SC", "STSong", serif'

export default class BattleScene extends Phaser.Scene {
  constructor() {
    super('Battle')
  }

  init(data) {
    this.levelData = data.level
    this.fromMap = data.fromMap !== false
  }

  create() {
    const L = this.levelData
    clearOverlay()
    this.worldW = L.length
    this.freezeEnd = 0
    this._physPaused = false
    this.timeScaleFactor = 1
    this.enemies = []
    this.projectiles = []
    this.arenaCleared = {}
    this.locked = null
    this.bossSpawned = false
    this.finished = false
    this._leaving = false
    this.isPaused = false
    this.killCount = 0
    this.deathCount = 0
    this.earnedExp = 0
    this.earnedGold = 0
    this.startTime = this.time.now
    this.hurtFlash = 0

    this.physics.world.setBounds(14, -200, this.worldW - 28, VIEW_H + 200)
    this.cameras.main.setBounds(0, 0, this.worldW, VIEW_H)
    this.cameras.main.setBackgroundColor('#0a0d0c')

    this.buildBackground(L)
    this.solids = []
    this.buildGroundAndPlatforms(L)
    this.buildForeground()

    // 玩家
    const save = loadSave(currentUser())
    this.save = save
    const stats = statsAt(save.cls, save.level, save.equip, save.fabao)
    this.player = new Player(this, 90, GROUND_Y, stats, save.cls, save.skillLv, save.equip?.fabao || save.fabao)
    this.player.hp = stats.hp
    this.player.hpMax = stats.hpMax
    this.player.stats = stats

    this.enemyGroup = this.physics.add.group()
    this.physics.add.collider(this.player, this.solids, null, (player, solid) => {
      if (solid.isPlatform && player.dropThroughT > 0) return false
      return true
    }, this)
    this.physics.add.collider(this.enemyGroup, this.solids)
    this.physics.add.collider(this.enemyGroup, this.enemyGroup)
    // 移除 player 与 enemyGroup 的刚体推挤碰撞：避免怪物走路/冲锋把玩家硬挤飞，保留攻击判定击退

    // 同时出手的敌人上限：不清这个，怪会叠在一起把玩家连死
    this.attackSlots = new Set()
    this.maxAttackers = 2

    this.cameras.main.startFollow(this.player, true, 0.16, 0.16)
    this.cameras.main.setDeadzone(160, 120)
    this.cameras.main.setZoom(ZOOM)

    // K 跳（二段）· 空格 怒气技 · J 普攻 · ↑ 上挑 · U/I/O/L 技能
    this.keys = this.input.keyboard.addKeys({
      left: 'A', right: 'D', up: 'W', down: 'S',
      jump: 'K', atk: 'J', shift: 'SHIFT',
      s1: 'U', s2: 'I', s3: 'O', s4: 'L', s5: 'Q',
      ult: 'SPACE', fabao: 'H'
    })
    // 方向键也支持
    this.cursors = this.input.keyboard.createCursorKeys()

    // 事件级输入：轮询 JustDown 会漏掉"短于一帧"的点按（keyup 会清掉 justDown 标记），
    // 所以技能/大招/普攻/跳跃都额外挂 keydown，直接写进 Player 的输入缓冲。
    const bindTap = (key, slot) => {
      if (!key) return
      key.on('down', () => {
        const pl = this.player
        if (!pl || pl.dead || this.isPaused) return
        if (slot === 'ULT') pl.ultBuffer = 600
        else if (slot === 'FABAO') pl.tryFabao()
        else if (slot === 'ATK') pl.atkBuffer = Math.max(pl.atkBuffer, 220)
        else if (slot === 'JUMP') pl.jumpBuffer = PHYS.jumpBuffer
        else { pl.skillBuffer = slot; pl.skillBufferT = 300 }
      })
    }
    bindTap(this.keys.s1, 'U')
    bindTap(this.keys.s2, 'I')
    bindTap(this.keys.s3, 'O')
    bindTap(this.keys.s4, 'L')
    bindTap(this.keys.ult, 'ULT')
    bindTap(this.keys.fabao, 'FABAO')
    bindTap(this.keys.atk, 'ATK')
    bindTap(this.keys.jump, 'JUMP')

    this.buildAmbient()
    this.hud = new BattleHUD(document.getElementById('hud-root'), {
      clsId: save.cls,
      skillLv: save.skillLv,
      fabao: save.equip?.fabao || save.fabao,
      onPause: () => this.openPause(),
      onExit: () => this.exitToMap(),
      onOpenPanel: (kind) => this.openInGamePanel(kind)
    })
    this.input.keyboard.on('keydown-ESC', () => {
      if (this._panelOpen) { closePanels(); this.closeInGamePanel(); return }
      if (this.isPaused) this.closePause()
      else this.openPause()
    })
    this.input.keyboard.on('keydown-B', () => { if (!this._panelOpen && !this.isPaused) this.openInGamePanel('bag') })
    this.input.keyboard.on('keydown-T', () => { if (!this._panelOpen && !this.isPaused) this.openInGamePanel('skills') })
    this.input.keyboard.on('keydown-F', () => { if (!this._panelOpen && !this.isPaused) this.openInGamePanel('fabao') })
    this.buildFog()
    this.hud.title(L.name, L.sub)
    play('ui')

    startBgm('battle')
    this.events.on('shutdown', () => this.cleanup())
  }

  cleanup() {
    if (this.hud) { this.hud.destroy(); this.hud = null }
    this.isPaused = false
  }

  // ---------------- 暂停 / 退出 ----------------
  openPause() {
    if (this.finished || this.isPaused) return
    this.isPaused = true
    this.physics.world.pause()
    this.scene.pause()
    play('ui')
    this._closePause = showPauseMenu({
      isMuted: isMuted(),
      onMute: () => { const m = !isMuted(); setMuted(m); return m },
      onResume: () => this.closePause(),
      onRetry: () => {
        this._closePause?.()
        this._closePause = null
        this.isPaused = false
        clearOverlay()
        this.scene.resume()
        this.physics.world.resume()
        this.scene.restart({ level: this.levelData })
      },
      onMap: () => this.exitToMap()
    })
  }

  closePause() {
    if (!this.isPaused) return
    this.isPaused = false
    this._closePause?.()
    this._closePause = null
    clearOverlay()
    this.scene.resume()
    // 无条件恢复物理：万一暂停时正好卡在顿帧里，下一帧的 update 会自己再 pause
    this._physPaused = false
    this.physics.world.resume()
  }

  // 局内随时打开背包 / 技能 / 法宝（暂停战斗，关闭后实时同步属性）
  openInGamePanel(kind) {
    if (this.finished || this.isPaused || this._panelOpen) return
    if (kind === 'fabao' && !this.save?.equip?.fabao) {
      this.toastText('尚未穿戴法宝，请先在大地图炼丹炉炼制并在背包穿戴')
      return
    }
    this._panelOpen = true
    this.isPaused = true
    this.physics.world.pause()
    this.scene.pause()
    play('ui')
    const opts = { save: this.save, onClose: () => this.closeInGamePanel() }
    if (kind === 'bag') showBag(opts)
    else if (kind === 'skills') showSkills(opts)
    else showFabao(opts)
  }

  closeInGamePanel() {
    if (!this._panelOpen) return
    this._panelOpen = false
    this.isPaused = false
    clearOverlay()
    // 重新核算装备/法宝/技能等级变化并同步到玩家与 HUD
    const s = this.save
    const nextStats = statsAt(s.cls, s.level, s.equip, s.fabao)
    if (this.player) {
      const hpPct = this.player.hpMax > 0 ? this.player.hp / this.player.hpMax : 1
      this.player.stats = nextStats
      this.player.hpMax = nextStats.hpMax
      this.player.hp = Math.max(1, Math.min(nextStats.hpMax, Math.round(nextStats.hpMax * hpPct)))
      this.player.mpMax = nextStats.mpMax
      this.player.mp = Math.min(nextStats.mpMax, this.player.mp)
      this.player.skillLv = Object.assign({ U: 1, I: 0, O: 0, L: 0, Q: 1, ULT: 0 }, s.skillLv || {})
      this.player.fabao = s.equip?.fabao || s.fabao
    }
    this.hud?.refreshSkills(s.skillLv, s.equip?.fabao || s.fabao)
    this.scene.resume()
    this._physPaused = false
    this.physics.world.resume()
  }

  // 回山门。注意：场景被 scene.pause() 冻住时，场景时钟不走，
  // 淡出与 delayedCall 都不会推进 —— 所以必须先 resume 再淡出。
  exitToMap() {
    if (this._leaving) return
    this._leaving = true
    this.isPaused = false
    this._closePause?.()
    this._closePause = null
    clearOverlay()

    // finished = true 会让 update 立刻 return，等于画面冻结但时钟继续跑
    this.finished = true
    this.physics.world.pause()
    if (this.scene.isPaused()) this.scene.resume()

    const cam = this.cameras.main
    cam.fadeOut(180, 4, 7, 6)
    cam.once('camerafadeoutcomplete', () => this.scene.start('Map'))
    // 兜底：淡出事件没来也要走，不能把玩家卡在战斗里
    window.setTimeout(() => {
      if (this.sys && this.sys.isActive()) this.scene.start('Map')
    }, 700)
  }

  // ---------------- 场景构建 ----------------
  buildBackground(L) {
    const key = L.bg + '_px'
    // 屏幕空间（scrollFactor 0）元素会被相机 zoom 放大，作者坐标要按 scrX/scrY 换算
    const cx = scrX(RENDER_W / 2)
    const cy = scrY(RENDER_H / 2)
    const ox = scrX(0)
    const oy = scrY(0)
    if (this.textures.exists(key)) {
      const img = this.add.image(cx, cy, key)
      img.setDisplaySize(VIEW_W, VIEW_H)
      img.setScrollFactor(0)
      img.setDepth(-30)
      this.bg = img
    } else {
      this.add.rectangle(cx, cy, VIEW_W, VIEW_H, 0x16211d).setScrollFactor(0).setDepth(-30)
    }
    // 暗角与色调
    const g = this.add.graphics().setScrollFactor(0).setDepth(-25)
    g.fillGradientStyle(0x060a09, 0x060a09, 0x060a09, 0x060a09, 0.55, 0.55, 0.05, 0.05)
    g.fillRect(ox, oy, VIEW_W, VIEW_H * 0.55)
    g.fillGradientStyle(0x060a09, 0x060a09, 0x060a09, 0x060a09, 0.0, 0.0, 0.7, 0.7)
    g.fillRect(ox, oy + VIEW_H * 0.45, VIEW_W, VIEW_H * 0.55)
  }

  // 前景剪影：滚动比场景快，做出"草在前、人在后"的纵深
  buildForeground() {
    if (!this.textures.exists('fg_tuft')) {
      const TW = 320, TH = 100
      const g = this.make.graphics({ add: false })
      g.fillStyle(0x040706, 1)
      g.fillRect(0, TH - 18, TW, 18)
      for (let i = 0; i < 240; i++) {
        const x = Phaser.Math.Between(0, TW)
        const h = Phaser.Math.Between(20, 92)
        const lean = Phaser.Math.Between(-16, 16)
        const w = Phaser.Math.FloatBetween(1.2, 3.4)
        g.fillStyle(0x061009, Phaser.Math.FloatBetween(0.72, 1))
        g.beginPath()
        g.moveTo(x, TH)
        g.lineTo(x + lean, TH - h)
        g.lineTo(x + lean + w, TH - h + 3)
        g.lineTo(x + w, TH)
        g.closePath()
        g.fillPath()
      }
      g.generateTexture('fg_tuft', TW, TH)
      g.destroy()
    }

    this.fgGroup = this.add.group()
    for (let x = -260; x < this.worldW + 320; x += 320) {
      const img = this.add.image(x, GROUND_Y + 74, 'fg_tuft')
        .setOrigin(0, 1)
        .setScrollFactor(1.22, 1)
        .setDepth(58)
        .setAlpha(0.92)
      if (Math.random() > 0.5) img.setFlipX(true)
      img.setScale(Phaser.Math.FloatBetween(0.85, 1.15), Phaser.Math.FloatBetween(0.8, 1.05))
      this.fgGroup.add(img)
    }
  }

  // 空气中的浮尘 / 灵气 + 天光光柱：按关卡区分色调，让静止画面有纵深呼吸感
  buildAmbient() {
    const lv = this.levelData?.index || 1
    const moteColor = lv === 2 ? 0x9ef0d4 : lv === 3 ? 0xf5dfb0 : 0xcfeade
    const rayColor = lv === 2 ? 0x62b89a : lv === 3 ? 0xe8c98a : 0x9fd0b4

    // 斜向天光光柱（世界空间，极低透明度叠加）
    const rays = this.add.graphics().setDepth(-15).setBlendMode(Phaser.BlendModes.ADD)
    for (let x = 220; x < this.worldW; x += 680) {
      rays.fillStyle(rayColor, 0.032)
      rays.beginPath()
      rays.moveTo(x, 0)
      rays.lineTo(x + 90, 0)
      rays.lineTo(x + 210, GROUND_Y + 20)
      rays.lineTo(x + 80, GROUND_Y + 20)
      rays.closePath()
      rays.fillPath()
    }

    this.motes = []
    for (let i = 0; i < 32; i++) {
      const m = this.add.circle(
        Phaser.Math.Between(0, this.worldW),
        Phaser.Math.Between(100, GROUND_Y),
        Phaser.Math.FloatBetween(0.6, 1.8),
        moteColor,
        Phaser.Math.FloatBetween(0.12, 0.36)
      ).setDepth(52).setBlendMode(Phaser.BlendModes.ADD)
      m._vy = lv === 3 ? Phaser.Math.FloatBetween(6, 16) : Phaser.Math.FloatBetween(-16, -4)
      m._vx = Phaser.Math.FloatBetween(-12, 12)
      m._ph = Math.random() * 6.283
      this.motes.push(m)
    }
  }

  updateWalls(dt) {
    if (!this.walls) return
    const t = this.time.now / 1000
    for (const w of this.walls) {
      if (!w._parts) continue
      for (const pt of w._parts) {
        pt.y -= pt._v * dt / 1000
        pt.x += Math.sin(t * 1.6 + pt._ph) * 8 * dt / 1000
        if (pt.y < GROUND_Y - 330) {
          pt.y = GROUND_Y - 4
          pt.x = w.x + Phaser.Math.Between(-5, 5)
        }
        pt.setAlpha(0.18 + Math.abs(Math.sin(t * 2 + pt._ph)) * 0.4)
      }
    }
  }

  updateAmbient(dt) {
    if (!this.motes) return
    const t = this.time.now / 1000
    for (const m of this.motes) {
      m.y += m._vy * dt / 1000
      m.x += (m._vx + Math.sin(t + m._ph) * 6) * dt / 1000
      if (m.y < 96) {
        m.y = GROUND_Y - 6
        m.x = Phaser.Math.Between(0, this.worldW)
      } else if (m.y > GROUND_Y) {
        m.y = 98
        m.x = Phaser.Math.Between(0, this.worldW)
      }
      m.setAlpha(0.10 + Math.abs(Math.sin(t * 1.4 + m._ph)) * 0.3)
    }
  }

  buildFog() {
    const g = this.make.graphics({ add: false })
    g.fillStyle(0xbfd8d2, 0.5)
    g.fillEllipse(120, 40, 240, 80)
    g.generateTexture('fogblob', 240, 80)
    g.destroy()

    this.fogGroup = this.add.group()
    for (let i = 0; i < 16; i++) {
      const f = this.add.image(
        Phaser.Math.Between(0, this.worldW),
        Phaser.Math.Between(210, 320),
        'fogblob'
      )
      f.setScrollFactor(0.32, 0.6)
      f.setAlpha(Phaser.Math.FloatBetween(0.05, 0.13))
      f.setScale(Phaser.Math.FloatBetween(1.4, 3.2), Phaser.Math.FloatBetween(0.7, 1.4))
      f.setDepth(-20)
      f._drift = Phaser.Math.FloatBetween(4, 12) * (Math.random() > 0.5 ? 1 : -1)
      this.fogGroup.add(f)
    }
  }

  buildGroundAndPlatforms(L) {
    // 地面（物理体不可见，视觉全部用 Graphics 画）
    const groundH = 96
    const ground = this.add.rectangle(this.worldW / 2, GROUND_Y + groundH / 2, this.worldW, groundH, 0x000000, 0)
    this.physics.add.existing(ground, true)
    this.solids.push(ground)

    // 造梦式雕花石砖平铺贴图（128×96）：按地区（青岚山 / 落霞谷 / 黑风林）区分材质配色
    const lvIdx = L.index || 1
    const regionId = L.regionId || (lvIdx <= 3 ? 1 : lvIdx <= 6 ? 2 : 3)
    this.regionId = regionId
    const texKey = `ground_brick_r${regionId}_lv${lvIdx}`
    if (!this.textures.exists(texKey)) {
      const TW = 128, TH = 96
      const bg = this.make.graphics({ add: false })
      let stoneTop, stoneMid, stoneDark, rimHi
      if (regionId === 2) {
        // 落霞谷：丹霞赤岩 + 金琥珀沿
        stoneTop = 0x6b3e30; stoneMid = 0x3b221b; stoneDark = 0x1c0f0c; rimHi = 0xd98a5b
      } else if (regionId === 3) {
        // 黑风林：黑玄岩 + 幽紫暗纹
        stoneTop = 0x2d2b38; stoneMid = 0x1a1924; stoneDark = 0x0c0b12; rimHi = 0x7b729c
      } else {
        // 青岚山：青石苔砖（3 关微调）
        stoneTop = lvIdx === 2 ? 0x3b4d47 : lvIdx === 3 ? 0x564f3e : 0x4b584d
        stoneMid = lvIdx === 2 ? 0x222e2a : lvIdx === 3 ? 0x302b22 : 0x2a332b
        stoneDark = lvIdx === 2 ? 0x101715 : lvIdx === 3 ? 0x16140f : 0x131914
        rimHi = lvIdx === 2 ? 0x76a897 : lvIdx === 3 ? 0xc2b07d : 0x8ea885
      }

      bg.fillStyle(stoneDark, 1)
      bg.fillRect(0, 0, TW, TH)

      // 顶部雕刻石阶沿（0~18px）
      bg.fillStyle(stoneTop, 1)
      bg.fillRect(0, 0, TW, 18)
      bg.fillStyle(rimHi, 0.85)
      bg.fillRect(0, 0, TW, 3)
      bg.fillStyle(0x0b0f0c, 0.65)
      bg.fillRect(0, 17, TW, 2)

      // 顶沿浮雕祥云卷草纹
      for (let x = 8; x < TW; x += 32) {
        bg.lineStyle(1.5, rimHi, 0.45)
        bg.strokeRoundedRect(x, 5, 22, 9, 3)
        bg.fillStyle(rimHi, 0.35)
        bg.fillCircle(x + 11, 9.5, 2)
      }

      // 错缝砌筑的雕花石砖（19~96px）
      const rows = [
        { y: 19, h: 24, offset: 0 },
        { y: 44, h: 25, offset: 32 },
        { y: 70, h: 26, offset: 16 }
      ]
      for (const row of rows) {
        for (let bx = -row.offset; bx < TW; bx += 64) {
          const x0 = bx + 2
          const w0 = 60
          bg.fillStyle(stoneMid, 1)
          bg.fillRect(x0, row.y, w0, row.h - 2)
          bg.fillStyle(rimHi, 0.22)
          bg.fillRect(x0, row.y, w0, 2)
          bg.fillStyle(stoneDark, 0.75)
          bg.fillRect(x0, row.y + row.h - 4, w0, 2)
          // 砖内回字暗纹
          bg.lineStyle(1, rimHi, 0.14)
          bg.strokeRect(x0 + 6, row.y + 5, w0 - 12, row.h - 12)
        }
      }
      bg.generateTexture(texKey, TW, TH)
      bg.destroy()
    }
    this.add.tileSprite(0, GROUND_Y, this.worldW, groundH, texKey).setOrigin(0, 0).setDepth(4)

    const g = this.add.graphics().setDepth(5)

    // 背景到地面的过渡：越靠近地面越暗，向上渐隐
    const blendH = 68
    for (let i = 0; i < blendH; i += 2) {
      const t = i / blendH
      g.fillStyle(0x060a08, 0.72 * t * t)
      g.fillRect(0, GROUND_Y - blendH + i, this.worldW, 2)
    }

    // 贴地小草与青苔点缀
    for (let x = 14; x < this.worldW; x += Phaser.Math.Between(36, 74)) {
      const n = Phaser.Math.Between(3, 6)
      for (let i = 0; i < n; i++) {
        const bx = x + i * 2.5 - n
        const bh = Phaser.Math.Between(5, 13)
        g.lineStyle(1, i % 2 ? 0x4c6e53 : 0x334d3a, 0.85)
        g.lineBetween(bx, GROUND_Y + 1, bx + Phaser.Math.Between(-3, 3), GROUND_Y + 1 - bh)
      }
    }

    // 平台
    L.arenas.forEach((arena) => {
      (arena.platforms || []).forEach((p) => {
        const ax = arena.x + p.x
        const py = GROUND_Y + p.y
        if (p.type === 'stairs') {
          const steps = p.steps || 3
          for (let i = 0; i < steps; i++) {
            const w = 44
            const h = 32 * (steps - i)
            const sx = ax + i * w
            this.makeSolid(sx + w / 2, py + 32 * i + h / 2, w, h, 0x2b3830, true)
          }
        } else if (p.type === 'ledge') {
          const w = p.w || 160
          this.makeSolid(ax + w / 2, py + 9, w, 18, 0x2b3830, false, true)
        } else {
          const w = p.w || 160
          this.makeSolid(ax + w / 2, py + 5, w, 10, 0x4a5a45, false, true)
        }
      })
    })

    // Boss 场地：不再放纯色方块掩体（原本为山崩做躲藏点，机制未实现，视觉上像渲染错误）
  }

  makeSolid(cx, cy, w, h, color, solidSides = true, isPlatform = false) {
    // 物理体不可见，视觉单独画成岩石
    const rect = this.add.rectangle(cx, cy, w, h, 0x000000, 0)
    rect.isPlatform = isPlatform
    this.physics.add.existing(rect, true)
    if (!solidSides) {
      rect.body.checkCollision.down = false
      rect.body.checkCollision.left = false
      rect.body.checkCollision.right = false
    }
    this.solids.push(rect)

    const g = this.add.graphics().setDepth(6)
    const L = cx - w / 2
    const R = cx + w / 2
    const T = cy - h / 2
    const B = cy + h / 2

    const rId = this.regionId || 1
    const platTheme = rId === 2
      ? { wood: 0x633829, woodHi: 0xc2774c, woodLo: 0x341b13, vine: 0xb85234, rock: 0x46261d, seam: 0x24120d, dark: 0x2a1510, top: 0x7a4230 }
      : rId === 3
        ? { wood: 0x2c2836, woodHi: 0x6c6285, woodLo: 0x15131c, vine: 0x4f4668, rock: 0x1f1e29, seam: 0x100f16, dark: 0x14131c, top: 0x383447 }
        : { wood: 0x3f4a3c, woodHi: 0x6c8266, woodLo: 0x252e25, vine: 0x44603f, rock: 0x232e27, seam: 0x161d18, dark: 0x1a231d, top: 0x2f4235 }

    if (!solidSides) {
      // 悬空平台：按地区主题绘制（青岚青木苔枝 / 落霞丹木赤栈 / 黑风枯木玄板）
      g.fillStyle(platTheme.wood, 1)
      g.fillRect(L, T, w, h)
      g.fillStyle(platTheme.woodHi, 1)
      g.fillRect(L, T, w, 2.5)
      g.fillStyle(platTheme.woodLo, 1)
      g.fillRect(L, B - 2.5, w, 2.5)
      // 支撑短榫/横纹细节
      g.lineStyle(1, platTheme.woodLo, 0.7)
      for (let bx = L + 22; bx < R - 10; bx += 28) {
        g.lineBetween(bx, T + 2, bx, B - 2)
      }
      for (let x = L + 6; x < R - 4; x += Phaser.Math.Between(14, 26)) {
        g.lineStyle(1, platTheme.vine, 0.85)
        g.lineBetween(x, B, x + Phaser.Math.Between(-2, 2), B + Phaser.Math.Between(3, 9))
      }
      return rect
    }

    // 岩体阶梯：按地区主题上色（青岚青岩 / 落霞赤岩 / 黑风玄岩）
    g.fillStyle(platTheme.rock, 1)
    g.beginPath()
    g.moveTo(L, T)
    g.lineTo(R, T)
    g.lineTo(R, B - 4)
    let x = R
    while (x > L + 4) {
      const step = Phaser.Math.Between(6, 12)
      x = Math.max(L, x - step)
      g.lineTo(x, B - Phaser.Math.Between(0, Math.min(12, h * 0.35)))
    }
    g.closePath()
    g.fillPath()

    g.lineStyle(1, platTheme.seam, 0.6)
    for (let sy = T + 12; sy < B - 6; sy += 12) {
      g.lineBetween(L + 4, sy, R - 6, sy)
      for (let sx = L + ((sy % 24 === 0) ? 14 : 6); sx < R - 8; sx += 24) {
        g.lineBetween(sx, sy - 12, sx, sy)
      }
    }
    g.fillStyle(platTheme.dark, 1)
    g.fillRect(R - 4, T + 2, 4, h - 6)
    g.fillStyle(platTheme.top, 1)
    g.fillRect(L, T, w, 5)
    g.fillStyle(0x4a6350, 1)
    g.fillRect(L, T, w, 2)
    // 草叶
    for (let gx = L + 3; gx < R - 3; gx += Phaser.Math.Between(7, 16)) {
      g.lineStyle(1, 0x3d5b47, 0.9)
      g.lineBetween(gx, T, gx + Phaser.Math.Between(-2, 2), T - Phaser.Math.Between(2, 6))
    }
    // 裂纹
    if (w > 40 && h > 20) {
      g.lineStyle(1, 0x161d18, 0.8)
      g.lineBetween(L + w * 0.3, T + 6, L + w * 0.34, B - h * 0.3)
      g.lineBetween(L + w * 0.7, T + 5, L + w * 0.66, B - h * 0.35)
    }

    return rect
  }

  // ---------------- 帧循环 ----------------
  update(time, delta) {
    if (this.finished) return
    const dt = Math.min(delta, 40) * this.timeScaleFactor

    // 顿帧
    const frozen = time < this.freezeEnd
    if (frozen && !this._physPaused) { this.physics.world.pause(); this._physPaused = true }
    if (!frozen && this._physPaused) { this.physics.world.resume(); this._physPaused = false }
    if (frozen) { this.updateHud(); return }

    // 输入合并
    const k = this.keys
    const keys = {
      left: k.left.isDown || this.cursors.left.isDown ? { isDown: true } : { isDown: false },
      right: k.right.isDown || this.cursors.right.isDown ? { isDown: true } : { isDown: false },
      up: k.up.isDown || this.cursors.up.isDown ? { isDown: true } : { isDown: false },
      down: k.down.isDown || this.cursors.down.isDown ? { isDown: true } : { isDown: false },
      atk: k.atk, shift: k.shift,
      s1: k.s1, s2: k.s2, s3: k.s3, s4: k.s4, s5: k.s5,
      ult: k.ult
    }
    // JustDown 需要真实 key 对象，这里单独处理跳跃
    keys.jump = k.jump

    this.player.update(dt, keys, !this.locked?.intro)

    for (const e of this.enemies) e.update(dt, this.player)
    this.updateProjectiles(dt)
    this.updateFog(dt)
    this.updateAmbient(dt)
    this.updateWalls(dt)
    this.updateArena()
    this.updateHud()
  }

  updateFog(dt) {
    this.fogGroup.children.iterate((f) => {
      if (!f) return
      f.x += f._drift * dt / 1000
      if (f.x > this.worldW + 200) f.x = -200
      if (f.x < -200) f.x = this.worldW + 200
    })
  }

  // ---------------- 分段与锁屏 ----------------
  updateArena() {
    const L = this.levelData
    const px = this.player.x

    if (this.locked) return

    // 普通战斗段（玩家走到段内合适距离时锁屏，保持原位不传送）
    for (const arena of L.arenas) {
      if (this.arenaCleared[arena.index]) continue
      if (px > arena.x + 110 && px < arena.x + arena.width - 80) {
        this.lockArena(arena)
        return
      }
    }

    // Boss 段
    const b = L.bossArena
    if (!this.bossSpawned && px > b.x + 80) {
      this.lockBoss()
    }
  }

  lockArena(arena) {
    this.locked = { type: 'wave', arena, waveIdx: 0, spawning: true, intro: false }
    // 平滑钳制相机范围，严禁强行传送玩家坐标；两侧结界墙碰撞体厚 90px，放在段外 45px 处避免推挤玩家
    this.cameras.main.setBounds(arena.x - 20, 0, arena.width + 40, VIEW_H)
    this.buildWalls(arena.x - 45, arena.x + arena.width + 45)

    this.time.delayedCall(260, () => {
      this.spawnWave(arena, 0)
    })
  }

  spawnWave(arena, waveIdx = 0) {
    const wave = arena.waves[waveIdx]
    if (!wave) return
    if (this.locked) {
      this.locked.waveIdx = waveIdx
      this.locked.spawning = true
    }
    const px = this.player ? this.player.x : arena.x + arena.width * 0.5
    const minX = arena.x + 56
    const maxX = arena.x + arena.width - 56
    const minClear = 115

    // 围绕玩家左右两侧合理距离刷怪，避开玩家身位重叠
    const spots = wave.enemies.map((entry, idx) => {
      const side = idx % 2 === 0 ? 1 : -1
      const tier = Math.floor(idx / 2)
      const dist = 145 + tier * 75 + (idx % 3) * 18
      let tx = px + side * dist
      if (tx < minX || tx > maxX) {
        tx = px - side * dist
      }
      tx = Phaser.Math.Clamp(tx, minX, maxX)
      if (Math.abs(tx - px) < minClear) {
        tx = px + (px - minX > maxX - px ? -minClear : minClear)
        tx = Phaser.Math.Clamp(tx, minX, maxX)
      }
      return { entry, x: tx }
    })

    // 裂隙刷怪预警（0.42s 后落怪），清晰提示左右出怪位置
    spots.forEach(({ x }) => this.spawnRiftEffect(x, GROUND_Y))

    this.time.delayedCall(420, () => {
      if (!this.locked || this.locked.arena !== arena) return
      spots.forEach(({ entry, x }) => {
        const [id, , opt] = entry
        this.summonEnemy(id, x, GROUND_Y, opt)
      })
      if (this.locked) this.locked.spawning = false
    })

    const subWave = arena.waves.length > 1 ? ` · ${waveIdx + 1}/${arena.waves.length}` : ''
    this.hud.wave(`第 ${arena.index + 1} 波${subWave}`)
  }

  spawnRiftEffect(x, y) {
    const g = this.add.graphics().setDepth(28)
    let t = 0
    const ev = this.time.addEvent({
      delay: 30,
      repeat: 13,
      callback: () => {
        t += 1 / 14
        g.clear()
        const a = Math.sin(t * Math.PI) * 0.85
        g.fillStyle(0x7a38c8, a * 0.35)
        g.fillEllipse(x, y - 4, 42 * t + 10, 12 * t + 4)
        g.lineStyle(1.5, 0xd8a8ff, a)
        g.strokeEllipse(x, y - 4, 42 * t + 10, 12 * t + 4)
        g.lineStyle(2, 0xf2d8ff, a * 0.85)
        g.lineBetween(x, y - 6, x, y - 10 - 52 * t)
      }
    })
    this.time.delayedCall(450, () => {
      ev.remove(false)
      g.destroy()
    })
  }

  summonEnemy(id, x, y, opt = {}) {
    const data = ENEMIES[id]
    if (!data) return null
    const lvIdx = this.levelData?.index || 1
    const lvScale = 1 + (lvIdx - 1) * 0.25
    const merged = {
      scale: lvScale * (opt.scale || 1),
      atkScale: (1 + (lvIdx - 1) * 0.16) * (opt.atkScale || 1),
      defScale: (1 + (lvIdx - 1) * 0.15) * (opt.defScale || 1),
      ...opt.affix ? { affix: opt.affix } : {},
      ...opt.splitChild ? { splitChild: true } : {}
    }
    const e = new Enemy(this, x, y, data, merged)
    e.spawnY = y - 60
    e.y = y - 70
    e.setAlpha(0)
    e.body.enable = false
    this.tweens.add({ targets: e, y, alpha: 1, duration: 260, ease: 'Quad.easeIn' })
    this.time.delayedCall(260, () => { if (e.active) e.body.enable = true })
    this.enemies.push(e)
    this.enemyGroup.add(e)
    this.dust(x, y, 8)
    return e
  }

  buildWalls(left, right) {
    this.walls = [
      this.makeWall(left),
      this.makeWall(right)
    ]
  }

  makeWall(x) {
    // 视觉是细线，碰撞体做厚——高速冲撞（Boss 560px/s）会穿透 10px 的墙
    const w = this.add.rectangle(x, GROUND_Y - 180, 10, 400, 0x6fd8b0, 0)
    w.setDepth(40)
    this.physics.add.existing(w, true)
    w.body.setSize(90, 460)
    w.body.updateFromGameObject?.()
    this.physics.add.collider(this.player, w)
    this.physics.add.collider(this.enemyGroup, w)

    // 结界：竖向渐隐光带 + 底部定桩，别做成一根生硬的绿棍
    const g = this.add.graphics().setDepth(41)
    const H = 340
    for (let i = 0; i < 68; i++) {
      const t = i / 67
      const y = GROUND_Y - t * H
      const a = Math.pow(1 - t, 1.7) * 0.3
      const ww = 14 * (1 - t * 0.55)
      g.fillStyle(0x7fe8c0, a)
      g.fillRect(x - ww / 2, y, ww, 6)
      if (i % 6 === 0) {
        g.fillStyle(0xd8fff0, a * 0.7)
        g.fillRect(x - ww / 2 - 3, y, ww + 6, 1)
      }
    }
    // 地面定桩
    g.fillStyle(0x9ff0cc, 0.22)
    g.fillEllipse(x, GROUND_Y, 48, 12)
    g.fillStyle(0xd8fff0, 0.42)
    g.fillEllipse(x, GROUND_Y - 1, 18, 5)
    w._glow = g

    // 上升的灵气粒子，让结界"活着"
    w._parts = []
    for (let i = 0; i < 7; i++) {
      const pt = this.add.circle(x + Phaser.Math.Between(-5, 5), GROUND_Y - Phaser.Math.Between(0, H), Phaser.Math.FloatBetween(0.7, 1.6), 0xbfffe4, 0.5)
        .setDepth(41)
      pt._v = Phaser.Math.FloatBetween(14, 34)
      pt._ph = Math.random() * 6.28
      w._parts.push(pt)
    }
    this.tweens.add({ targets: w, alpha: { from: 0, to: 1 }, duration: 220 })
    return w
  }

  clearWalls() {
    if (!this.walls) return
    this.walls.forEach((w) => {
      if (w._glow) w._glow.destroy()
      if (w._parts) w._parts.forEach((p) => p.destroy())
      w.destroy()
    })
    this.walls = null
  }

  onEnemyDead(e) {
    const idx = this.enemies.indexOf(e)
    if (idx >= 0 && !this.locked?.isBoss) this.enemies.splice(idx, 1)
    this.killCount++
    this.grantKillReward(e)

    // Boss 死亡（排除幻影假身）
    if (e.isBoss && !e.isMirage) {
      this.onBossDead(e)
      return
    }

    // 精英怪击杀：额外灵气汲取（回复 15% 气血）
    if (e.elite && this.player && !this.player.dead) {
      const heal = Math.round(this.player.hpMax * 0.15)
      this.player.hp = Math.min(this.player.hpMax, this.player.hp + heal)
      this.floatText(this.player.x, this.player.y - 68, `灵露 +${heal}`, '#7fe8c0', 1.05)
    }

    // 普通波次判定（支持单段多波次）
    const alive = this.enemies.filter((x) => x.alive)
    if (this.locked && this.locked.type === 'wave' && !this.locked.spawning && alive.length === 0) {
      const arena = this.locked.arena
      const nextWaveIdx = (this.locked.waveIdx || 0) + 1
      if (arena.waves && nextWaveIdx < arena.waves.length) {
        this.locked.spawning = true
        this.time.delayedCall(450, () => {
          this.spawnWave(arena, nextWaveIdx)
        })
        return
      }
      this.arenaCleared[arena.index] = true
      this.time.delayedCall(500, () => {
        this.clearWalls()
        this.cameras.main.setBounds(0, 0, this.worldW, VIEW_H)
        this.locked = null
        // 清场灵气汲取：回血 12% + 回蓝 25%，保证多波次闯关续航
        if (this.player && !this.player.dead) {
          const heal = Math.round(this.player.hpMax * 0.12)
          const mpGain = Math.round(this.player.mpMax * 0.25)
          this.player.hp = Math.min(this.player.hpMax, this.player.hp + heal)
          this.player.mp = Math.min(this.player.mpMax, this.player.mp + mpGain)
          this.floatText(this.player.x, this.player.y - 64, `+${heal} 气血`, '#8ff0c8', 1)
          this.ring(this.player.x, this.player.y - 16, 1.5, 0x8ff0c8)
          play('shield')
        }
        toast('路开了 · 灵气回涌', 1000)
      })
    }
  }

  // 击杀怪物实时结算经验与灵石，立即落盘保存 + 地面掉落吸附动效
  grantKillReward(e) {
    const save = this.save
    if (!save) return
    const mult = e.elite ? 1.5 : 1
    const exp = Math.round((e.info?.exp || 16) * mult)
    const gold = Math.round((e.info?.gold || 18) * mult)
    save.exp = (save.exp || 0) + exp
    save.gold = (save.gold || 0) + gold
    this.earnedExp += exp
    this.earnedGold += gold

    // 纯视觉掉落吸附动效：灵石粒子从怪物倒地处弹出并沿弧线飞向玩家
    this.spawnLootParticles(e.x, e.y - 14, { count: e.isBoss ? 10 : (e.elite ? 6 : 3) })

    let leveled = 0
    while (save.exp >= expNeed(save.level)) {
      save.exp -= expNeed(save.level)
      save.level++
      leveled++
    }
    if (leveled > 0 && this.player && !this.player.dead) {
      const st = statsAt(save.cls, save.level, save.equip, save.fabao)
      this.player.stats = st
      this.player.hpMax = st.hpMax
      this.player.hp = st.hpMax
      this.player.mpMax = st.mpMax
      this.player.mp = st.mpMax
      this.floatText(this.player.x, this.player.y - 84, `境界提升 · Lv ${save.level}`, '#ffd666', 1.2)
      this.ring(this.player.x, this.player.y - 24, 1.8, 0xffd666)
      play('levelup')
    }
    saveGame(currentUser(), save)
    this.floatText(e.x, e.y - (e.artH || 48) - 10, `+${gold}灵石 +${exp}修为`, '#e8c663', 0.85)
  }

  // 掉落灵石粒子与装备品质光柱：先向上爆开，再沿弧线吸附飞向玩家
  spawnLootParticles(x, y, { count = 4, equipQ = -1 } = {}) {
    for (let i = 0; i < count; i++) {
      const orb = this.add.circle(x, y, Phaser.Math.FloatBetween(2.2, 3.6), 0xf5d46e, 0.95)
        .setDepth(35)
        .setBlendMode(Phaser.BlendModes.ADD)
      const peakX = x + Phaser.Math.Between(-38, 38)
      const peakY = y - Phaser.Math.Between(28, 62)
      const delay = i * 35
      this.tweens.add({
        targets: orb,
        x: peakX,
        y: peakY,
        duration: 210,
        delay,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!orb.active) return
          const px = this.player ? this.player.x : x
          const py = this.player ? this.player.y - 28 : y - 24
          this.tweens.add({
            targets: orb,
            x: px,
            y: py,
            scale: 0.35,
            alpha: 0.2,
            duration: 320,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              if (i === 0) play('loot')
              orb.destroy()
            }
          })
        }
      })
    }

    if (equipQ >= 0) {
      const q = QUALITY[equipQ] || QUALITY[2]
      const col = q.color || 0x5aa9e6
      // 品质光柱冲天而起，随后凝为灵珠飞入玩家体内
      const beam = this.add.rectangle(x, GROUND_Y, 16, 220, col, 0.72)
        .setOrigin(0.5, 1)
        .setDepth(36)
        .setBlendMode(Phaser.BlendModes.ADD)
      this.tweens.add({
        targets: beam,
        scaleX: 0.15,
        alpha: 0,
        duration: 620,
        ease: 'Quad.easeOut',
        onComplete: () => beam.destroy()
      })
      const gem = this.add.circle(x, GROUND_Y - 18, 6, col, 1)
        .setDepth(37)
        .setBlendMode(Phaser.BlendModes.ADD)
      this.tweens.add({
        targets: gem,
        y: GROUND_Y - 76,
        duration: 280,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!gem.active) return
          const px = this.player ? this.player.x : x
          const py = this.player ? this.player.y - 30 : GROUND_Y - 30
          this.tweens.add({
            targets: gem,
            x: px,
            y: py,
            scale: 0.3,
            alpha: 0.2,
            duration: 360,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              play('loot')
              gem.destroy()
            }
          })
        }
      })
    }
  }

  // ---------------- Boss ----------------
  lockBoss() {
    const b = this.levelData.bossArena
    const bossData = BOSSES[this.levelData.boss]
    this.bossSpawned = true
    this.locked = { type: 'boss', isBoss: true, intro: true, arena: b }
    this.cameras.main.setBounds(b.x - 20, 0, b.width + 40, VIEW_H)
    this.buildWalls(b.x - 10, b.x + b.width + 10)

    this.hud.title(bossData.name, bossData.title || '')
    play('boss')

    this.time.delayedCall(1500, () => {
      const lvIdx = this.levelData?.index || 1
      const boss = new Enemy(this, b.x + b.width * 0.62, GROUND_Y, bossData, {
        scale: 1 + (lvIdx - 1) * 0.12,
        atkScale: 1 + (lvIdx - 1) * 0.1,
        defScale: 1 + (lvIdx - 1) * 0.1
      })
      boss.y = GROUND_Y - 200
      boss.setAlpha(1)
      this.tweens.add({ targets: boss, y: GROUND_Y, duration: 500, ease: 'Bounce.easeOut' })
      this.enemies.push(boss)
      this.enemyGroup.add(boss)
      this.boss = boss
      this.shake(400, 0.012)
      this.quake(boss.x, GROUND_Y)
      this.dust(boss.x, GROUND_Y, 18)
      this.locked.intro = false
    })
  }

  onBossPhase(boss, phase) {
    this.shake(220, 0.009)
    this.fxRingAir(boss.x, boss.y - 30, 0xffaa44, 0.3, 1.8, 380, 0.9, 0.7)
    this.floatText(boss.x, boss.y - boss.artH - 18, `第${phase + 1}重境`, '#ffd26a', 1.2)
    play('boss')
  }

  onBossEnrage(boss) {
    this.shake(320, 0.012)
    this.screenTint(0xff2a14, 0.16, 360)
    this.fxRingAir(boss.x, boss.y - 32, 0xff3a24, 0.3, 2.2, 420, 0.95, 0.65)
    this.floatText(boss.x, boss.y - boss.artH - 22, '狂暴！', '#ff5a44', 1.35)
    play('boss')
  }

  onBossDead(e) {
    this.finished = true
    this.timeScaleFactor = 0.25
    this.enemies = this.enemies.filter((x) => x.alive && x !== e)

    // 斩杀演出
    const cam = this.cameras.main
    cam.stopFollow()
    cam.pan(e.x, e.y - 40, 380, 'Quad.easeOut')
    this.shake(500, 0.014)
    this.cameras.main.flash(160, 255, 235, 200)

    const bigBoss = this.levelData.index === 3
    this.hud.slash(bigBoss)
    this.hitSpark(e.x, e.y - 40, true, 26)
    play('death')

    this.time.delayedCall(300, () => {
      this.ring(e.x, e.y - 30, 2.4, 0xff6a4a)
    })

    this.time.delayedCall(1500, () => {
      this.timeScaleFactor = 1
      this.finishLevel()
    })
  }

  // ---------------- 结算 ----------------
  finishLevel() {
    const L = this.levelData
    const save = this.save
    const ms = this.time.now - this.startTime
    const dead = this.deathCount || 0

    // 通关额外少量修为与灵石（主体已在击杀时实时入账，避免重复叠加导致跳级过快）
    const bonusExp = 40 * L.index
    const bonusGold = Math.round(L.reward.gold * 0.25)
    const before = save.level
    save.exp += bonusExp
    let leveled = 0
    while (save.exp >= expNeed(save.level)) {
      save.exp -= expNeed(save.level)
      save.level++
      leveled++
    }
    save.gold += bonusGold

    // 评价
    let rank = 'C'
    if (dead === 0 && ms < 240000) rank = 'S'
    else if (dead <= 1) rank = 'A'
    else if (dead <= 3) rank = 'B'

    // 装备掉落：仅 Boss 掉落装备（首次通关必掉保底，之后 40% 概率；小怪不掉装备；3-3 黑风寨主首杀必掉本职业仙器，重复 10% 仙器）
    const prevClears = save.cleared[L.id]?.clears || 0
    const isFirstClear = prevClears === 0
    const regionId = L.regionId || (L.index <= 3 ? 1 : L.index <= 6 ? 2 : 3)
    const rolledDrop = isFirstClear || Math.random() < 0.40
    let dropInfo = null
    if (rolledDrop) {
      let dropQ
      // 6 阶品质（0绿/1蓝/2紫/3金/4红/5黑）：
      // 1-1 / 1-2 掉绿装；1-3 掉蓝装（S 有概率紫）；地区二掉蓝/紫（2-3 S 可出金）；地区三掉紫/金/红（3-3 S 可出太古黑装）
      if (L.index <= 2) {
        dropQ = 0
      } else if (L.index === 3) {
        dropQ = (rank === 'S' && Math.random() < 0.3) ? 2 : 1
      } else if (L.index <= 5) {
        dropQ = (dead === 0 && Math.random() < 0.45) ? 2 : 1
      } else if (L.index === 6) {
        dropQ = (rank === 'S' && Math.random() < 0.3) ? 3 : 2
      } else if (L.index <= 8) {
        dropQ = (dead === 0 && Math.random() < 0.45) ? 3 : 2
      } else {
        dropQ = isFirstClear ? 3 : (rank === 'S' && Math.random() < 0.2 ? 5 : (Math.random() < 0.3 ? 4 : 3))
      }
      const rSlot = Math.random()
      const slot = rSlot < 0.38 ? 'weapon' : (rSlot < 0.74 ? 'armor' : 'accessory')
      const item = makeItem(slot, dropQ, save.cls, regionId)
      const cur = save.equip[slot]
      let note = ''
      if (!cur || itemPower(item) > itemPower(cur)) {
        save.equip[slot] = item
        if (cur) {
          this.pushBag(save, cur)
          note = '已换上，旧的那件收进背包'
        } else {
          note = '已换上'
        }
      } else if (this.pushBag(save, item)) {
        note = '不如身上这件，已收进背包'
      } else {
        save.gold += 200
        note = '囊中已满，折了 200 灵石'
      }
      const q = QUALITY[dropQ]
      const affixLine = item.affixes?.length ? `　·　${item.affixes.map((a) => a.text).join(' / ')}` : ''
      const statDesc = slot === 'weapon'
        ? `攻击 +${item.atk} 防御 +${item.def}${item.crit ? ` 会心 +${item.crit}` : ''}`
        : slot === 'accessory'
          ? `${item.crit ? `会心 +${item.crit}` : item.mp ? `灵力 +${item.mp}` : `防御 +${item.def}`}`
          : `气血 +${item.hp || 0} 防御 +${item.def}${item.crit ? ` 会心 +${item.crit}` : ''}`
      dropInfo = {
        name: item.name,
        css: q.css,
        desc: `${q.name} · ${statDesc}${affixLine}`,
        note
      }
      if (this.boss) {
        this.spawnLootParticles(this.boss.x, GROUND_Y - 12, { count: 0, equipQ: dropQ })
      }
    }

    // 地区大 Boss（1-3 / 2-3）掉落破境丹
    if (L.index === 3 || L.index === 6) {
      addMaterial(save, 'breakthrough_pill', 1)
    }

    // 记录
    const rec = save.cleared[L.id] || { clears: 0, bestMs: 1e9, bestRank: 'C' }
    rec.clears++
    rec.bestMs = Math.min(rec.bestMs, ms)
    const order = ['C', 'B', 'A', 'S']
    if (order.indexOf(rank) > order.indexOf(rec.bestRank)) rec.bestRank = rank
    save.cleared[L.id] = rec
    saveGame(currentUser(), save)

    if (leveled > 0) play('levelup')
    else play('clear')

    const mm = Math.floor(ms / 60000)
    const ss = Math.floor((ms % 60000) / 1000)
    const totalExp = this.earnedExp + bonusExp
    const totalGold = this.earnedGold + bonusGold

    const rows = [
      { k: '用时', v: `${mm}:${String(ss).padStart(2, '0')}` },
      { k: '斩敌', v: `${this.killCount}` },
      { k: '修为', v: `+${totalExp}`, up: leveled ? `等级提升 ${before} → ${save.level}` : '' },
      { k: '灵石', v: `+${totalGold}` }
    ]
    if (L.index === 3 || L.index === 6) rows.push({ k: '秘材', v: '破境丹 ×1' })

    const nextLevel = L.index < LEVELS.length ? LEVELS[L.index] : null

    showResult({
      title: L.name,
      sub: `${L.sub}`,
      rank,
      rows,
      drop: dropInfo,
      hasNext: !!nextLevel
    }, {
      onRetry: () => this.scene.restart({ level: L }),
      onNext: () => { if (nextLevel) this.scene.restart({ level: nextLevel }) },
      onMap: () => this.scene.start('Map')
    })
  }

  // 背包上限 24，满了就地折价
  pushBag(save, item) {
    if (!Array.isArray(save.bag)) save.bag = []
    if (save.bag.length >= 24) return false
    save.bag.push(item)
    return true
  }

  // ---------------- 特效 API ----------------
  shake(dur, intensity) {
    this.cameras.main.shake(dur, intensity)
  }

  // 攻击令牌：最多两只怪同时出手，其余绕着等
  requestAttackSlot(e) {
    if (this.attackSlots.has(e)) return true
    if (this.attackSlots.size >= this.maxAttackers) return false
    this.attackSlots.add(e)
    return true
  }

  releaseAttackSlot(e) {
    this.attackSlots.delete(e)
  }

  damageVignette() {
    if (this.hud) this.hud.flash()
  }

  _oldVignette() {
    if (this._vignette) return
    const g = this.add.graphics().setScrollFactor(0).setDepth(65)
    g.lineStyle(26, 0x8c1f16, 0.5)
    g.strokeRect(0, 0, VIEW_W, VIEW_H)
    g.lineStyle(10, 0xc53a2a, 0.35)
    g.strokeRect(0, 0, VIEW_W, VIEW_H)
    this._vignette = g
    this.tweens.add({
      targets: g, alpha: 0, duration: 420,
      onComplete: () => { g.destroy(); this._vignette = null }
    })
  }

  hitStop(ms) {
    this.freezeEnd = Math.max(this.freezeEnd, this.time.now + ms)
  }

  floatText(x, y, text, color = '#ffffff', scale = 1, crit = false) {
    const t = this.add.text(x, y, text, {
      fontFamily: FONT,
      fontSize: crit ? '19px' : '15px',
      color,
      stroke: '#0a0c0b',
      strokeThickness: 3
    }).setOrigin(0.5).setDepth(50).setScale(scale).setResolution(ZOOM)

    this.tweens.add({
      targets: t,
      y: y - (crit ? 34 : 26),
      alpha: 0,
      scale: scale * (crit ? 1.25 : 1.05),
      duration: crit ? 700 : 560,
      ease: 'Quad.easeOut',
      onComplete: () => t.destroy()
    })
  }

  hitSpark(x, y, crit = false, n = crit ? 10 : 6) {
    if (crit) {
      this.fxStar(x, y, 0xffe6a0, 1.25, 260)
      // 暴击镜头脉冲（防抖：上次脉冲未完不叠加）
      const cam = this.cameras.main
      if (!this._zooming && cam) {
        this._zooming = true
        this.tweens.add({
          targets: cam, zoom: ZOOM * 1.028, duration: 55, yoyo: true, ease: 'Quad.easeOut',
          onComplete: () => { cam.setZoom(ZOOM); this._zooming = false }
        })
      }
    }
    const flash = this.add.image(x, y, 'fx_dot')
      .setDepth(45).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(crit ? 2.6 : 1.7).setAlpha(0.95)
    this.tweens.add({
      targets: flash, scale: crit ? 5 : 3.2, alpha: 0, duration: 200,
      ease: 'Quad.easeOut', onComplete: () => flash.destroy()
    })
    if (crit) {
      const imp = this.add.image(x, y, 'fx_impact')
        .setDepth(45).setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.35).setAlpha(0.9)
      this.tweens.add({
        targets: imp, scale: 0.9, alpha: 0, duration: 260,
        ease: 'Quad.easeOut', onComplete: () => imp.destroy()
      })
    }
    for (let i = 0; i < n; i++) {
      const s = this.add.image(x, y, 'spark').setDepth(45)
      s.setScale(Phaser.Math.FloatBetween(0.5, crit ? 1.8 : 1.1))
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2)
      const d = Phaser.Math.Between(crit ? 24 : 14, crit ? 56 : 34)
      this.tweens.add({
        targets: s,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        alpha: 0,
        scale: 0,
        duration: Phaser.Math.Between(180, 340),
        ease: 'Quad.easeOut',
        onComplete: () => s.destroy()
      })
    }
  }

  ring(x, y, scale = 1, color = 0xffe0a8) {
    const r = this.add.image(x, y, 'fx_shock')
      .setDepth(44).setTint(color).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.12 * scale, 0.12 * scale)
    this.tweens.add({
      targets: r,
      scaleX: 0.9 * scale, scaleY: 0.62 * scale,
      alpha: 0,
      duration: 420, ease: 'Quad.easeOut', onComplete: () => r.destroy()
    })
  }

  skySwordImpact(x, y) {
    this.fxPillar(x, y, 0x79cfff, 270, 260, 0.6)
    this.fxCrack(x, y + 2, 0x72b8f7, 1.65, 780, 0.82)
    this.ring(x, y - 3, 2.35, 0x6fc8ff)
    this.hitSpark(x, y - 10, true, 12)
    this.fxEmbers(x, y - 6, 15, 0x79caff, 125, 92)
  }

  dashTrail(p) {
    const img = this.add.image(p.x, p.y - 26, 'player')
      .setDepth(12).setAlpha(0.34).setTint(0x8ff0c8)
      .setFlipX(p.facing < 0).setScale(p.scaleX, p.scaleY)
    this.tweens.add({
      targets: img, alpha: 0, duration: 220, onComplete: () => img.destroy()
    })
  }

  dust(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      const d = this.add.circle(x + Phaser.Math.Between(-14, 14), y - 2, Phaser.Math.Between(1, 3), 0x8fa89b, 0.5)
        .setDepth(14)
      this.tweens.add({
        targets: d,
        x: d.x + Phaser.Math.Between(-26, 26),
        y: d.y - Phaser.Math.Between(4, 22),
        alpha: 0,
        duration: Phaser.Math.Between(280, 520),
        onComplete: () => d.destroy()
      })
    }
  }

  slashArc(x, y, dir, scale = 1) {
    const img = this.add.image(x, y, 'fx_slash').setDepth(46).setBlendMode(Phaser.BlendModes.ADD)
    img.setFlipX(dir < 0).setScale(scale * 0.5)
    this.tweens.add({
      targets: img, alpha: 0, scale: scale, duration: 180,
      onComplete: () => img.destroy()
    })
  }

  // ---------------- 技能特效工具箱 ----------------
  // 统一约定：白色贴图 + ADD 混合 + tint 染色，所以每张素材只画形状
  fxSoft(x, y, color = 0xffffff, scale = 1, dur = 300, alpha = 0.9) {
    const o = this.add.image(x, y, 'fx_soft').setDepth(45)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color).setAlpha(alpha).setScale(scale)
    this.tweens.add({
      targets: o, alpha: 0, scale: scale * 1.9, duration: dur,
      ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  fxStar(x, y, color = 0xffffff, scale = 1, dur = 240, rot = 0) {
    const o = this.add.image(x, y, 'fx_star').setDepth(47)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color)
      .setScale(scale * 0.35).setRotation(rot).setAlpha(0.95)
    this.tweens.add({
      targets: o, scale, alpha: 0, rotation: rot + 0.7, duration: dur,
      ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  // 空气环（squash 压扁成地面环）
  fxRingAir(x, y, color = 0xffffff, from = 0.25, to = 1.1, dur = 340, alpha = 0.9, squash = 1, delay = 0) {
    const o = this.add.image(x, y, 'fx_ring').setDepth(44)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color).setAlpha(alpha)
      .setScale(from, from * squash)
    this.tweens.add({
      targets: o, scaleX: to, scaleY: to * squash, alpha: 0, duration: dur, delay,
      ease: 'Cubic.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  // 速度线
  fxStreak(x, y, angle, len, color = 0xffffff, dur = 240, thick = 0.55) {
    const o = this.add.image(x, y, 'fx_streak').setDepth(46)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color)
      .setRotation(angle).setAlpha(0.9)
      .setScale((len / 96) * this._sx(), thick)
    this.tweens.add({
      targets: o,
      x: x + Math.cos(angle) * len * 0.55,
      y: y + Math.sin(angle) * len * 0.55,
      alpha: 0, scaleX: o.scaleX * 1.6, duration: dur,
      ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  // 碎屑（受重力，落地即消失）
  fxDebris(x, y, n = 8, colors = [0xffffff], spread = 70, up = 150, size = 1) {
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length]
      const w = Phaser.Math.Between(3, 7) * size
      const h = Phaser.Math.Between(3, 7) * size
      const s = this.add.rectangle(x + Phaser.Math.Between(-8, 8), y, w, h, c, 1)
        .setDepth(43).setAngle(Phaser.Math.Between(0, 360))
      const vx = Phaser.Math.FloatBetween(-1, 1) * spread
      const vy = -Phaser.Math.FloatBetween(0.4, 1) * up
      this.tweens.add({
        targets: s,
        x: s.x + vx,
        y: s.y + vy + Phaser.Math.FloatBetween(30, 90),
        angle: s.angle + Phaser.Math.Between(-240, 240),
        alpha: 0,
        duration: Phaser.Math.Between(380, 720),
        ease: 'Quad.easeIn',
        onComplete: () => s.destroy()
      })
    }
  }

  // 地面裂纹贴花
  fxCrack(x, y, color = 0xd8c39a, scale = 1, dur = 900, alpha = 0.75) {
    const o = this.add.image(x, y, 'fx_crack').setDepth(7)
      .setTint(color).setAlpha(alpha).setScale(scale * 0.5)
    this.tweens.add({
      targets: o, scale: scale * 1.15, alpha: 0, duration: dur,
      ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  // 光柱（从地面往上）
  fxPillar(x, y, color = 0xffe0a8, h = 220, dur = 420, w = 1) {
    const o = this.add.image(x, y, 'fx_pillar').setOrigin(0.5, 1).setDepth(42)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color).setAlpha(1)
      .setScale(w, 0.2)
    this.tweens.add({
      targets: o, scaleY: h / 256, alpha: { from: 1, to: 0 },
      duration: dur, ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  // 法阵（旋转扩散）
  fxRune(x, y, color = 0xffd9a0, scale = 1, dur = 700, spin = 1.2, alpha = 0.85) {
    const o = this.add.image(x, y, 'fx_rune').setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color).setAlpha(alpha)
      .setScale(scale * 0.35, scale * 0.35 * 0.5)
    this.tweens.add({
      targets: o, scaleX: scale, scaleY: scale * 0.5, rotation: spin,
      alpha: 0, duration: dur, ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  fxSmoke(x, y, color = 0x8fa89b, scale = 1, dur = 520, alpha = 0.5) {
    const o = this.add.image(x, y, 'fx_smoke').setDepth(41)
      .setTint(color).setAlpha(alpha).setScale(scale * 0.5)
    this.tweens.add({
      targets: o, scale: scale * 1.5, y: y - 26, alpha: 0,
      duration: dur, ease: 'Quad.easeOut', onComplete: () => o.destroy()
    })
    return o
  }

  // 火星 / 余烬
  fxEmbers(x, y, n = 8, color = 0xffa04a, spread = 70, up = 120) {
    for (let i = 0; i < n; i++) {
      const o = this.add.image(x + Phaser.Math.Between(-10, 10), y + Phaser.Math.Between(-8, 8), 'fx_dot')
        .setDepth(46).setBlendMode(Phaser.BlendModes.ADD).setTint(color)
        .setScale(Phaser.Math.FloatBetween(0.2, 0.7)).setAlpha(0.95)
      this.tweens.add({
        targets: o,
        x: o.x + Phaser.Math.FloatBetween(-1, 1) * spread,
        y: o.y - Phaser.Math.FloatBetween(0.3, 1) * up,
        alpha: 0, scale: 0,
        duration: Phaser.Math.Between(360, 760), ease: 'Quad.easeOut',
        onComplete: () => o.destroy()
      })
    }
  }

  // 放射状冲击线：命中点向外炸开的短线，读起来最有打击感
  fxBurst(x, y, color = 0xffffff, n = 8, radius = 70, dur = 260) {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Phaser.Math.FloatBetween(-0.2, 0.2)
      const len = radius * Phaser.Math.FloatBetween(0.7, 1.15)
      const o = this.add.image(x, y, 'fx_streak').setDepth(48)
        .setBlendMode(Phaser.BlendModes.ADD).setTint(color)
        .setRotation(a).setAlpha(0.95)
        .setScale((len / 96) * 0.9, Phaser.Math.FloatBetween(0.35, 0.7))
      this.tweens.add({
        targets: o,
        x: x + Math.cos(a) * len * 0.8,
        y: y + Math.sin(a) * len * 0.8,
        alpha: 0, scaleX: o.scaleX * 1.5, duration: dur,
        ease: 'Quad.easeOut', onComplete: () => o.destroy()
      })
    }
  }

  // 屏幕色染（比 cameras.flash 柔和，用来点一下技能属性色）
  screenTint(hex, alpha = 0.16, dur = 260) {
    const g = this.add.graphics().setScrollFactor(0).setDepth(60)
    g.fillStyle(hex, alpha)
    g.fillRect(scrX(0), scrY(0), VIEW_W, VIEW_H)
    this.tweens.add({ targets: g, alpha: 0, duration: dur, onComplete: () => g.destroy() })
  }

  _sx() { return 1 }

  quake(x, y) {
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 90, () => {
        const r = this.add.image(x, y, 'ring').setTint(0xd8b070).setDepth(13).setScale(0.4, 0.2)
        this.tweens.add({
          targets: r, scaleX: 4 + i, scaleY: 1.6 + i * 0.4, alpha: 0,
          duration: 460, ease: 'Quad.easeOut', onComplete: () => r.destroy()
        })
      })
    }
    this.dust(x, y, 16)
  }

  // ---------------- 普攻编排 ----------------
  // 三段各一套，三个职业各一种"兵器语言"：
  //   体修 = 拳风（短、厚、带土屑）　剑修 = 月牙（长、薄、带剑光）　灵修 = 枪口（点、炸、带火星）
  fxCrescent(x, y, dir, color, { scale = 0.8, rot = 0, dur = 200, alpha = 0.95, flipY = false } = {}) {
    const img = this.add.image(x, y, 'fx_wave').setDepth(46)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(color)
      .setFlipX(dir < 0).setFlipY(flipY)
      .setRotation(rot).setScale(scale * 0.5).setAlpha(alpha)
    this.tweens.add({
      targets: img,
      scaleX: scale * 1.45, scaleY: scale * 1.35,
      rotation: rot + dir * 0.22,
      alpha: 0,
      duration: dur, ease: 'Quad.easeOut',
      onComplete: () => img.destroy()
    })
    return img
  }

  // 出招残影：极短的一帧"分身"，让挥击有位移感
  afterImage(p, color = 0xffffff, alpha = 0.3, dur = 170) {
    if (!p || !p.active) return
    const dir = p.facing || 1
    const img = this.add.image(p.x - dir * 8, p.y, p.texture.key)
      .setOrigin(0.5, 1).setDepth(19)
      .setFlipX(dir < 0).setScale(p.scaleX * 0.97, p.scaleY)
      .setRotation(p.rotation - dir * 0.12).setTint(color).setAlpha(alpha * 0.55)
    this.tweens.add({
      targets: img, alpha: 0, x: p.x - dir * 16, duration: dur,
      onComplete: () => img.destroy()
    })
  }

  castAttackFx(kind, { x = 0, y = 0, dir = 1, main = 0xffe0a8, sub = 0xff8a4a, cls = 'tixiu' } = {}) {
    const up = kind === 'up'
    const air = kind === 'air'
    const stage = kind === 'a1' ? 0 : kind === 'a2' ? 1 : kind === 'a3' ? 2 : 2
    // 上挑 / 下劈用竖直方向的月牙，其余水平
    const baseRot = up ? -Math.PI / 2 : air ? Math.PI / 2 : 0
    const hy = y - (up ? 46 : air ? 10 : 26)

    if (cls === 'tixiu') {
      // 拳：短距离的锥形风压 + 地面土屑
      if (up) {
        this.fxCrescent(x + dir * 26, y - 40, 1, main, { scale: 0.85, rot: baseRot, dur: 190 })
        this.fxEmbers(x + dir * 24, y - 20, 5, sub, 26, 110)
        this.fxStreak(x + dir * 18, y - 30, -Math.PI / 2, 70, main, 200, 0.5)
        return
      }
      if (air) {
        this.fxCrescent(x + dir * 20, y + 4, 1, main, { scale: 0.9, rot: baseRot, dur: 190 })
        this.fxStreak(x + dir * 14, y, Math.PI / 2, 80, main, 200, 0.55)
        this.fxDebris(x + dir * 20, y + 8, 4, [sub, 0x6b5a44], 60, 70, 0.8)
        return
      }
      const reach = stage === 2 ? 66 : stage === 1 ? 50 : 42
      // 拳风主体：一条压缩的风压 + 一道弧
      this.fxStreak(x + dir * (reach * 0.6), hy, dir > 0 ? 0 : Math.PI, reach * 2, main, 170, 1)
      this.fxCrescent(x + dir * (reach * 0.72), hy, dir, main, {
        scale: stage === 2 ? 1.3 : stage === 1 ? 0.98 : 0.76,
        rot: (stage === 1 ? 0.55 : 0.18) * dir,
        dur: 190 + stage * 20
      })
      if (stage === 2) {
        this.fxCrescent(x + dir * (reach * 0.6), hy, dir, 0xffffff, { scale: 0.7, rot: 0.1 * dir, dur: 200, alpha: 0.8 })
      }
      this.fxStar(x + dir * reach, hy, stage === 2 ? 0xffffff : main, stage === 2 ? 1.2 : 0.8, stage === 2 ? 240 : 170)
      if (stage === 2) {
        this.fxBurst(x + dir * reach, hy, main, 8, 62, 240)
        this.fxRingAir(x + dir * reach, hy, sub, 0.15, 0.75, 260, 0.7, 0.7)
        this.fxDebris(x + dir * reach, y - 8, 7, [sub, 0x6b5a44], 80, 130, 1.1)
        this.fxSmoke(x + dir * reach, y - 12, 0x9a8f7a, 0.9, 380, 0.28)
      } else if (stage === 0) {
        this.fxDebris(x + dir * reach, y - 6, 3, [sub], 40, 70, 0.7)
      }
      return
    }

    if (cls === 'jianxiu') {
      // 剑：长月牙 + 剑光拖尾
      if (up) {
        this.fxCrescent(x + dir * 22, y - 46, 1, main, { scale: 1, rot: baseRot, dur: 210 })
        this.fxCrescent(x + dir * 16, y - 30, 1, 0xffffff, { scale: 0.55, rot: baseRot, dur: 170, alpha: 0.8 })
        this.fxStreak(x + dir * 16, y - 30, -Math.PI / 2 + 0.35 * dir, 90, main, 220, 0.4)
        this.fxEmbers(x + dir * 20, y - 26, 5, main, 22, 120)
        return
      }
      if (air) {
        this.fxCrescent(x + dir * 18, y + 6, 1, main, { scale: 1.05, rot: baseRot, dur: 210 })
        this.fxStreak(x + dir * 12, y - 4, Math.PI / 2, 95, main, 220, 0.45)
        return
      }
      if (stage === 2) {
        // 十字斩：主色大月牙 + 反斜的白色细刃，交叉成十
        this.fxCrescent(x + dir * 72, hy, dir, 0x4f93ff, { scale: 1.5, rot: 0.06, dur: 280, alpha: 0.9 })
        this.fxCrescent(x + dir * 66, hy, dir, main, { scale: 1.05, rot: 0.06, dur: 240, alpha: 0.95 })
        this.fxCrescent(x + dir * 52, hy, dir, 0x9fd6ff, { scale: 1.0, rot: 0.78 * dir, dur: 230, alpha: 0.8 })
        this.fxStreak(x + dir * 40, hy, dir > 0 ? 0 : Math.PI, 150, main, 260, 0.55)
        this.fxStar(x + dir * 48, hy, 0xffffff, 1.3, 280)
        this.fxBurst(x + dir * 48, hy, main, 9, 82, 280)
        this.fxDebris(x + dir * 48, y - 8, 6, [main, 0xdff0ff], 90, 130, 0.9)
      } else {
        // 一段正手、二段反手：方向和倾角相反
        const rot = stage === 0 ? 0.14 * dir : -0.42 * dir
        this.fxCrescent(x + dir * 60, hy, dir, 0x4f93ff, {
          scale: stage === 0 ? 1.15 : 1.32, rot, dur: 230, alpha: 0.9
        })
        this.fxCrescent(x + dir * 56, hy, dir, main, { scale: stage === 0 ? 0.8 : 0.95, rot, dur: 200, alpha: 0.95 })
        this.fxStreak(x + dir * 24, hy + (stage === 0 ? -6 : 8), dir > 0 ? 0.12 * dir : Math.PI, 110, main, 220, 0.42)
        if (stage === 1) {
          this.fxStreak(x + dir * 24, hy - 8, dir > 0 ? -0.34 * dir : Math.PI, 96, main, 220, 0.32)
        }
      }
      return
    }

    // 灵修：杖头出膛
    if (up) {
      this.fxSoft(x + dir * 20, y - 44, main, 0.5, 200, 0.9)
      this.fxStar(x + dir * 20, y - 44, main, 0.6, 160)
      this.fxEmbers(x + dir * 20, y - 44, 5, sub, 24, 90)
      return
    }
    const mx = x + dir * 24
    const my = y - (air ? 30 : 36)
    if (stage === 2) {
      // 蓄力大灵矢：更大的枪口 + 一圈小法阵 + 爆点
      this.fxSoft(mx, my, main, 1.1, 320, 0.95)
      this.fxStar(mx, my, 0xfff0d0, 1.15, 240)
      this.fxRingAir(mx, my, main, 0.1, 0.5, 220, 0.8, 1)
      this.fxBurst(mx, my, sub, 8, 54, 240)
      this.fxEmbers(mx, my, 9, sub, 54, 90)
    } else {
      this.fxSoft(mx, my, main, stage === 0 ? 0.5 : 0.62, 220, 0.9)
      this.fxStar(mx, my, main, stage === 0 ? 0.6 : 0.72, 160)
      this.fxEmbers(mx, my, stage === 0 ? 3 : 5, sub, 28, 70)
    }
  }

  // ---------------- 技能编排：一个技能 = 一组叠加的特效 ----------------
  // main / sub 是职业的属性色，由 Player 从 CLASSES[cls].fx 传进来
  castFx(id, { x, y, dir = 1, main = 0xffe0a8, sub = 0xff8a4a } = {}) {
    const gy = GROUND_Y
    switch (id) {
      // ===== 体修（土）=====
      case 'bengshan': {
        for (let i = 0; i < 4; i++) {
          const wx = x + dir * (34 + i * 46)
          const w = this.add.image(wx, y - 30, 'fx_wave')
            .setDepth(46).setBlendMode(Phaser.BlendModes.ADD).setTint(i === 0 ? 0xffffff : main)
            .setFlipX(dir < 0).setScale(0.55 + i * 0.06).setAlpha(0.95)
          this.tweens.add({
            targets: w, x: wx + dir * 62, scale: 1.35 + i * 0.1, alpha: 0,
            duration: 260 + i * 80, ease: 'Quad.easeOut', onComplete: () => w.destroy()
          })
        }
        const hx = x + dir * 92
        this.fxStar(hx, y - 38, main, 1.5, 300)
        this.fxBurst(hx, y - 34, main, 9, 84, 300)
        this.fxRingAir(hx, y - 34, sub, 0.25, 1.15, 340, 0.85, 0.62)
        this.fxRingAir(hx, y - 40, 0xffffff, 0.15, 0.6, 200, 0.8, 1)
        for (let i = 0; i < 4; i++) {
          this.fxStreak(x + dir * 30, y - 22 - i * 12, dir > 0 ? 0 : Math.PI, 110, main, 300, 0.5)
        }
        this.fxDebris(hx, y - 10, 13, [sub, 0x6b5a44, main, 0x3d3428], 110, 200, 1.35)
        this.fxSmoke(hx, y - 16, 0x9a8f7a, 1.5, 520, 0.4)
        this.fxSmoke(hx - dir * 30, y - 10, 0x8a7f6a, 1.2, 460, 0.3)
        break
      }
      case 'zhendi': {
        for (let i = 0; i < 3; i++) {
          this.time.delayedCall(i * 85, () => {
            const r = this.add.image(x, gy, 'fx_shock')
              .setDepth(44).setBlendMode(Phaser.BlendModes.ADD).setTint(main)
              .setScale(0.3, 0.18).setAlpha(0.95)
            this.tweens.add({
              targets: r, scaleX: 2.1 + i * 1.1, scaleY: 0.9 + i * 0.55, alpha: 0,
              duration: 520, ease: 'Quad.easeOut', onComplete: () => r.destroy()
            })
          })
        }
        this.fxCrack(x, gy + 5, main, 2.6, 1200, 0.85)
        this.fxCrack(x - 46, gy + 3, main, 1.3, 900, 0.6)
        this.fxCrack(x + 52, gy + 3, main, 1.3, 900, 0.6)
        this.fxDebris(x, gy - 4, 22, [0x6b5a44, sub, 0x3d3428, main], 220, 270, 1.6)
        this.fxDebris(x, gy - 4, 10, [main], 260, 130, 1)
        this.fxSmoke(x - 52, gy - 12, 0x8a7f6a, 1.9, 660, 0.42)
        this.fxSmoke(x + 52, gy - 12, 0x8a7f6a, 1.9, 660, 0.42)
        // 两侧被震起来的尘柱
        this.fxPillar(x - 54, gy, 0x7a6f5a, 110, 520, 1.5)
        this.fxPillar(x + 54, gy, 0x7a6f5a, 110, 520, 1.5)
        this.fxStar(x, gy - 34, main, 2, 380)
        this.fxBurst(x, gy - 26, main, 12, 110, 380)
        this.screenTint(sub, 0.12, 260)
        break
      }
      case 'tieshankao': {
        for (let i = 0; i < 6; i++) {
          this.fxStreak(x - dir * 18, y - 18 - i * 9, dir > 0 ? Math.PI : 0, 90, main, 260, 0.4)
        }
        this.fxRingAir(x + dir * 34, y - 32, sub, 0.2, 0.85, 300, 0.8, 0.8)
        this.fxDebris(x + dir * 44, y - 12, 9, [sub, 0x6b5a44], 130, 160)
        this.fxSmoke(x + dir * 32, y - 18, 0x9a8f7a, 1.15, 480, 0.3)
        break
      }
      case 'jingang': {
        this.fxRune(x, gy + 3, main, 2.4, 1100, 1.8)
        this.fxPillar(x, gy, main, 240, 620, 1.7)
        this.fxRingAir(x, y - 28, main, 0.2, 1.5, 480, 0.95, 1)
        this.fxRingAir(x, y - 28, sub, 0.3, 1.05, 620, 0.75, 1, 90)
        // 护罩展开：一圈短刺向外顶
        this.fxBurst(x, y - 30, main, 10, 70, 420)
        this.fxStar(x, y - 34, 0xfff2d0, 1.6, 360)
        this.fxEmbers(x, y - 32, 16, main, 46, 110)
        break
      }
      case 'budong': {
        this.screenTint(0x181004, 0.36, 580)
        this.fxRune(x, gy + 3, main, 3.2, 1600, 2.6, 1)
        this.fxRune(x, gy + 3, sub, 2.3, 1300, -2.2, 0.7)
        this.fxPillar(x, gy, main, 330, 900, 2.4)
        this.fxPillar(x, gy, 0xfff4d8, 280, 620, 1.1)
        for (let i = 0; i < 3; i++) {
          this.fxRingAir(x, y - 30, i === 0 ? 0xffffff : main, 0.18, 1.6 + i * 0.5, 700, 0.9, 1, i * 110)
        }
        this.fxBurst(x, y - 34, main, 14, 150, 520)
        this.fxStar(x, y - 46, 0xfff6e0, 2.6, 520)
        this.fxEmbers(x, y - 30, 24, main, 90, 220)
        this.fxCrack(x, gy + 5, main, 2.2, 1400, 0.7)
        this.screenTint(main, 0.13, 520)
        break
      }

      // ===== 剑修（金）=====
      case 'jianqi': {
        this.fxStar(x + dir * 26, y - 36, main, 0.95, 200)
        for (let i = 0; i < 3; i++) {
          this.fxStreak(x + dir * 30, y - 26 - i * 10, dir > 0 ? 0 : Math.PI, 72, main, 200, 0.35)
        }
        this.fxRingAir(x + dir * 34, y - 36, main, 0.15, 0.6, 220, 0.7, 0.6)
        break
      }
      case 'yujian': {
        for (let i = 0; i < 4; i++) {
          this.time.delayedCall(i * 45, () => {
            const wx = x + dir * (24 + i * 46)
            const w = this.add.image(wx, y - 30 - i * 3, 'fx_wave')
              .setDepth(46).setBlendMode(Phaser.BlendModes.ADD).setTint(main)
              .setFlipX(dir < 0).setScale(0.42).setAlpha(0.8)
            this.tweens.add({
              targets: w, alpha: 0, scaleX: 0.75, duration: 280, onComplete: () => w.destroy()
            })
            this.fxStreak(wx, y - 30, dir > 0 ? 0 : Math.PI, 80, main, 240, 0.3)
          })
        }
        this.time.delayedCall(180, () => {
          this.fxStar(x + dir * 200, y - 34, main, 1.2, 300, 0.4)
          this.fxRingAir(x + dir * 200, y - 34, main, 0.2, 0.85, 320, 0.75)
        })
        break
      }
      case 'wanjian': {
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI * 2 * i) / 6
          const w = this.add.image(x + Math.cos(a) * 20, y - 30 + Math.sin(a) * 12, 'fx_wave')
            .setDepth(46).setBlendMode(Phaser.BlendModes.ADD).setTint(main)
            .setRotation(a + Math.PI / 2).setScale(0.32).setAlpha(0.95)
          this.tweens.add({
            targets: w,
            x: x + Math.cos(a + 2.6) * 88,
            y: y - 30 + Math.sin(a + 2.6) * 52,
            rotation: a + Math.PI / 2 + 2.6,
            alpha: 0, scale: 0.55,
            duration: 900, ease: 'Sine.easeOut', onComplete: () => w.destroy()
          })
        }
        this.fxRune(x, gy + 3, main, 1.9, 900, 2.6)
        this.fxRingAir(x, y - 30, main, 0.3, 1.15, 540, 0.8)
        break
      }
      case 'jianxin': {
        this.fxPillar(x, y + 8, main, 265, 500, 0.95)
        for (let i = 0; i < 3; i++) {
          this.fxRingAir(x, y - 32, main, 1.7, 0.25, 430, 0.85, 1, i * 80)
        }
        this.fxStar(x, y - 42, 0xffffff, 1.45, 380)
        this.fxEmbers(x, y - 32, 14, main, 30, 120)
        break
      }
      case 'tianwai': {
        this.screenTint(0x040a16, 0.44, 680)
        const swordTex = this.textures.exists('fx_sword') ? 'fx_sword' : 'fx_streak'
        // 纵横交错的全屏剑痕裂空
        for (let i = 0; i < 6; i++) {
          this.time.delayedCall(i * 65, () => {
            const sx = x + dir * (40 + i * 26) + Phaser.Math.Between(-60, 60)
            const sy = y - 40 + Phaser.Math.Between(-50, 30)
            const ang = (i % 2 === 0 ? 0.52 : -0.48) + Phaser.Math.FloatBetween(-0.18, 0.18)
            this.fxStreak(sx, sy, ang, 240, i % 2 === 0 ? 0xffffff : main, 280, 0.65)
          })
        }
        // 天外飞剑齐射
        for (let i = 0; i < 8; i++) {
          const dx = x - dir * 60 + dir * i * 32 + Phaser.Math.Between(-10, 10)
          this.time.delayedCall(i * 50, () => {
            const s = this.add.image(dx - dir * 50, -24, swordTex)
              .setDepth(48).setBlendMode(Phaser.BlendModes.ADD).setTint(main)
              .setRotation(Math.PI / 2 - 0.18 * dir).setScale(0.75).setAlpha(0.96)
            this.tweens.add({
              targets: s, x: dx, y: GROUND_Y - 26, alpha: 0.15, duration: 180,
              ease: 'Quad.easeIn',
              onComplete: () => {
                this.fxStar(dx, GROUND_Y - 30, 0xffffff, 0.95, 220)
                this.fxStreak(dx, GROUND_Y - 36, Math.PI / 2, 110, main, 260, 0.35)
                s.destroy()
              }
            })
          })
        }
        for (let i = 0; i < 5; i++) {
          this.time.delayedCall(180 + i * 70, () => {
            const cx = x + Phaser.Math.Between(-120, 120)
            this.fxStar(cx, GROUND_Y - 30, main, 1, 260)
            this.fxBurst(cx, GROUND_Y - 30, main, 6, 60, 260)
            this.fxDebris(cx, GROUND_Y - 6, 4, [main, 0xdff0ff], 70, 120, 0.9)
          })
        }
        break
      }

      // ===== 灵修（火）=====
      case 'lingshi': {
        this.fxSoft(x + dir * 24, y - 36, main, 0.55, 220, 0.9)
        this.fxStar(x + dir * 24, y - 36, main, 0.6, 160)
        this.fxEmbers(x + dir * 24, y - 36, 4, sub, 30, 60)
        break
      }
      case 'lingbao': {
        const bx = x
        this.fxRune(bx, gy + 3, sub, 1.5, 500, 2.2, 0.8)
        this.fxSoft(bx, y - 32, main, 1.7, 430, 0.95)
        this.fxRingAir(bx, y - 32, sub, 0.2, 1.15, 380, 0.9, 0.85)
        this.fxRingAir(bx, y - 32, main, 0.3, 1.55, 500, 0.6, 0.5, 80)
        this.fxEmbers(bx, y - 32, 18, sub, 140, 160)
        this.fxEmbers(bx, y - 32, 8, main, 90, 210)
        this.fxSmoke(bx, y - 32, 0x6b3a2a, 1.5, 540, 0.42)
        this.fxPillar(bx - 26, gy, sub, 120, 480, 1.3)
        this.fxPillar(bx + 26, gy, sub, 150, 520, 1.5)
        this.fxBurst(bx, y - 32, main, 10, 96, 320)
        this.fxStar(bx, y - 34, 0xfff0d0, 1.5, 280)
        this.screenTint(sub, 0.15, 280)
        break
      }
      case 'shanxian': {
        for (let i = 0; i < 7; i++) {
          const sx = x + Phaser.Math.Between(-10, 10)
          this.fxStreak(sx, y - 26 + Phaser.Math.Between(-22, 22), Math.PI / 2, 62, main, 320, 0.5)
        }
        this.fxSmoke(x, y - 28, sub, 1.2, 420, 0.45)
        const tx = x + dir * 220
        this.time.delayedCall(60, () => {
          this.fxRingAir(tx, y - 28, main, 0.15, 0.95, 330, 0.9)
          this.fxStar(tx, y - 32, main, 1.15, 240)
          this.fxEmbers(tx, y - 28, 9, sub, 55, 95)
          this.fxSoft(tx, y - 28, main, 0.95, 300, 0.8)
        })
        break
      }
      case 'yinling': {
        // 三个火灵绕着角色转 8 秒
        const dur = 8000
        for (let i = 0; i < 3; i++) {
          const o = this.add.image(x, y - 34, 'fx_soft')
            .setDepth(47).setBlendMode(Phaser.BlendModes.ADD).setTint(main)
            .setScale(0.44).setAlpha(0.9)
          const ph = (Math.PI * 2 * i) / 3
          this.tweens.addCounter({
            from: 0, to: Math.PI * 4,
            duration: dur,
            onUpdate: (tw) => {
              if (!o.active || !this.player) return
              const a = tw.getValue() + ph
              o.x = this.player.x + Math.cos(a) * 36
              o.y = this.player.y - 36 + Math.sin(a) * 15
              o.setAlpha(0.45 + Math.abs(Math.sin(a * 2)) * 0.5)
            },
            onComplete: () => o.destroy()
          })
        }
        this.time.addEvent({
          delay: 280, repeat: 26,
          callback: () => { if (this.player?.active) this.fxEmbers(this.player.x, this.player.y - 22, 2, main, 26, 70) }
        })
        this.fxRune(x, gy + 3, main, 1.7, 820, 1.4)
        break
      }
      case 'wanling': {
        this.screenTint(0x1c0602, 0.38, 600)
        this.fxRune(x, gy + 3, main, 2.6, 1400, -2, 0.9)
        this.fxPillar(x, y + 8, main, 300, 760, 1.8)
        this.fxPillar(x, y + 8, 0xfff0d0, 250, 520, 0.8)
        this.fxRingAir(x, y - 32, main, 0.3, 2.3, 700, 0.95)
        this.fxRingAir(x, y - 32, 0xffffff, 0.2, 1.2, 480, 0.8)
        this.fxBurst(x, y - 34, main, 14, 140, 520)
        this.fxStar(x, y - 40, 0xfff4dc, 2.2, 460)
        // 天降灵光：从第一帧就开始砸，越砸越密
        for (let i = 0; i < 12; i++) {
          this.time.delayedCall(i * 62, () => {
            const cx = x + Phaser.Math.Between(-190, 190)
            const s = this.add.image(cx, -20, 'fx_streak')
              .setDepth(48).setBlendMode(Phaser.BlendModes.ADD).setTint(main)
              .setRotation(Math.PI / 2).setScale(0.55, 1.5).setAlpha(0.95)
            this.tweens.add({
              targets: s, y: GROUND_Y - 40, alpha: 0.1, duration: 170,
              ease: 'Quad.easeIn',
              onComplete: () => {
                this.fxStar(cx, GROUND_Y - 34, main, 0.95, 250)
                this.fxPillar(cx, GROUND_Y, main, 140, 380, 0.85)
                this.fxEmbers(cx, GROUND_Y - 22, 5, main, 36, 150)
                s.destroy()
              }
            })
          })
        }
        break
      }
      default:
        break
    }
  }

  blink(enemy, player) {
    this.ring(enemy.x, enemy.y - enemy.artH / 2, 1.2, 0x9fd8ff)
    const behind = player.x + (player.facing > 0 ? -58 : 58)
    enemy.x = behind
    enemy.facing = player.facing > 0 ? 1 : -1
    this.ring(enemy.x, enemy.y - enemy.artH / 2, 1.2, 0x9fd8ff)
    play('dash')
  }

  // 攻击预警：彻底移除大面积地面红框，统一使用头顶警示符号 + Boss 蓄力聚气微光
  makeTelegraph(enemy, move) {
    const g = this.add.graphics().setDepth(22)
    const warn = this.add.graphics().setDepth(43)
    g._warn = warn
    g._move = move
    if (enemy.isBoss && move.superArmor) play('boss_warn')
    return g
  }

  updateTelegraph(g, enemy, move, p) {
    g.clear()
    const warn = g._warn
    if (warn) this.drawWarnMark(warn, enemy, p, !!move.projectile, !!move.superArmor)

    // Boss 招式起手：在身周绘制不遮挡视野的聚气微光，配合前摇动作读招
    if (enemy.isBoss) {
      this.drawBossChargeAura(g, enemy, p, !!move.superArmor)
    }
  }

  drawBossChargeAura(g, enemy, p, superArmor) {
    const cx = enemy.x
    const cy = enemy.y - (enemy.artH || 80) * 0.48
    const col = superArmor ? 0xd98aff : 0xffb35a
    const r = (1 - p * 0.45) * 44 + 14
    g.lineStyle(superArmor ? 2.2 : 1.5, col, 0.25 + p * 0.55)
    g.strokeCircle(cx, cy, r)
    // 4 道向心汇聚的微光束
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + this.time.now * 0.005
      const r0 = r + 14
      const r1 = Math.max(8, r - 6)
      g.lineStyle(1.4, superArmor ? 0xffe4ff : 0xffe4b8, 0.25 + p * 0.5)
      g.lineBetween(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1)
    }
  }

  // 头顶警示：简洁清晰的感叹号；霸体大招用金紫色光环区分
  drawWarnMark(g, enemy, p, ranged, superArmor = false) {
    const x = enemy.x
    const y = enemy.y - enemy.artH - 18
    const pulse = 0.72 + Math.sin(this.time.now / 85) * 0.22 + p * 0.28
    const s = 1 + p * 0.22

    if (superArmor) {
      g.lineStyle(1.5, 0xf5d068, Math.min(0.9, pulse))
      g.strokeCircle(x, y, 11 * s)
    }

    const col = superArmor ? 0xc86aff : (ranged ? 0xffa23a : 0xff4228)
    g.fillStyle(col, Math.min(1, pulse))
    g.fillTriangle(x, y - 9 * s, x - 8 * s, y + 6 * s, x + 8 * s, y + 6 * s)
    g.lineStyle(1, superArmor ? 0xffe885 : 0xfff0d8, 0.9)
    g.strokeTriangle(x, y - 9 * s, x - 8 * s, y + 6 * s, x + 8 * s, y + 6 * s)
    g.fillStyle(0xfff6e0, 0.98)
    g.fillRect(x - 1.1, y - 4.5 * s, 2.2, 6 * s)
    g.fillCircle(x, y + 3.4 * s, 1.2)
  }

  // 落霞谷主「落霞天火」安全区光幕
  showSafeZone(x, dur = 1200) {
    const g = this.add.graphics().setDepth(27)
    g.fillStyle(0x70f0b4, 0.16)
    g.fillRect(x - 54, 40, 108, GROUND_Y - 40)
    g.lineStyle(2, 0xa8ffda, 0.85)
    g.strokeRect(x - 54, 40, 108, GROUND_Y - 40)
    const txt = this.add.text(x, GROUND_Y - 120, '安全区', {
      fontFamily: FONT, fontSize: '11px', color: '#b4ffde', stroke: '#0b1d15', strokeThickness: 3
    }).setOrigin(0.5).setDepth(28)
    this.time.delayedCall(dur + 200, () => { g.destroy(); txt.destroy() })
  }

  // 谷蟒王「毒液池」
  spawnVenomPool(x, y, dmgPerTick = 12, dur = 5000) {
    const g = this.add.graphics().setDepth(12)
    g.fillStyle(0x6fd848, 0.34)
    g.fillEllipse(x, y - 2, 130, 18)
    g.lineStyle(1.5, 0xa8ff7a, 0.7)
    g.strokeEllipse(x, y - 2, 130, 18)
    const ev = this.time.addEvent({
      delay: 750,
      repeat: Math.floor(dur / 750),
      callback: () => {
        if (!this.player || this.player.dead) return
        if (Math.abs(this.player.x - x) <= 64 && this.player.y >= y - 24) {
          this.player.applyPoison?.(2000, dmgPerTick)
        }
      }
    })
    this.time.delayedCall(dur, () => { ev.remove(false); g.destroy() })
  }

  // 弹道：owner = 'enemy' 打玩家，'player' 打敌人（灵矢 / 剑气斩）
  spawnProjectile({ x, y, dir, angle = 0, speed, damage, owner, color = 0xff8a3a, pierce = 0, crit = false, knock = 60, radius = 7, shape = 'orb', poise = 10, homing = false, slow = 0, poison = false }) {
    const isPlayer = owner === 'player'
    let img
    if (shape === 'wave') {
      // 剑气：弯月贴图，飞出去的时候轻微张开
      img = this.add.image(x, y, 'fx_wave').setDepth(30)
        .setBlendMode(Phaser.BlendModes.ADD).setTint(color)
        .setFlipX(dir < 0).setScale(0.8).setAlpha(0.98)
      this.tweens.add({ targets: img, scaleX: 1.05, scaleY: 0.9, duration: 320 })
    } else {
      img = this.add.circle(x, y, radius, color, 0.95).setDepth(30)
      if (isPlayer) {
        img.setBlendMode(Phaser.BlendModes.ADD)
        img.setScale(1.7, 0.8)
      }
    }
    const glow = this.add.circle(x, y, radius * 2.4, color, isPlayer ? 0.28 : 0.24).setDepth(29)
    if (isPlayer) glow.setBlendMode(Phaser.BlendModes.ADD)
    const p = {
      img, glow, x, y, color, shape, speed,
      vx: Math.cos(angle) * dir * speed,
      vy: Math.sin(angle) * speed,
      dir, damage, life: 2600, owner, pierce, crit, knock, radius, poise, homing, slow, poison,
      trailT: 0,
      hit: new Set()
    }
    this.projectiles.push(p)
    return p
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      p.life -= dt
      // 追踪弹道（赤尾狐王 / 黑风术士）
      if (p.homing && p.owner === 'enemy' && this.player && !this.player.dead) {
        const dx = this.player.x - p.x
        const dy = (this.player.y - 30) - p.y
        const len = Math.max(1, Math.hypot(dx, dy))
        const spd = p.speed || 360
        p.vx = Phaser.Math.Linear(p.vx, (dx / len) * spd, 0.045)
        p.vy = Phaser.Math.Linear(p.vy, (dy / len) * spd, 0.045)
      }
      p.x += p.vx * dt / 1000
      p.y += p.vy * dt / 1000
      p.img.setPosition(p.x, p.y)
      p.glow.setPosition(p.x, p.y)

      // 玩家弹道拖尾
      if (p.owner === 'player') {
        p.trailT += dt
        if (p.trailT > 45) {
          p.trailT = 0
          const d = this.add.image(p.x, p.y, 'fx_dot')
            .setDepth(28).setBlendMode(Phaser.BlendModes.ADD).setTint(p.color || 0xffd9a0)
            .setScale(0.45).setAlpha(0.75)
          this.tweens.add({
            targets: d, alpha: 0, scale: 0.08, duration: 240,
            onComplete: () => d.destroy()
          })
        }
      }

      let dead = p.life <= 0 || p.x < -40 || p.x > this.worldW + 40 || p.y > GROUND_Y + 40

      if (!dead && p.owner === 'enemy') {
        const b = this.player.getBounds()
        if (p.x > b.x && p.x < b.right && p.y > b.y && p.y < b.bottom) {
          this.player.takeDamage(Math.round(p.damage), { fromX: p.x, knock: 150 })
          if (p.slow) this.player.applySlow?.(p.slow)
          if (p.poison) this.player.applyPoison?.(3000, Math.max(5, Math.round(p.damage * 0.25)))
          dead = true
        }
      }

      // 玩家的弹道打敌人，命中后按穿透次数继续飞
      if (!dead && p.owner === 'player') {
        for (const e of this.enemies) {
          if (!e.alive || p.hit.has(e)) continue
          const b = e.getBounds()
          const r = p.radius + 4
          if (p.x < b.x - r || p.x > b.right + r || p.y < b.y - r || p.y > b.bottom + r) continue
          p.hit.add(e)
          const effDef = this.player ? this.player.effectiveDef(e.def) : e.def * COMBAT.defScale
          const dmg = Math.max(1, Math.round(p.damage - effDef))
          e.takeDamage(dmg, { crit: p.crit, fromX: p.x - p.dir * 24, knock: p.knock, stop: 45, poise: p.poise ?? 8 })
          this.hitSpark(p.x, p.y, p.crit, p.crit ? 7 : 4)
          p.pierce -= 1
          if (p.pierce < 0) { dead = true; break }
        }
      }

      if (dead) {
        this.ring(p.x, p.y, 0.5, p.owner === 'player' ? 0xffd9a0 : 0xffb27a)
        p.img.destroy(); p.glow.destroy()
        this.projectiles.splice(i, 1)
      }
    }
  }

  onCombo(n) {
    this.hud?.combo(n)
  }

  onComboReset() {
    this.hud?.combo(0)
  }

  onPlayerDead() {
    if (this.dying) return
    this.dying = true
    this.finished = true
    this.timeScaleFactor = 0.35
    this.shake(400, 0.01)

    this.time.delayedCall(1100, () => {
      showDefeat({
        onRetry: () => this.scene.restart({ level: this.levelData }),
        onMap: () => this.scene.start('Map')
      })
    })
  }

  onUltStart() {
    this.ultGlow = this.add.graphics().setScrollFactor(0).setDepth(2)
    this.ultGlow.fillStyle(0xffcf6a, 0.08)
    this.ultGlow.fillRect(scrX(0), scrY(0), VIEW_W, VIEW_H)
  }

  onUltEnd() {
    if (this.ultGlow) { this.ultGlow.destroy(); this.ultGlow = null }
  }

  toastText(msg) {
    if (this.hud) this.hud.tip(msg)
    else toast(msg, 900)
  }

  showLevelTitle(L) {
    const t = this.add.text(scrX(RENDER_W / 2), scrY(RENDER_H * 0.42), L.name, {
      fontFamily: FONT, fontSize: '22px', color: '#f4ecdc',
      stroke: '#05100c', strokeThickness: 5
    }).setOrigin(0.5).setScrollFactor(0).setDepth(60).setAlpha(0).setResolution(ZOOM)
    const s = this.add.text(scrX(RENDER_W / 2), scrY(RENDER_H * 0.5), L.sub, {
      fontFamily: FONT, fontSize: '11px', color: '#c4bca8',
      stroke: '#05100c', strokeThickness: 3
    }).setOrigin(0.5).setScrollFactor(0).setDepth(60).setAlpha(0).setResolution(ZOOM)

    this.tweens.add({ targets: [t, s], alpha: 1, duration: 500 })
    this.tweens.add({
      targets: [t, s], alpha: 0, delay: 2100, duration: 600,
      onComplete: () => { t.destroy(); s.destroy() }
    })
  }

  waveBanner(text) {
    const t = this.add.text(scrX(RENDER_W / 2), scrY(RENDER_H * 0.25), text, {
      fontFamily: FONT, fontSize: '13px', color: '#c9a227', letterSpacing: 4
    }).setOrigin(0.5).setScrollFactor(0).setDepth(60).setAlpha(0).setResolution(ZOOM)
    this.tweens.add({ targets: t, alpha: 1, y: scrY(RENDER_H * 0.22), duration: 260 })
    this.tweens.add({
      targets: t, alpha: 0, delay: 700, duration: 400, onComplete: () => t.destroy()
    })
  }

  // ---------------- HUD ----------------
  // HUD 已移到 DOM（src/ui/hud.js），这里只做同步
  updateHud() {
    if (!this.hud) return
    this.hud.update(this.player, this.boss, this.save)
  }

}
