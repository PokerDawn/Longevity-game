// 启动场景：加载 AI 背景图 + 程序化生成所有角色/特效贴图
// 角色不用 AI 生成（AI 做不了帧间一致的像素角色），全部用像素块手绘

import Phaser from 'phaser'
import { currentUser, loadSave, newSave, saveGame, listAccounts, register, login } from '../core/save.js'
import { showLogin, showClassSelect, clearOverlay } from '../ui/screens.js'
import { VIEW_W, VIEW_H, ZOOM, RENDER_W, RENDER_H, ART } from '../data/gameData.js'

const BG_FILES = [
  ['bg_login', 'login.jpg'],
  ['bg_map', 'map.jpg'],
  ['bg_map2', 'map2.jpg', 0.15],
  ['bg_map_world', 'map_world.jpg', 0.12],
  ['bg_lv1', 'lv1.jpg'],
  ['bg_lv2', 'lv2.jpg'],
  ['bg_lv3', 'lv3.jpg'],
  ['bg_lv4', 'lv4.jpg'],
  ['bg_lv5', 'lv5.jpg'],
  ['bg_lv6', 'lv6.jpg'],
  ['bg_lv7', 'lv7.jpg'],
  ['bg_lv8', 'lv8.jpg'],
  ['bg_lv9', 'lv9.jpg']
]

// AI 角色图：[文件名, 目标高度(px), 覆盖的贴图 key]
// 高度按 ART 倍生成（@2x 素材），精灵显示时缩 1/ART，世界里的实际尺寸与原来一致
const AI_CHARS = [
  ['tixiu', 'player', 76 * ART],
  ['jianxiu', 'jianxiu', 76 * ART],
  ['lingxiu', 'lingxiu', 76 * ART],
  ['wolf', 'wolf', 50 * ART],
  ['boar', 'boar', 56 * ART],
  ['fox', 'fox', 46 * ART],
  ['python', 'python', 54 * ART],
  ['golem', 'golem', 70 * ART],
  ['sword_shade', 'sword_shade', 72 * ART],
  ['medicine_man', 'medicine_man', 74 * ART],
  ['wolf_king', 'wolf_king', 112 * ART],
  ['boar_king', 'boar_king', 118 * ART],
  ['mountain_keeper', 'mountain_keeper', 180 * ART],
  // 地区二：落霞谷
  ['bat', 'bat', 48 * ART],
  ['fox_daoist', 'fox_daoist', 72 * ART],
  ['vine', 'vine', 68 * ART],
  ['stone_spirit', 'stone_spirit', 68 * ART],
  ['fox_king', 'fox_king', 118 * ART],
  ['python_king', 'python_king', 124 * ART],
  ['valley_lord', 'valley_lord', 174 * ART],
  // 地区三：黑风林
  ['black_wolf', 'black_wolf', 54 * ART],
  ['dead_tree', 'dead_tree', 78 * ART],
  ['bandit', 'bandit', 74 * ART],
  ['spider', 'spider', 48 * ART],
  ['ghost_vine', 'ghost_vine', 72 * ART],
  ['warlock', 'warlock', 74 * ART],
  ['black_wolf_king', 'black_wolf_king', 122 * ART],
  ['tree_king', 'tree_king', 178 * ART],
  ['bandit_lord', 'bandit_lord', 182 * ART]
]

// 国风 32 色调色板
const P = {
  ink: 0x1a1c1a,
  ink2: 0x24282a,
  ink3: 0x33383a,
  stone: 0x5b6163,
  stone2: 0x7d8486,
  stoneL: 0xa9b0b1,
  skin: 0xe0b48a,
  skinD: 0xc08f63,
  hair: 0x1d1f1e,
  cloth: 0x5f8d7c,
  clothD: 0x37584c,
  clothL: 0x86b3a0,
  red: 0xb4372c,
  redD: 0x7c211a,
  gold: 0xc9a227,
  goldD: 0x8d7017,
  fur: 0x8b9395,
  furD: 0x5d6567,
  furL: 0xbfc7c9,
  boar: 0x5d4a3c,
  boarD: 0x3d3028,
  foxc: 0xc2622f,
  foxcD: 0x8b4020,
  jade: 0x4e8c7a,
  white: 0xe8e2d3,
  bone: 0xd8cfbb,
  ghost: 0x7fb8d8,
  ghostD: 0x3f6f8f,
  poison: 0x6f9c3f,
  poisonD: 0x435f26
}

let ART_ = 1

// r/c 按当前 ART 倍绘制：程序化角色贴图也生成 @2x 素材
function r(g, x, y, w, h, c, a = 1) {
  g.fillStyle(c, a)
  g.fillRect(x * ART_, y * ART_, w * ART_, h * ART_)
}

function c(g, x, y, rad, col, a = 1) {
  g.fillStyle(col, a)
  g.fillCircle(x * ART_, y * ART_, rad * ART_)
}

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot')
  }

  preload() {
    // 相机放大到 ZOOM 倍，画布 1280×720：所有内容按 640×360 的设计坐标摆放即可
    this.cameras.main.setZoom(ZOOM)
    this.cameras.main.centerOn(VIEW_W / 2, VIEW_H / 2)

    const barW = 260
    const g = this.add.graphics()
    g.fillStyle(0x0b0d0c, 1)
    g.fillRect(0, 0, VIEW_W, VIEW_H)
    const txt = this.add.text(320, 168, '载 入 中', {
      fontFamily: '"Songti SC", serif', fontSize: '15px', color: '#b9b2a1'
    }).setOrigin(0.5).setResolution(ZOOM)
    const track = this.add.graphics()
    track.lineStyle(1, 0x3a3f3c, 1)
    track.strokeRect(320 - barW / 2, 196, barW, 4)
    const fill = this.add.graphics()

    this.load.on('progress', (v) => {
      fill.clear()
      fill.fillStyle(0x5f9e86, 1)
      fill.fillRect(320 - barW / 2, 196, barW * v, 4)
    })

    this.load.on('loaderror', (file) => {
      console.warn('背景图缺失：', file.key)
    })

    BG_FILES.forEach(([key, file]) => {
      this.load.image(key, `${import.meta.env.BASE_URL || './'}assets/bg/${file}`)
    })

    // AI 角色图（可选：加载失败就退回程序化像素 sprite）
    AI_CHARS.forEach(([file, , ,]) => {
      this.load.image('ai_' + file, `${import.meta.env.BASE_URL || './'}assets/chars/${file}.png`)
    })
    this.load.spritesheet('jianxiu_tianjianzhui',
      `${import.meta.env.BASE_URL || './'}assets/chars/jianxiu_tianjianzhui.png`,
      { frameWidth: 224, frameHeight: 224 })
    // 三职业 2×2 动作序列帧（跑动1 / 跑动2 / 跳跃 / 攻击）
    for (const [cls, texKey] of [['tixiu', 'player'], ['jianxiu', 'jianxiu'], ['lingxiu', 'lingxiu']]) {
      this.load.image(`ai_anim_${texKey}`, `${import.meta.env.BASE_URL || './'}assets/chars/${cls}_anim.png`)
    }
    // T0.3：地区一 7 种小怪 + 3 种 Boss 2×2 动作序列帧（待机 / 移动1 / 移动2 / 攻击）
    for (const [file, key] of AI_CHARS) {
      if (['tixiu', 'jianxiu', 'lingxiu'].includes(file)) continue
      this.load.image(`ai_mon_anim_${key}`, `${import.meta.env.BASE_URL || './'}assets/chars/${file}_anim.png`)
    }

    this.load.on('complete', () => {
      txt.destroy(); track.destroy(); fill.destroy(); g.destroy()
    })
  }

  create() {
    this.buildPixelBackgrounds()
    this.buildCharacters()
    this.overrideWithAiChars()
    this.buildCharAnimFrames()
    this.enterFlow()
  }

  // ---------------- 切分 2×2 动作序列帧（主角 + 怪物/Boss） ----------------
  buildCharAnimFrames() {
    const cut2x2 = (srcKey, outPrefix, quads, targetH) => {
      if (!this.textures.exists(srcKey)) return
      try {
        const img = this.textures.get(srcKey).getSourceImage()
        const hw = Math.floor(img.width / 2)
        const hh = Math.floor(img.height / 2)
        for (const [suffix, qx, qy] of quads) {
          const cell = document.createElement('canvas')
          cell.width = hw
          cell.height = hh
          cell.getContext('2d').drawImage(img, qx * hw, qy * hh, hw, hh, 0, 0, hw, hh)
          const out = this.stripWhite(cell, targetH)
          if (!out) continue
          const outKey = `${outPrefix}_${suffix}`
          if (this.textures.exists(outKey)) this.textures.remove(outKey)
          const tex = this.textures.createCanvas(outKey, out.width, out.height)
          if (tex) {
            tex.getContext().drawImage(out.canvas, 0, 0)
            tex.refresh()
          }
        }
        this.textures.remove(srcKey)
      } catch (e) {
        console.warn('动作帧处理失败：', outPrefix, e)
      }
    }

    const heroQuads = [
      ['run1', 0, 0],
      ['run2', 1, 0],
      ['jump', 0, 1],
      ['atk', 1, 1]
    ]
    for (const texKey of ['player', 'jianxiu', 'lingxiu']) {
      cut2x2(`ai_anim_${texKey}`, texKey, heroQuads, 76 * ART)
    }

    const monQuads = [
      ['f0', 0, 0],
      ['f1', 1, 0],
      ['f2', 0, 1],
      ['f3', 1, 1]
    ]
    for (const [file, key, targetH] of AI_CHARS) {
      if (['tixiu', 'jianxiu', 'lingxiu'].includes(file)) continue
      cut2x2(`ai_mon_anim_${key}`, key, monQuads, targetH)
    }
  }

  // ---------------- AI 角色图：抠白底、裁边、缩放到目标高度 ----------------
  overrideWithAiChars() {
    for (const [file, key, targetH] of AI_CHARS) {
      const srcKey = 'ai_' + file
      if (!this.textures.exists(srcKey)) continue
      try {
        const img = this.textures.get(srcKey).getSourceImage()
        const out = this.stripWhite(img, targetH)
        if (!out) continue
        if (this.textures.exists(key)) this.textures.remove(key)
        const tex = this.textures.createCanvas(key, out.width, out.height)
        if (!tex) continue
        tex.getContext().drawImage(out.canvas, 0, 0)
        tex.refresh()
        // 释放原图内存
        this.textures.remove(srcKey)
      } catch (e) {
        console.warn('AI 角色处理失败：', file, e)
      }
    }
  }

  stripWhite(img, targetH) {
    const w = img.width, h = img.height
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)

    const data = ctx.getImageData(0, 0, w, h)
    const px = data.data

    // T0.4 快速路径：若四角均已透明（经离线 bake-sprites.mjs 预处理），跳过耗时的洪水填充与边缘柔化
    const preBaked =
      px[3] < 12 &&
      px[(w - 1) * 4 + 3] < 12 &&
      px[((h - 1) * w) * 4 + 3] < 12 &&
      px[((h - 1) * w + (w - 1)) * 4 + 3] < 12

    if (!preBaked) {
      const isBg = (i) => px[i + 3] < 12 || (px[i] > 231 && px[i + 1] > 231 && px[i + 2] > 231)
      const seen = new Uint8Array(w * h)
      const stack = []

      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return
        const idx = y * w + x
        if (seen[idx]) return
        seen[idx] = 1
        if (!isBg(idx * 4)) return
        stack.push(idx)
      }

      for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
      for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }

      // 从边缘向内洪水填充，只清掉与边缘连通的白色（保留角色内部的高光）
      while (stack.length) {
        const idx = stack.pop()
        px[idx * 4 + 3] = 0
        const x = idx % w
        const y = (idx - x) / w
        push(x - 1, y); push(x + 1, y); push(x, y - 1); push(x, y + 1)
      }

      // 边缘去白边 + 轻微墨线收边
      for (let pass = 0; pass < 2; pass++) {
        const soft = new Uint8ClampedArray(px)
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = (y * w + x) * 4
            if (px[i + 3] === 0) continue
            const nb = (x - 1) * 4 + y * w * 4
            const nb2 = (x + 1) * 4 + y * w * 4
            const nb3 = x * 4 + (y - 1) * w * 4
            const nb4 = x * 4 + (y + 1) * w * 4
            const touchesBg = px[nb + 3] === 0 || px[nb2 + 3] === 0 || px[nb3 + 3] === 0 || px[nb4 + 3] === 0
            if (!touchesBg) continue
            const lum = (px[i] + px[i + 1] + px[i + 2]) / 3
            const sat = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2])
            if (lum > 175 && sat < 38) {
              soft[i + 3] = Math.round(px[i + 3] * (lum > 210 ? 0.22 : 0.45))
            } else if (pass === 1) {
              soft[i] = Math.round(px[i] * 0.84)
              soft[i + 1] = Math.round(px[i + 1] * 0.84)
              soft[i + 2] = Math.round(px[i + 2] * 0.84)
            }
          }
        }
        px.set(soft)
      }

      ctx.putImageData(data, 0, 0)
    }

    // 裁到实际内容（若预抠图单张立绘高度已接近 targetH，直接缩放无需扫全图）
    if (preBaked && Math.abs(h - targetH) <= 12) {
      const scale = targetH / h
      const outW = Math.max(8, Math.round(w * scale))
      const outH = Math.round(targetH)
      const out = document.createElement('canvas')
      out.width = outW
      out.height = outH
      const octx = out.getContext('2d')
      octx.imageSmoothingEnabled = true
      octx.imageSmoothingQuality = 'high'
      octx.drawImage(cv, 0, 0, outW, outH)
      return { canvas: out, width: outW, height: outH }
    }

    // 裁到实际内容
    let minX = w, minY = h, maxX = -1, maxY = -1
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] > 10) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX < 0) return null

    const cw = maxX - minX + 1
    const chh = maxY - minY + 1
    const scale = targetH / chh
    const outW = Math.max(8, Math.round(cw * scale))
    const outH = Math.round(targetH)

    const out = document.createElement('canvas')
    out.width = outW
    out.height = outH
    const octx = out.getContext('2d')
    octx.imageSmoothingEnabled = true
    octx.imageSmoothingQuality = 'high'
    octx.drawImage(cv, minX, minY, cw, chh, 0, 0, outW, outH)

    return { canvas: out, width: outW, height: outH }
  }

  // ---------------- 登录 → 选职业 → 大地图 ----------------
  enterFlow() {
    clearOverlay()
    const user = currentUser()
    const save = user ? loadSave(user) : null

    if (user && save) {
      this.scene.start('Map')
      return
    }
    if (user && !save) {
      this.pickClass(user)
      return
    }
    this.showLoginScene()
  }

  showLoginScene() {
    const scene = this
    showLogin({
      mode: listAccounts().length ? 'login' : 'register',
      knownNames: listAccounts(),
      onLogin: (name, pwd) => {
        const r = login(name, pwd)
        if (!r.ok) return r
        const save = loadSave(name)
        if (save) scene.scene.start('Map')
        else scene.pickClass(name)
        return { ok: true }
      },
      onRegister: (name, pwd) => {
        const r = register(name, pwd)
        if (!r.ok) return r
        scene.pickClass(name)
        return { ok: true }
      }
    })
  }

  pickClass(name) {
    clearOverlay()
    showClassSelect({
      playerName: name,
      onPick: (cls) => {
        saveGame(name, newSave(cls))
        clearOverlay()
        this.scene.start('Map')
      },
      onBack: () => {
        this.showLoginScene()
      }
    })
  }

  // 把 AI 原图裁成 16:9 并缩到渲染分辨率（1280×720），1:1 贴到 640×360 的世界画面上
  buildPixelBackgrounds() {
    BG_FILES.forEach(([key, file, bias]) => {
      const outKey = key + '_px'
      if (this.textures.exists(outKey)) return
      const src = this.textures.exists(key) ? this.textures.get(key).getSourceImage() : null
      if (!src || !src.width) return
      const W = RENDER_W, H = RENDER_H
      const sw0 = src.width, sh0 = src.height
      const targetRatio = W / H
      let sx, sy, sw, sh
      if (sw0 / sh0 > targetRatio) {
        sh = sh0
        sw = sh0 * targetRatio
        sx = (sw0 - sw) / 2
        sy = 0
      } else {
        sw = sw0
        sh = sw0 / targetRatio
        sx = 0
        sy = (sh0 - sh) * (bias ?? 0.35)
      }
      const canvas = this.textures.createCanvas(outKey, W, H)
      if (!canvas) return
      const ctx = canvas.getContext()
      if (!ctx) return
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(src, sx, sy, sw, sh, 0, 0, W, H)
      canvas.refresh()
    })
  }

  buildCharacters() {
    // art：贴图倍率。角色用 ART（@2x 素材），特效保持 1x（特效在世界里按显式 scale 摆放）
    const T = (key, w, h, draw, art = 1) => {
      ART_ = art
      const g = this.make.graphics({ x: 0, y: 0, add: false })
      draw(g)
      g.generateTexture(key, w * art, h * art)
      g.destroy()
      ART_ = 1
    }
    // 角色贴图：@2x 素材（世界尺寸由精灵的 1/ART 缩放拉回来）
    const TC = (key, w, h, draw) => T(key, w, h, draw, ART)

    // ---------------- 体修（44 x 58）----------------
    TC('player', 44, 58, (g) => {
      // 腿
      r(g, 11, 42, 9, 12, P.clothD)
      r(g, 24, 42, 9, 12, P.clothD)
      // 脚
      r(g, 9, 53, 12, 5, P.ink2)
      r(g, 23, 53, 12, 5, P.ink2)
      // 袍身
      r(g, 9, 24, 26, 20, P.cloth)
      r(g, 9, 24, 4, 20, P.clothL)
      r(g, 31, 24, 4, 20, P.clothD)
      // 腰带
      r(g, 8, 38, 28, 6, P.ink3)
      r(g, 19, 37, 6, 8, P.gold)
      // 胸口
      r(g, 15, 27, 14, 8, P.clothL)
      // 红色领巾
      r(g, 16, 22, 12, 4, P.red)
      r(g, 24, 25, 6, 7, P.redD)
      // 手臂（裸臂 + 护手）
      r(g, 4, 26, 6, 12, P.skin)
      r(g, 34, 26, 6, 12, P.skin)
      r(g, 3, 37, 8, 7, P.ink3)
      r(g, 33, 37, 8, 7, P.ink3)
      r(g, 3, 37, 8, 2, P.stone2)
      r(g, 33, 37, 8, 2, P.stone2)
      // 头
      r(g, 14, 10, 16, 14, P.skin)
      r(g, 14, 10, 16, 4, P.hair)
      r(g, 12, 8, 20, 4, P.hair)
      r(g, 19, 3, 6, 6, P.hair)
      r(g, 14, 14, 2, 3, P.hair)
      r(g, 28, 14, 2, 3, P.hair)
      // 眼
      r(g, 17, 17, 3, 2, P.ink)
      r(g, 24, 17, 3, 2, P.ink)
      // 眉
      r(g, 16, 15, 5, 1, P.hair)
      r(g, 23, 15, 5, 1, P.hair)
      // 腮红
      r(g, 15, 20, 3, 1, P.skinD)
      r(g, 26, 20, 3, 1, P.skinD)
    })

    // ---------------- 青岚野狼（46 x 38）----------------
    TC('wolf', 46, 38, (g) => {
      r(g, 8, 18, 24, 12, P.fur)
      r(g, 8, 18, 24, 4, P.furL)
      r(g, 8, 26, 24, 4, P.furD)
      // 头
      r(g, 30, 12, 13, 11, P.fur)
      r(g, 40, 16, 6, 5, P.furD)
      r(g, 43, 18, 3, 2, P.ink)
      // 耳
      r(g, 32, 7, 4, 6, P.furD)
      r(g, 38, 7, 4, 6, P.furD)
      // 眼
      r(g, 36, 15, 3, 2, P.red)
      // 腿
      r(g, 10, 28, 5, 9, P.furD)
      r(g, 18, 28, 5, 9, P.furD)
      r(g, 25, 28, 5, 9, P.furD)
      r(g, 31, 28, 5, 8, P.furD)
      // 背脊高光
      r(g, 9, 17, 22, 2, 0xd8e0e0)
      // 尾
      r(g, 2, 14, 8, 5, P.furD)
      r(g, 0, 10, 6, 5, P.fur)
      // 爪
      r(g, 9, 36, 7, 2, P.ink)
      r(g, 24, 36, 7, 2, P.ink)
    })

    // ---------------- 山猪（56 x 40）----------------
    TC('boar', 56, 40, (g) => {
      r(g, 8, 16, 32, 16, P.boar)
      r(g, 8, 16, 32, 5, 0x6f5947)
      r(g, 10, 22, 26, 3, P.boarD)
      // 鬃毛
      r(g, 14, 11, 4, 6, P.ink2)
      r(g, 21, 9, 4, 8, P.ink2)
      r(g, 28, 11, 4, 6, P.ink2)
      // 头
      r(g, 38, 18, 14, 12, P.boar)
      r(g, 46, 24, 8, 6, 0x8b6f57)
      // 獠牙
      r(g, 50, 22, 3, 5, P.bone)
      r(g, 47, 21, 2, 4, P.bone)
      // 眼
      r(g, 42, 20, 3, 2, P.red)
      // 耳
      r(g, 40, 14, 5, 5, P.boarD)
      // 腿
      r(g, 12, 31, 6, 7, P.boarD)
      r(g, 22, 31, 6, 7, P.boarD)
      r(g, 32, 31, 6, 7, P.boarD)
      r(g, 40, 31, 6, 7, P.boarD)
      r(g, 11, 37, 8, 2, P.ink)
      r(g, 31, 37, 8, 2, P.ink)
      // 尾
      r(g, 4, 18, 5, 3, P.boarD)
    })

    // ---------------- 赤尾狐（42 x 34）----------------
    TC('fox', 42, 34, (g) => {
      // 三条尾巴
      r(g, 0, 12, 12, 5, P.foxcD)
      r(g, 1, 17, 13, 5, P.foxc)
      r(g, 2, 22, 11, 4, P.foxcD)
      r(g, 11, 15, 4, 8, P.foxc)
      // 身
      r(g, 12, 16, 18, 10, P.foxc)
      r(g, 12, 16, 18, 3, 0xd98a4f)
      r(g, 12, 23, 18, 3, P.foxcD)
      // 头
      r(g, 28, 13, 10, 9, P.foxc)
      r(g, 36, 16, 5, 4, P.foxcD)
      // 耳
      r(g, 29, 8, 3, 5, P.foxcD)
      r(g, 34, 8, 3, 5, P.foxcD)
      // 眼
      r(g, 33, 15, 2, 2, P.ink)
      r(g, 36, 16, 2, 2, P.gold)
      // 腿
      r(g, 14, 26, 4, 7, P.foxcD)
      r(g, 22, 26, 4, 7, P.foxcD)
      r(g, 27, 26, 4, 6, P.foxcD)
      r(g, 13, 32, 6, 2, P.ink2)
    })

    // ---------------- 谷蟒（64 x 36）----------------
    TC('python', 64, 36, (g) => {
      // 盘绕身体
      c(g, 20, 28, 9, P.poisonD)
      c(g, 30, 26, 8, P.poison)
      c(g, 39, 24, 7, P.poisonD)
      c(g, 47, 20, 7, P.poison)
      c(g, 52, 13, 7, P.poison)
      // 蛇身纹理
      r(g, 16, 26, 3, 3, P.poison)
      r(g, 27, 23, 3, 3, 0x8fbf5a)
      r(g, 36, 21, 3, 3, 0x8fbf5a)
      r(g, 44, 17, 3, 3, 0x8fbf5a)
      // 头
      c(g, 55, 8, 7, P.poison)
      r(g, 58, 6, 6, 5, P.poisonD)
      // 眼
      r(g, 60, 6, 2, 2, P.gold)
      // 信子
      r(g, 63, 10, 1, 3, P.red)
      // 腹部
      r(g, 22, 32, 14, 3, 0x9fc27a)
    })

    // ---------------- 石傀（52 x 54）----------------
    TC('golem', 52, 54, (g) => {
      r(g, 12, 8, 28, 10, P.stone2) // 头
      r(g, 14, 8, 24, 3, P.stoneL)
      r(g, 18, 14, 6, 3, 0x3c4244)
      r(g, 29, 14, 6, 3, 0x3c4244)
      r(g, 23, 10, 3, 3, P.gold) // 眼
      // 肩
      r(g, 6, 18, 12, 10, P.stone)
      r(g, 34, 18, 12, 10, P.stone)
      // 躯干
      r(g, 14, 18, 24, 20, P.stone)
      r(g, 14, 18, 24, 3, P.stoneL)
      r(g, 18, 24, 6, 6, P.stone2)
      r(g, 28, 30, 7, 5, P.stone2)
      r(g, 16, 34, 4, 4, 0x3c4244)
      // 手臂
      r(g, 4, 26, 8, 16, P.stone)
      r(g, 40, 26, 8, 16, P.stone)
      r(g, 3, 40, 10, 8, P.stone2)
      r(g, 39, 40, 10, 8, P.stone2)
      // 腿
      r(g, 16, 38, 8, 14, P.stone)
      r(g, 28, 38, 8, 14, P.stone)
      r(g, 14, 50, 11, 4, P.stone2)
      r(g, 27, 50, 11, 4, P.stone2)
      // 裂纹
      r(g, 24, 18, 2, 12, 0x3c4244)
      r(g, 20, 28, 2, 6, 0x3c4244)
    })

    // ---------------- 剑侍残影（40 x 54）半透明 ----------------
    TC('sword_shade', 40, 54, (g) => {
      const A = 0.62
      r(g, 13, 10, 14, 12, P.ghost, A)
      r(g, 12, 6, 16, 5, P.ghostD, A)
      r(g, 15, 15, 3, 2, 0xffffff, 0.9)
      r(g, 23, 15, 3, 2, 0xffffff, 0.9)
      r(g, 10, 22, 20, 18, P.ghostD, A)
      r(g, 12, 22, 16, 4, P.ghost, A)
      r(g, 6, 26, 5, 12, P.ghostD, A)
      r(g, 29, 26, 5, 12, P.ghostD, A)
      r(g, 12, 40, 6, 12, P.ghostD, A)
      r(g, 23, 40, 6, 12, P.ghostD, A)
      // 剑
      r(g, 33, 12, 2, 26, 0xd9f0ff, 0.85)
      r(g, 31, 34, 6, 2, P.gold, 0.7)
    })

    // ---------------- 药人（44 x 58）精英 ----------------
    TC('medicine_man', 44, 58, (g) => {
      // 袍
      r(g, 10, 20, 24, 30, P.poisonD)
      r(g, 10, 20, 24, 4, P.poison)
      r(g, 14, 26, 16, 18, 0x557a33)
      // 腰带
      r(g, 9, 36, 26, 5, P.ink2)
      // 头（兜帽）
      r(g, 13, 8, 18, 14, P.poisonD)
      r(g, 13, 8, 18, 4, P.poison)
      r(g, 16, 15, 12, 6, 0x2b3a1c)
      r(g, 18, 17, 3, 2, 0x9fe06a)
      r(g, 25, 17, 3, 2, 0x9fe06a)
      // 手
      r(g, 6, 28, 5, 10, P.skinD)
      r(g, 33, 28, 5, 10, P.skinD)
      // 药葫芦
      r(g, 35, 24, 7, 9, P.gold)
      r(g, 37, 20, 3, 4, P.goldD)
      // 脚
      r(g, 12, 50, 8, 6, P.ink2)
      r(g, 24, 50, 8, 6, P.ink2)
    })

    // ---------------- Boss：青岚狼王（92 x 74）----------------
    TC('wolf_king', 92, 74, (g) => {
      r(g, 16, 32, 50, 24, P.fur)
      r(g, 16, 32, 50, 7, P.furL)
      r(g, 16, 48, 50, 8, P.furD)
      // 背鬃
      for (let i = 0; i < 6; i++) r(g, 20 + i * 7, 24 - (i % 2) * 3, 5, 10, P.ink2)
      // 头
      r(g, 60, 20, 26, 22, P.fur)
      r(g, 82, 30, 10, 9, P.furD)
      r(g, 88, 34, 4, 3, P.ink)
      r(g, 62, 12, 7, 10, P.furD)
      r(g, 74, 12, 7, 10, P.furD)
      // 眼
      r(g, 72, 26, 6, 4, P.red)
      r(g, 82, 26, 5, 4, P.red)
      r(g, 73, 27, 2, 2, 0xffe6a0)
      // 牙
      r(g, 84, 40, 3, 6, P.bone)
      r(g, 79, 40, 3, 5, P.bone)
      // 腿
      r(g, 20, 54, 10, 18, P.furD)
      r(g, 36, 54, 10, 18, P.furD)
      r(g, 50, 54, 10, 18, P.furD)
      r(g, 62, 54, 10, 16, P.furD)
      r(g, 18, 70, 14, 3, P.ink)
      r(g, 48, 70, 14, 3, P.ink)
      // 尾
      r(g, 4, 26, 16, 9, P.furD)
      r(g, 0, 20, 10, 9, P.fur)
      // 项圈
      r(g, 56, 34, 8, 14, P.goldD)
    })

    // ---------------- Boss：獠牙山君（104 x 78）----------------
    TC('boar_king', 104, 78, (g) => {
      r(g, 14, 28, 60, 30, P.boar)
      r(g, 14, 28, 60, 8, 0x7a624d)
      r(g, 18, 40, 46, 4, P.boarD)
      // 背甲
      for (let i = 0; i < 5; i++) r(g, 20 + i * 11, 20, 8, 10, P.stone)
      // 头
      r(g, 70, 34, 26, 22, P.boar)
      r(g, 88, 44, 14, 11, 0x8b6f57)
      // 獠牙
      r(g, 94, 40, 5, 10, P.bone)
      r(g, 88, 38, 4, 9, P.bone)
      r(g, 76, 34, 5, 5, P.boarD)
      // 眼
      r(g, 80, 38, 5, 4, P.red)
      r(g, 90, 38, 4, 3, P.red)
      // 腿
      r(g, 18, 56, 12, 18, P.boarD)
      r(g, 34, 56, 12, 18, P.boarD)
      r(g, 52, 56, 12, 18, P.boarD)
      r(g, 66, 56, 12, 17, P.boarD)
      r(g, 16, 72, 16, 4, P.ink)
      r(g, 50, 72, 16, 4, P.ink)
      // 尾
      r(g, 8, 30, 8, 4, P.boarD)
      // 铁牌
      r(g, 40, 42, 12, 10, P.stone2)
      r(g, 43, 45, 6, 4, P.gold)
    })

    // ---------------- Boss：青岚守山人（118 x 132）----------------
    TC('mountain_keeper', 118, 132, (g) => {
      // 腿
      r(g, 34, 96, 16, 28, P.ink3)
      r(g, 62, 96, 16, 28, P.ink3)
      r(g, 30, 122, 22, 6, P.ink2)
      r(g, 60, 122, 22, 6, P.ink2)
      // 长袍
      r(g, 28, 52, 58, 48, P.ink3)
      r(g, 28, 52, 58, 5, 0x41484a)
      r(g, 34, 60, 46, 32, P.ink2)
      // 腰带
      r(g, 26, 88, 62, 9, P.redD)
      r(g, 52, 86, 12, 13, P.goldD)
      // 肩甲
      r(g, 16, 44, 24, 16, P.stone)
      r(g, 76, 44, 24, 16, P.stone)
      r(g, 16, 44, 24, 4, P.stoneL)
      r(g, 76, 44, 24, 4, P.stoneL)
      // 手臂
      r(g, 14, 58, 14, 34, P.ink3)
      r(g, 86, 58, 14, 34, P.ink3)
      r(g, 12, 86, 18, 12, P.stone2)
      r(g, 84, 86, 18, 12, P.stone2)
      // 头 + 面具
      r(g, 42, 18, 32, 28, P.skinD)
      r(g, 42, 18, 32, 7, P.ink2)
      r(g, 46, 28, 24, 13, 0x3c4244) // 面甲
      r(g, 50, 32, 5, 3, 0xff8a5a)
      r(g, 61, 32, 5, 3, 0xff8a5a)
      r(g, 52, 42, 12, 2, 0x2a2f31)
      // 头盔角
      r(g, 38, 10, 6, 14, P.stone2)
      r(g, 72, 10, 6, 14, P.stone2)
      r(g, 34, 4, 6, 10, P.bone)
      r(g, 76, 4, 6, 10, P.bone)
      // 巨斧
      r(g, 100, 26, 7, 96, 0x6b4a2e) // 柄
      r(g, 88, 20, 26, 30, P.stone2)
      r(g, 88, 20, 26, 6, P.stoneL)
      r(g, 96, 44, 10, 14, P.stone)
      r(g, 92, 26, 4, 18, 0x8e9799)
    })

    // ---------------- 特效 ----------------
    // 弯月光刃：由多条递减圆弧叠出渐变，配 ADD 混合使用
    T('fx_slash', 180, 180, (g) => {
      for (let i = 0; i < 9; i++) {
        const r = 70 - i * 5
        const lw = 14 - i
        const a = 0.1 + i * 0.075
        g.lineStyle(lw, i > 5 ? 0xffffff : 0x9fe8ff, a)
        g.beginPath()
        g.arc(18, 90, r, Phaser.Math.DegToRad(-58), Phaser.Math.DegToRad(58), false)
        g.strokePath()
      }
      g.lineStyle(3, 0xffffff, 0.95)
      g.beginPath()
      g.arc(18, 90, 74, Phaser.Math.DegToRad(-56), Phaser.Math.DegToRad(56), false)
      g.strokePath()
    })

    // 命中爆点：放射尖刺 + 亮核
    T('fx_impact', 160, 160, (g) => {
      const cx = 80, cy = 80
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12 + 0.2
        const len = i % 2 ? 62 : 40
        const w = i % 2 ? 7 : 4
        g.fillStyle(i % 3 === 0 ? 0xfff2c8 : 0xffd27a, 0.55)
        g.beginPath()
        g.moveTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len)
        g.lineTo(cx + Math.cos(a + 0.12) * 12, cy + Math.sin(a + 0.12) * 12)
        g.lineTo(cx + Math.cos(a - 0.12) * 12, cy + Math.sin(a - 0.12) * 12)
        g.closePath()
        g.fillPath()
      }
      for (let r = 26; r > 0; r -= 4) {
        g.fillStyle(0xffffff, 0.10 + (26 - r) * 0.02)
        g.fillCircle(cx, cy, r)
      }
    })

    // 冲击波：椭圆环
    T('fx_shock', 256, 96, (g) => {
      for (let i = 0; i < 5; i++) {
        g.lineStyle(6 - i, 0xffd9a0, 0.10 + i * 0.10)
        g.strokeEllipse(128, 48, 236 - i * 18, 78 - i * 8)
      }
      g.lineStyle(2, 0xffffff, 0.55)
      g.strokeEllipse(128, 48, 244, 84)
    })

    // 护体光罩：六边格 + 球面
    T('fx_shield', 160, 160, (g) => {
      for (let r = 74; r > 40; r -= 6) {
        g.lineStyle(1, 0x9fe0c0, 0.06)
        g.strokeCircle(80, 80, r)
      }
      g.lineStyle(2, 0xbff0dc, 0.75)
      g.strokeCircle(80, 80, 74)
      // 六边格
      const n = 6
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n
        const b = (Math.PI * 2 * (i + 1)) / n
        g.lineStyle(1, 0xbff0dc, 0.35)
        g.lineBetween(80 + Math.cos(a) * 74, 80 + Math.sin(a) * 74, 80 + Math.cos(b) * 74, 80 + Math.sin(b) * 74)
        g.lineStyle(1, 0x9fe0c0, 0.22)
        g.lineBetween(80, 80, 80 + Math.cos(a) * 74, 80 + Math.sin(a) * 74)
      }
      g.fillStyle(0x9fe0c0, 0.10)
      g.fillCircle(80, 80, 74)
    })

    // 粒子点：柔光圆
    T('fx_dot', 32, 32, (g) => {
      for (let r = 15; r > 0; r -= 2) {
        g.fillStyle(0xffffff, 0.05 + (15 - r) * 0.02)
        g.fillCircle(16, 16, r)
      }
    })

    T('spark', 10, 10, (g) => {
      c(g, 5, 5, 4, 0xfff3cf, 1)
      c(g, 5, 5, 2, 0xffffff, 1)
    })

    T('shard', 8, 8, (g) => {
      r(g, 0, 3, 8, 2, 0xe8e2d3)
      r(g, 3, 0, 2, 8, 0xe8e2d3)
    })

    T('ring', 128, 48, (g) => {
      g.lineStyle(4, 0xffe0a8, 0.9)
      g.strokeEllipse(64, 24, 120, 40)
      g.lineStyle(2, 0xffffff, 0.6)
      g.strokeEllipse(64, 24, 96, 28)
    })

    // ---------------- 技能特效素材（都是白色，用 tint 染色） ----------------
    // 柔光球：叠加混合时当作"光"
    T('fx_soft', 96, 96, (g) => {
      for (let r = 46; r > 0; r -= 2) {
        g.fillStyle(0xffffff, 0.010 + Math.pow(1 - r / 46, 2) * 0.055)
        g.fillCircle(48, 48, r)
      }
    })

    // 四芒星：命中瞬间的亮闪
    T('fx_star', 96, 96, (g) => {
      const c = 48
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i
        const len = i % 2 ? 22 : 46
        g.fillStyle(0xffffff, 0.9)
        g.beginPath()
        g.moveTo(c + Math.cos(a) * len, c + Math.sin(a) * len)
        g.lineTo(c + Math.cos(a + 1.57) * 5, c + Math.sin(a + 1.57) * 5)
        g.lineTo(c + Math.cos(a - 1.57) * 5, c + Math.sin(a - 1.57) * 5)
        g.closePath()
        g.fillPath()
      }
      for (let r = 10; r > 0; r -= 2) {
        g.fillStyle(0xffffff, 0.12)
        g.fillCircle(c, c, r)
      }
    })

    // 速度线：一端亮一端淡
    T('fx_streak', 96, 10, (g) => {
      for (let i = 0; i < 6; i++) {
        g.fillStyle(0xffffff, 0.10 + i * 0.05)
        g.fillRect(0, 4 - i * 0.5, 96 - i * 6, 2 + i)
      }
    })

    // 剑气：细长弯月，横着飞
    T('fx_wave', 160, 96, (g) => {
      for (let i = 0; i < 8; i++) {
        g.lineStyle(10 - i, i > 4 ? 0xffffff : 0xdcf0ff, 0.08 + i * 0.08)
        g.beginPath()
        g.arc(24, 48, 62 - i * 3, Phaser.Math.DegToRad(-54), Phaser.Math.DegToRad(54), false)
        g.strokePath()
      }
      g.lineStyle(2, 0xffffff, 0.95)
      g.beginPath()
      g.arc(24, 48, 66, Phaser.Math.DegToRad(-52), Phaser.Math.DegToRad(52), false)
      g.strokePath()
    })

    // 法阵：双环 + 刻度
    T('fx_rune', 192, 192, (g) => {
      g.lineStyle(2, 0xffffff, 0.85)
      g.strokeCircle(96, 96, 88)
      g.lineStyle(1, 0xffffff, 0.5)
      g.strokeCircle(96, 96, 76)
      for (let i = 0; i < 28; i++) {
        const a = (Math.PI * 2 * i) / 28
        const r0 = i % 3 === 0 ? 62 : 70
        g.lineStyle(1, 0xffffff, i % 3 === 0 ? 0.9 : 0.35)
        g.lineBetween(
          96 + Math.cos(a) * r0, 96 + Math.sin(a) * r0,
          96 + Math.cos(a) * 88, 96 + Math.sin(a) * 88
        )
      }
    })

    // 地面裂纹：从中心向外的锯齿
    T('fx_crack', 192, 72, (g) => {
      const cx = 96, cy = 34
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 2 * (i / 9) + 0.3
        let px = cx, py = cy
        const steps = 4
        for (let k = 1; k <= steps; k++) {
          const r = (k / steps) * (i % 2 ? 78 : 62)
          const nx = cx + Math.cos(a) * r * (1 + (k % 2 ? 0.12 : -0.06))
          const ny = cy + Math.sin(a) * r * 0.26
          g.lineStyle(Math.max(1, 4 - k * 0.6), 0xffffff, 0.16)
          g.lineBetween(px, py, nx, ny)
          g.lineStyle(Math.max(1, 2.4 - k * 0.4), 0xffffff, 0.85)
          g.lineBetween(px, py, nx, ny)
          px = nx; py = ny
        }
      }
      g.fillStyle(0xffffff, 0.22)
      g.fillEllipse(cx, cy, 38, 10)
    })

    // 光柱：底部亮、向上淡，中间一条更亮的核心
    T('fx_pillar', 64, 256, (g) => {
      for (let y = 0; y < 256; y += 2) {
        const t = y / 256
        const w = 44 * (0.3 + t * 0.7)
        g.fillStyle(0xffffff, 0.55 * Math.pow(t, 0.7))
        g.fillRect(32 - w / 2, y, w, 2)
        // 核心：一直亮到底
        g.fillStyle(0xffffff, 0.5 * Math.pow(t, 0.4))
        g.fillRect(32 - 4, y, 8, 2)
      }
    })

    // 圆环冲击（空气环，不是地面椭圆）
    T('fx_ring', 192, 192, (g) => {
      for (let i = 0; i < 7; i++) {
        g.lineStyle(9 - i, 0xffffff, 0.04 + i * 0.085)
        g.strokeCircle(96, 96, 86 - i * 3)
      }
    })

    // 烟团
    T('fx_smoke', 96, 96, (g) => {
      for (let r = 44; r > 6; r -= 4) {
        g.fillStyle(0xffffff, 0.045)
        g.fillCircle(48 + Phaser.Math.Between(-3, 3), 48 + Phaser.Math.Between(-3, 3), r)
      }
    })

    T('shadow', 44, 16, (g) => {
      // 多层椭圆叠出柔边，硬边阴影会让角色像贴纸
      for (let i = 12; i >= 1; i--) {
        const k = i / 12
        g.fillStyle(0x000000, 0.045 + (1 - k) * 0.05)
        g.fillEllipse(22, 8, 42 * k, 14 * k)
      }
    })

    T('glow', 64, 64, (g) => {
      for (let i = 8; i > 0; i--) {
        g.fillStyle(0x8fe0c0, 0.06)
        g.fillCircle(32, 32, i * 4)
      }
    })

    // 飞剑贴图：用于剑修「万剑归宗」「天外飞仙」
    T('fx_sword', 120, 28, (g) => {
      // 外层剑气柔光
      g.fillStyle(0xffffff, 0.22)
      g.fillTriangle(116, 14, 24, 3, 24, 25)
      // 剑身
      g.fillStyle(0xdff2ff, 0.92)
      g.fillTriangle(114, 14, 26, 8, 26, 20)
      // 剑脊亮白
      g.fillStyle(0xffffff, 1)
      g.fillRect(26, 13, 76, 2)
      // 剑格与剑柄
      g.fillStyle(0xffe099, 0.95)
      g.fillRect(22, 6, 4, 16)
      g.fillStyle(0x8a9eb5, 0.9)
      g.fillRect(6, 12, 16, 4)
    })

    // 明王法轮：用于体修「不动明王」背后旋转佛光
    T('fx_halo', 220, 220, (g) => {
      const cx = 110, cy = 110
      g.lineStyle(3, 0xffffff, 0.85)
      g.strokeCircle(cx, cy, 94)
      g.lineStyle(1.5, 0xffffff, 0.55)
      g.strokeCircle(cx, cy, 80)
      g.lineStyle(2, 0xffffff, 0.7)
      g.strokeCircle(cx, cy, 52)
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8
        g.lineStyle(2.5, 0xffffff, 0.75)
        g.lineBetween(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52, cx + Math.cos(a) * 94, cy + Math.sin(a) * 94)
        g.fillStyle(0xffffff, 0.85)
        g.fillCircle(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94, 4)
      }
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16
        g.fillStyle(0xffffff, 0.35)
        g.fillCircle(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66, 2.5)
      }
    })
  }
}
