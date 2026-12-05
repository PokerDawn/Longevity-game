// 大地图：一张水墨山路图，关卡就是图上的建筑，点建筑进关
// 地标坐标按底图（map2.png）上的三处建筑摆放，换图后调 MARKERS 即可

import Phaser from 'phaser'
import { VIEW_W, VIEW_H, LEVELS, ZOOM } from '../data/gameData.js'
import { loadSave, currentUser, logout, resetSave } from '../core/save.js'
import { toast, clearOverlay } from '../ui/screens.js'
import { showBag, showSkills, showFabao, showFurnace, showLevelPreview } from '../ui/panels.js'
import { play, setMuted, isMuted, unlockAudio, startBgm, setBgmMood } from '../core/audio.js'

const FONT = '"Songti SC", "STSong", serif'

// 九关全景水墨大地图地标（640×360 逻辑视野：左青岚山 / 中落霞谷 / 右黑风林 + 中上【仙山】）
const MARKERS = [
  // 青岚山（1-1 ~ 1-3）
  { x: 68,  y: 266, name: '1-1 山道', region: 1 },
  { x: 122, y: 204, name: '1-2 深谷', region: 1 },
  { x: 174, y: 142, name: '1-3 崖顶', region: 1 },
  // 落霞谷（2-1 ~ 2-3）
  { x: 256, y: 262, name: '2-1 赤岩口', region: 2 },
  { x: 320, y: 198, name: '2-2 毒雾涧', region: 2 },
  { x: 382, y: 140, name: '2-3 丹霞台', region: 2 },
  // 黑风林（3-1 ~ 3-3）
  { x: 462, y: 262, name: '3-1 幽松径', region: 3 },
  { x: 522, y: 198, name: '3-2 枯木泽', region: 3 },
  { x: 572, y: 134, name: '3-3 黑风寨', region: 3 }
]
const XIANSHAN_POS = { x: 320, y: 56 }

export default class MapScene extends Phaser.Scene {
  constructor() {
    super('Map')
  }

  create() {
    clearOverlay()
    this._modalOpen = false
    this.input.enabled = true
    // 文本按 ZOOM 倍分辨率生成（1080p 下 3× 清晰度），避免放大后发糊
    const addText = this.add.text.bind(this.add)
    this.add.text = (x, y, t, st) => addText(x, y, t, st).setResolution(ZOOM)
    this.save = loadSave(currentUser())
    if (!this.save) {
      this.scene.start('Boot')
      return
    }

    // 画布 1280×720 + 相机 2 倍：地图仍按 640×360 设计，画面 1:1 渲染
    this.cameras.main.setZoom(ZOOM)
    this.cameras.main.centerOn(VIEW_W / 2, VIEW_H / 2)

    this.buildBackground()
    this.buildMist()
    this.buildTitlePlaque()
    this.buildMarkers()
    this.buildBottomBar()

    // 从选职业界面切过来时，鼠标抬起事件可能漏进来，先关 260ms 输入再开
    this.inputReady = false
    this.time.delayedCall(260, () => { this.inputReady = true })

    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Boot'))
    this.input.keyboard.on('keydown-B', () => { if (!document.querySelector('.panel-screen')) this.openBag() })
    this.input.keyboard.on('keydown-T', () => { if (!document.querySelector('.panel-screen')) this.openSkills() })
    this.input.keyboard.on('keydown-F', () => { if (!document.querySelector('.panel-screen')) this.openFabao() })
    this.input.keyboard.on('keydown-R', () => { if (!document.querySelector('.panel-screen')) this.openFurnace() })
    this.cameras.main.fadeIn(320, 4, 7, 6)
    startBgm('map')
  }

  // ---------------- 底图 ----------------
  buildBackground() {
    const key = this.textures.exists('bg_map_world_px') ? 'bg_map_world_px'
      : this.textures.exists('bg_map2_px') ? 'bg_map2_px'
        : this.textures.exists('bg_map_px') ? 'bg_map_px' : null

    if (key) {
      const img = this.add.image(VIEW_W / 2, VIEW_H / 2, key)
      const scale = Math.max(VIEW_W / img.width, VIEW_H / img.height)
      img.setScale(scale).setDepth(-30)
    } else {
      this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x1a2620).setDepth(-30)
    }

    // 压暗底图：让画面回到游戏整体的墨色基调，也让地标与文字压得住
    this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x08120e, 0.36)
      .setDepth(-29)

    // 四周压暗（只压边缘，中间保留画面）
    const v = this.add.graphics().setDepth(-25)
    const edge = (n, draw) => {
      for (let i = 0; i < n; i += 2) {
        const a = 0.6 * Math.pow(1 - i / n, 2)
        v.fillStyle(0x040706, a)
        draw(i)
      }
    }
    edge(54, (i) => v.fillRect(0, i, VIEW_W, 2))
    edge(54, (i) => v.fillRect(0, VIEW_H - 2 - i, VIEW_W, 2))
    edge(38, (i) => v.fillRect(i, 0, 2, VIEW_H))
    edge(38, (i) => v.fillRect(VIEW_W - 2 - i, 0, 2, VIEW_H))
  }

  buildMist() {
    if (!this.textures.exists('fogblob')) {
      const fg = this.make.graphics({ add: false })
      fg.fillStyle(0xd6e4de, 0.5)
      fg.fillEllipse(120, 40, 240, 80)
      fg.generateTexture('fogblob', 240, 80)
      fg.destroy()
    }
    this.fogs = []
    for (let i = 0; i < 10; i++) {
      const f = this.add.image(
        Phaser.Math.Between(0, VIEW_W),
        Phaser.Math.Between(120, 320),
        'fogblob'
      )
      f.setAlpha(Phaser.Math.FloatBetween(0.05, 0.13))
      f.setScale(Phaser.Math.FloatBetween(1.6, 3.4), Phaser.Math.FloatBetween(0.5, 1.1))
      f.setDepth(-10)
      f._drift = Phaser.Math.FloatBetween(3, 7) * (Math.random() > 0.5 ? 1 : -1)
      this.fogs.push(f)
    }
  }

  // ---------------- 标题牌 ----------------
  buildTitlePlaque() {
    const c = this.add.container(16, 14).setDepth(10)
    const w = 96, h = 30
    const g = this.add.graphics()
    g.fillStyle(0x0a100d, 0.82)
    g.fillRoundedRect(0, 0, w, h, 3)
    g.lineStyle(1, 0x7b8a7d, 0.6)
    g.strokeRoundedRect(0, 0, w, h, 3)
    c.add(g)

    c.add(this.add.text(10, 15, '问道舆图', {
      fontFamily: FONT, fontSize: '14px', color: '#f0e8d4', letterSpacing: 1
    }).setOrigin(0, 0.5))

    const seal = this.add.graphics()
    seal.fillStyle(0xb4372c, 1)
    seal.fillRoundedRect(w - 20, 8, 13, 13, 2)
    c.add(seal)
    c.add(this.add.text(w - 13.5, 14.5, '道', {
      fontFamily: FONT, fontSize: '8px', color: '#f8eedb'
    }).setOrigin(0.5))
  }

  // ---------------- 地标（古道连线 + 建筑热区） ----------------
  buildMarkers() {
    this.markers = []

    // 山道灵脉连线：连接各关建筑，已通关亮青金光，未解锁呈暗灰虚线
    const pathG = this.add.graphics().setDepth(8)
    for (let i = 0; i < MARKERS.length - 1; i++) {
      const a = MARKERS[i]
      const b = MARKERS[i + 1]
      const cleared = !!(this.save.cleared[LEVELS[i].id])
      const steps = 14
      for (let s = 0; s < steps; s++) {
        if (s % 2 === 1) continue
        const t0 = s / steps
        const t1 = Math.min(1, (s + 0.72) / steps)
        const x0 = Phaser.Math.Linear(a.x, b.x, t0)
        const y0 = Phaser.Math.Linear(a.y, b.y, t0) - Math.sin(t0 * Math.PI) * 14
        const x1 = Phaser.Math.Linear(a.x, b.x, t1)
        const y1 = Phaser.Math.Linear(a.y, b.y, t1) - Math.sin(t1 * Math.PI) * 14
        pathG.lineStyle(2, cleared ? 0x7fe8c0 : 0x5c6862, cleared ? 0.55 : 0.25)
        pathG.lineBetween(x0, y0, x1, y1)
      }
    }

    LEVELS.forEach((lv, i) => {
      const pos = MARKERS[i]
      if (!pos) return
      const prev = i === 0 ? null : LEVELS[i - 1]
      const unlocked = i === 0 || !!(prev && this.save.cleared[prev.id])
      const rec = this.save.cleared[lv.id]
      const isBoss = lv.index % 3 === 0

      const c = this.add.container(pos.x, pos.y).setDepth(12)

      // 节点底光（按地区区分色系：青岚青绿 / 落霞赤金 / 黑风幽紫）
      const regCol = pos.region === 2 ? 0xf2965c : pos.region === 3 ? 0xb48eff : 0x7fe8c0
      const glowColor = !unlocked ? 0x6b7a70 : rec ? regCol : 0xffcf6a
      const glow = this.add.ellipse(0, 6, isBoss ? 56 : 44, isBoss ? 18 : 14, glowColor, unlocked ? 0.16 : 0.05)
      c.add(glow)

      const ring = this.add.ellipse(0, 6, isBoss ? 58 : 44, isBoss ? 18 : 14, 0x000000, 0)
      ring.setStrokeStyle(1, glowColor, unlocked ? 0.55 : 0.18)
      c.add(ring)

      // 中心灵珠节点
      c.add(this.add.circle(0, 6, isBoss ? 5.5 : 4, unlocked ? glowColor : 0x56605c, unlocked ? 0.95 : 0.45))

      // 名牌
      const label = rec ? `${pos.name}·${rec.bestRank}` : pos.name
      const tw = Math.max(54, label.length * 9 + 14)
      const ly = -24
      const plate = this.add.graphics()
      plate.fillStyle(0x0a100d, 0.84)
      plate.fillRoundedRect(-tw / 2, ly, tw, 16, 2)
      plate.lineStyle(1, unlocked ? glowColor : 0x4a5350, 0.55)
      plate.strokeRoundedRect(-tw / 2, ly, tw, 16, 2)
      c.add(plate)

      const txt = this.add.text(0, ly + 8, label, {
        fontFamily: FONT, fontSize: '9px',
        color: unlocked ? (rec ? '#c2f0dc' : '#f5e4b4') : '#6d7873'
      }).setOrigin(0.5)
      c.add(txt)

      // 不可进入：锁
      if (!unlocked) {
        const lx = tw / 2 + 2
        const ly2 = ly + 1
        const lb = this.add.graphics()
        lb.fillStyle(0x0a100d, 0.88)
        lb.fillRoundedRect(lx, ly2, 16, 13, 2)
        lb.lineStyle(1, 0x5a6660, 0.9)
        lb.strokeRoundedRect(lx, ly2, 16, 13, 2)
        c.add(lb)
        c.add(this.add.text(lx + 8, ly2 + 6.5, '锁', {
          fontFamily: FONT, fontSize: '8px', color: '#9aa59e'
        }).setOrigin(0.5))
      }

      // 可进入：呼吸
      if (unlocked && !rec) {
        this.tweens.add({
          targets: [glow], alpha: { from: glow.alpha, to: glow.alpha * 1.9 },
          duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
        })
      }
      if (rec) {
        this.tweens.add({
          targets: [glow], alpha: { from: glow.alpha * 0.6, to: glow.alpha * 1.3 },
          duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
        })
      }

      // 命中区（紧凑不重叠）
      const hit = this.add.circle(0, 0, isBoss ? 30 : 25, 0xffffff, 0.001)
      hit.setInteractive({ useHandCursor: true })
      c.add(hit)

      hit.on('pointerover', () => {
        if (this._modalOpen || document.querySelector('.panel-screen')) return
        this.showInfo(i, lv, unlocked, rec)
        this.tweens.add({ targets: ring, scaleX: 1.12, scaleY: 1.15, duration: 160 })
        if (unlocked) this.scene_highlight(glow, true)
      })
      hit.on('pointerout', () => {
        this.hideInfo()
        this.tweens.add({ targets: ring, scaleX: 1, scaleY: 1, duration: 160 })
        if (unlocked) this.scene_highlight(glow, false)
      })
      hit.on('pointerdown', () => {
        if (!this.inputReady || this._modalOpen || document.querySelector('.panel-screen')) return
        unlockAudio()
        if (!unlocked) {
          play('ui')
          toast('先通关前一关即可解锁')
          return
        }
        play('ui')
        this.clickRipple(pos)
        this.openLevelPreview(lv)
      })

      this.markers.push({ c, lv, pos })
    })

    // 预留特殊安全区【仙山】地标入口（P2 秘境与联机枢纽）
    const xs = this.add.container(XIANSHAN_POS.x, XIANSHAN_POS.y).setDepth(13)
    const xsGlow = this.add.ellipse(0, 6, 72, 22, 0xffe48c, 0.18)
    const xsRing = this.add.ellipse(0, 6, 74, 22, 0x000000, 0).setStrokeStyle(1, 0xffe48c, 0.65)
    const xsPlate = this.add.graphics()
    xsPlate.fillStyle(0x16140c, 0.88)
    xsPlate.fillRoundedRect(-40, -24, 80, 18, 3)
    xsPlate.lineStyle(1, 0xffd86b, 0.85)
    xsPlate.strokeRoundedRect(-40, -24, 80, 18, 3)
    const xsTxt = this.add.text(0, -15, '【仙山】', {
      fontFamily: FONT, fontSize: '10px', color: '#ffe89c', letterSpacing: 1
    }).setOrigin(0.5)
    xs.add([xsGlow, xsRing, xsPlate, xsTxt])
    this.tweens.add({ targets: xsGlow, alpha: { from: 0.14, to: 0.34 }, duration: 1600, yoyo: true, repeat: -1 })
    const xsHit = this.add.circle(0, 0, 34, 0xffffff, 0.001).setInteractive({ useHandCursor: true })
    xs.add(xsHit)
    xsHit.on('pointerdown', () => {
      if (!this.inputReady || this._modalOpen || document.querySelector('.panel-screen')) return
      play('ui')
      toast('【仙山】安全区与秘境入口将于 P2 版本开放，敬请期待！', 2200)
    })
  }

  scene_highlight(glow, on) {
    this.tweens.add({ targets: glow, alpha: on ? 0.42 : glow._baseAlpha ?? 0.16, duration: 140 })
  }

  clickRipple(pos) {
    const r = this.add.ellipse(pos.x, pos.y + 8, 40, 16, 0x000000, 0)
    r.setStrokeStyle(2, 0xffe0a0, 0.95).setDepth(20)
    this.tweens.add({
      targets: r, scaleX: 3.2, scaleY: 3.2, alpha: 0, duration: 460,
      onComplete: () => r.destroy()
    })
  }

  // ---------------- 信息卡 ----------------
  showInfo(index, lv, unlocked, rec) {
    this.hideInfo()

    const pos = MARKERS[index]
    const w = 208
    const h = 86
    let x = pos.x + 46
    let y = pos.y - h + 26
    if (x + w > VIEW_W - 10) x = pos.x - w - 46
    y = Phaser.Math.Clamp(y, 10, VIEW_H - h - 60)

    const c = this.add.container(x, y).setDepth(30)

    const g = this.add.graphics()
    g.fillStyle(0x0a100d, 0.95)
    g.fillRoundedRect(0, 0, w, h, 3)
    g.lineStyle(1, 0x8a978a, 0.72)
    g.strokeRoundedRect(0, 0, w, h, 3)
    g.lineStyle(1, 0x39463e, 1)
    g.strokeRoundedRect(4, 4, w - 8, h - 8, 2)
    c.add(g)

    // Boss 立绘
    const bossKey = lv.boss
    if (bossKey && this.textures.exists(bossKey)) {
      const img = this.add.image(w - 44, h / 2 + 4, bossKey)
      const maxH = h - 22
      const s = maxH / img.height
      img.setScale(s)
      img.setAlpha(0.95)
      c.add(img)
      // 立绘右侧淡出，避免生硬
      const fade = this.add.graphics()
      fade.fillStyle(0x0a100d, 0.55)
      fade.fillRect(w - 78, 6, 10, h - 12)
      c.add(fade)
    }

    c.add(this.add.text(12, 10, lv.name, {
      fontFamily: FONT, fontSize: '13px', color: '#f2e9d4'
    }))

    let l2, l3
    if (!unlocked) {
      l2 = '尚未开启'
      l3 = '需要先通过前一关'
    } else if (rec) {
      const s = Math.floor(rec.bestMs / 1000)
      l2 = `通关 ${rec.clears} 次 · 最高 ${rec.bestRank} · 推荐 Lv ${lv.index * 2 - 1}+`
      l3 = `最佳 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · 点击挑战`
    } else {
      l2 = `${lv.sub}（推荐 Lv ${lv.index * 2 - 1}+）`
      l3 = lv.index === 3 ? '掉落：灵宝 / 仙器 · 点击进入' : '掉落：宝器 / 灵宝 · 点击进入'
    }

    c.add(this.add.text(12, 32, l2, {
      fontFamily: FONT, fontSize: '9px', color: '#a9b3aa',
      wordWrap: { width: w - 96 }
    }))
    c.add(this.add.text(12, 66, l3, {
      fontFamily: FONT, fontSize: '9px',
      color: unlocked ? '#c9a227' : '#7a6a5a'
    }))

    this.infoCard = c
    c.setAlpha(0)
    this.tweens.add({ targets: c, alpha: 1, duration: 140 })
  }

  hideInfo() {
    if (this.infoCard) {
      this.infoCard.destroy()
      this.infoCard = null
    }
  }

  // ---------------- 玩家信息 ----------------
  buildPlayerPlate() {
    const cls = CLASSES[this.save.cls]
    const stats = statsAt(this.save.cls, this.save.level, this.save.equip, this.save.fabao)
    const need = expNeed(this.save.level)
    const pct = Math.min(1, this.save.exp / need)

    // 左上角：道号 / 职业 / 属性 / 修为
    const c = this.add.container(16, 50).setDepth(20)
    const w = 190, h = 58

    const g = this.add.graphics()
    g.fillStyle(0x0a100d, 0.84)
    g.fillRoundedRect(0, 0, w, h, 3)
    g.lineStyle(1, 0x6b7a6f, 0.55)
    g.strokeRoundedRect(0, 0, w, h, 3)
    g.fillStyle(0x1a221d, 1)
    g.fillRect(10, h - 9, w - 20, 3)
    g.fillStyle(0x5f9e86, 1)
    g.fillRect(10, h - 9, (w - 20) * pct, 3)
    c.add(g)

    c.add(this.add.text(10, 7, `${currentUser()}　${cls.name}·炼气 ${this.save.level} 层`, {
      fontFamily: FONT, fontSize: '10px', color: '#e8dfca'
    }))
    c.add(this.add.text(10, 24, `气血 ${stats.hp}　攻 ${stats.atk}　防 ${stats.def}`, {
      fontFamily: FONT, fontSize: '9px', color: '#9aa49c'
    }))
    c.add(this.add.text(10, 39, `灵石 ${this.save.gold}　修为 ${this.save.exp}/${need}`, {
      fontFamily: FONT, fontSize: '8px', color: '#c9a227'
    }))
  }

  // ---------------- 底部水墨卷轴功能栏（宣纸墨牌 + 朱砂印角标）----------------
  buildBottomBar() {
    const items = [
      { seal: '包', label: '背包', key: 'B', act: () => this.openBag() },
      { seal: '炉', label: '丹炉', key: 'R', act: () => this.openFurnace() },
      { seal: '技', label: '技能', key: 'T', act: () => this.openSkills() },
      { seal: '宝', label: '法宝', key: 'F', act: () => this.openFabao() },
      { seal: '音', label: '音效', act: () => { const m = !isMuted(); setMuted(m); return m } },
      { seal: '重', label: '重开', act: this.onReset.bind(this) },
      { seal: '退', label: '登出', act: this.onLogout.bind(this) }
    ]

    const btnW = 48
    const btnH = 26
    const gap = 8
    const totalW = items.length * btnW + (items.length - 1) * gap + 18
    const barRight = VIEW_W - 14
    const barLeft = barRight - totalW
    const y = VIEW_H - 26

    // 水墨卷轴托底
    const barBg = this.add.graphics().setDepth(21)
    barBg.fillStyle(0x090e0c, 0.78)
    barBg.fillRoundedRect(barLeft, y - btnH / 2 - 5, totalW, btnH + 10, 4)
    barBg.lineStyle(1, 0x8b9b8e, 0.35)
    barBg.strokeRoundedRect(barLeft, y - btnH / 2 - 5, totalW, btnH + 10, 4)
    // 左右卷轴木栓装饰
    barBg.fillStyle(0x523b26, 0.9)
    barBg.fillRoundedRect(barLeft - 3, y - btnH / 2 - 7, 4, btnH + 14, 2)
    barBg.fillRoundedRect(barRight - 1, y - btnH / 2 - 7, 4, btnH + 14, 2)

    const startX = barLeft + 9 + btnW / 2

    items.forEach((it, i) => {
      const x = startX + i * (btnW + gap)
      const c = this.add.container(x, y).setDepth(22)

      // 水墨宣纸牌底
      const card = this.add.graphics()
      const drawCard = (hover) => {
        card.clear()
        card.fillStyle(hover ? 0x1d2922 : 0x111815, hover ? 0.96 : 0.9)
        card.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 3)
        // 内层淡墨框
        card.lineStyle(1, hover ? 0xe5c97b : 0x6f7e72, hover ? 0.92 : 0.55)
        card.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 3)
        card.lineStyle(0.8, hover ? 0xd9be72 : 0x455248, 0.38)
        card.strokeRoundedRect(-btnW / 2 + 2, -btnH / 2 + 2, btnW - 4, btnH - 4, 2)
        // 左侧朱红小印
        card.fillStyle(hover ? 0xc43c2f : 0x992c22, 0.95)
        card.fillRoundedRect(-btnW / 2 + 4, -7, 13, 14, 2)
      }
      drawCard(false)
      c.add(card)

      const sealTxt = this.add.text(-btnW / 2 + 10.5, 0, it.seal, {
        fontFamily: FONT, fontSize: '8px', color: '#f7ebd2'
      }).setOrigin(0.5)
      c.add(sealTxt)

      const lb = this.add.text(5, 0, it.label, {
        fontFamily: FONT, fontSize: '10px', color: '#e6dcc6'
      }).setOrigin(0.5)
      c.add(lb)

      // 右上角快捷键墨签
      if (it.key) {
        const kb = this.add.graphics()
        kb.fillStyle(0x0b100e, 0.95)
        kb.fillRoundedRect(btnW / 2 - 9, -btnH / 2 - 4, 10, 10, 2)
        kb.lineStyle(0.8, 0xc9a227, 0.75)
        kb.strokeRoundedRect(btnW / 2 - 9, -btnH / 2 - 4, 10, 10, 2)
        c.add(kb)
        c.add(this.add.text(btnW / 2 - 4, -btnH / 2 + 1, it.key, {
          fontFamily: FONT, fontSize: '6px', color: '#f0d88a'
        }).setOrigin(0.5))
      }

      const hit = this.add.rectangle(0, 0, btnW, btnH, 0xffffff, 0.001).setInteractive({ useHandCursor: true })
      c.add(hit)

      hit.on('pointerover', () => {
        if (this._modalOpen || document.querySelector('.panel-screen')) return
        drawCard(true)
        lb.setColor('#fff2cc')
        this.tweens.add({ targets: c, y: y - 2, duration: 110 })
      })
      hit.on('pointerout', () => {
        drawCard(false)
        lb.setColor('#e6dcc6')
        this.tweens.add({ targets: c, y, duration: 110 })
      })
      hit.on('pointerdown', () => {
        if (!this.inputReady || this._modalOpen || document.querySelector('.panel-screen')) return
        unlockAudio()
        play('ui')
        if (it.label === '音效') {
          const muted = it.act()
          lb.setText(muted ? '静音' : '音效')
        } else {
          it.act()
        }
      })
    })
  }

  openLevelPreview(lv) {
    this._modalOpen = true
    this.hideInfo()
    showLevelPreview({
      level: lv,
      save: this.save,
      onEnter: () => {
        this._modalOpen = false
        this.enterLevel(lv)
      },
      onClose: () => {
        this._modalOpen = false
        this.input.enabled = true
      }
    })
  }

  openBag() {
    this._modalOpen = true
    this.hideInfo()
    showBag({ save: this.save, onClose: () => this.refreshAfterPanel() })
  }

  openFurnace() {
    this._modalOpen = true
    this.hideInfo()
    showFurnace({ save: this.save, onClose: () => this.refreshAfterPanel() })
  }

  openSkills() {
    this._modalOpen = true
    this.hideInfo()
    showSkills({ save: this.save, onClose: () => this.refreshAfterPanel() })
  }

  openFabao() {
    if (!this.save?.equip?.fabao) {
      toast('尚未穿戴法宝，请先到炼丹炉炼制并在背包穿戴', 2200)
      return
    }
    this._modalOpen = true
    this.hideInfo()
    showFabao({ save: this.save, onClose: () => this.refreshAfterPanel() })
  }

  // 面板里改了装备/技能/灵石，回到地图把牌面刷新一遍
  refreshAfterPanel() {
    this._modalOpen = false
    this.input.enabled = true
    this.scene.restart()
  }

  onReset() {
    if (!window.confirm('确定要抹掉这个道号的所有进度？')) return
    resetSave(currentUser())
    clearOverlay()
    this.scene.start('Boot')
  }

  onLogout() {
    logout()
    clearOverlay()
    this.scene.start('Boot')
  }

  enterLevel(lv) {
    this.hideInfo()
    clearOverlay()
    this.cameras.main.fadeOut(260, 4, 7, 6)
    this.time.delayedCall(280, () => {
      this.scene.start('Battle', { level: lv })
    })
  }

  update(time, delta) {
    if (!this.fogs) return
    this.fogs.forEach((f) => {
      f.x += f._drift * delta / 1000
      if (f.x > VIEW_W + 160) f.x = -160
      if (f.x < -160) f.x = VIEW_W + 160
    })
  }
}
