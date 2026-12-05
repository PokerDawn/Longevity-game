import Phaser from 'phaser'
import BootScene from './scenes/BootScene.js'
import MapScene from './scenes/MapScene.js'
import BattleScene from './scenes/BattleScene.js'
import { PHYS, RENDER_W, RENDER_H } from './data/gameData.js'
import { positionHud } from './ui/hud.js'

// 画布 1280×720，场景相机 zoom = 2，世界坐标仍按 640×360 设计 → 原生 720p，不再 CSS 放大

const config = {
  type: Phaser.AUTO,
  parent: 'holder',
  width: RENDER_W,
  height: RENDER_H,
  backgroundColor: '#07090a',
  pixelArt: false,
  antialias: true,
  roundPixels: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: PHYS.gravity },
      debug: false
    }
  },
  scene: [BootScene, MapScene, BattleScene]
}

const game = new Phaser.Game(config)
window.__game = game

// HUD 是 DOM，需要跟着画布一起摆位
const hudRoot = document.getElementById('hud-root')
function syncHud() {
  positionHud(hudRoot)
}
window.addEventListener('resize', () => setTimeout(syncHud, 60))
setTimeout(syncHud, 300)
setTimeout(syncHud, 1200)
game.events.on('step', () => {
  if (!hudRoot._synced) {
    syncHud()
    hudRoot._synced = true
  }
})

// 阻止空格滚动页面
window.addEventListener('keydown', (e) => {
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault()
}, { passive: false })

// 素材缓存：首次访问后素材落在本地，二次进入几乎瞬间加载
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL || './'}sw.js`
    navigator.serviceWorker.register(swUrl).catch(() => {})
  })
}
