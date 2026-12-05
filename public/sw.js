// 素材缓存：首次访问全量下载并存入 Cache Storage，之后直接从本地取
// 策略：/assets/ 走 cache-first；其余（html/js）走 network-first，避免开发时卡在旧版本

const VERSION = 'wdcs-v11'
const CACHE = 'assets-' + VERSION

const PRECACHE = [
  'assets/bg/login.jpg',
  'assets/bg/map2.jpg',
  'assets/bg/map_world.jpg',
  'assets/bg/lv1.jpg',
  'assets/bg/lv2.jpg',
  'assets/bg/lv3.jpg',
  'assets/bg/lv4.jpg',
  'assets/bg/lv5.jpg',
  'assets/bg/lv6.jpg',
  'assets/bg/lv7.jpg',
  'assets/bg/lv8.jpg',
  'assets/bg/lv9.jpg',
  'assets/ui/paper.jpg',
  'assets/ui/skills/bengshan.jpg',
  'assets/ui/skills/tieshankao.jpg',
  'assets/ui/skills/zhendi.jpg',
  'assets/ui/skills/jingang.jpg',
  'assets/ui/skills/budong.jpg',
  'assets/ui/skills/jianqi.jpg',
  'assets/ui/skills/yujian.jpg',
  'assets/ui/skills/wanjian.jpg',
  'assets/ui/skills/jianxin.jpg',
  'assets/ui/skills/tianwai.jpg',
  'assets/ui/skills/lingshi.jpg',
  'assets/ui/skills/lingbao.jpg',
  'assets/ui/skills/shanxian.jpg',
  'assets/ui/skills/yinling.jpg',
  'assets/ui/skills/wanling.jpg',
  'assets/ui/items/weapon_tixiu_low.png',
  'assets/ui/items/weapon_tixiu_mid.png',
  'assets/ui/items/weapon_tixiu_high.png',
  'assets/ui/items/weapon_jianxiu_low.png',
  'assets/ui/items/weapon_jianxiu_mid.png',
  'assets/ui/items/weapon_jianxiu_high.png',
  'assets/ui/items/weapon_lingxiu_low.png',
  'assets/ui/items/weapon_lingxiu_mid.png',
  'assets/ui/items/weapon_lingxiu_high.png',
  'assets/ui/items/armor_tixiu_low.png',
  'assets/ui/items/armor_tixiu_mid.png',
  'assets/ui/items/armor_tixiu_high.png',
  'assets/ui/items/armor_jianxiu_low.png',
  'assets/ui/items/armor_jianxiu_mid.png',
  'assets/ui/items/armor_jianxiu_high.png',
  'assets/ui/items/armor_lingxiu_low.png',
  'assets/ui/items/armor_lingxiu_mid.png',
  'assets/ui/items/armor_lingxiu_high.png',
  'assets/ui/items/acc_r1.png',
  'assets/ui/items/acc_r2.png',
  'assets/ui/items/acc_r3.png',
  'assets/ui/items/fabao_pearl_umbrella.png',
  'assets/ui/items/fabao_jade_gourd.png',
  'assets/ui/items/fabao_spirit_tower.png',
  'assets/ui/items/mat_enhance_stone.png',
  'assets/ui/items/mat_spirit_sand.png',
  'assets/ui/items/mat_breakthrough_pill.png',
  'assets/ui/items/mat_reforge_stone.png',
  'assets/ui/items/mat_protect_talisman.png',
  'assets/chars/tixiu.png',
  'assets/chars/jianxiu.png',
  'assets/chars/lingxiu.png',
  'assets/chars/tixiu_anim.png',
  'assets/chars/jianxiu_anim.png',
  'assets/chars/lingxiu_anim.png',
  'assets/chars/wolf.png',
  'assets/chars/boar.png',
  'assets/chars/fox.png',
  'assets/chars/python.png',
  'assets/chars/golem.png',
  'assets/chars/sword_shade.png',
  'assets/chars/medicine_man.png',
  'assets/chars/wolf_king.png',
  'assets/chars/boar_king.png',
  'assets/chars/mountain_keeper.png',
  'assets/chars/wolf_anim.png',
  'assets/chars/boar_anim.png',
  'assets/chars/fox_anim.png',
  'assets/chars/python_anim.png',
  'assets/chars/golem_anim.png',
  'assets/chars/sword_shade_anim.png',
  'assets/chars/medicine_man_anim.png',
  'assets/chars/wolf_king_anim.png',
  'assets/chars/boar_king_anim.png',
  'assets/chars/mountain_keeper_anim.png',
  'assets/chars/bat.png',
  'assets/chars/fox_daoist.png',
  'assets/chars/vine.png',
  'assets/chars/stone_spirit.png',
  'assets/chars/fox_king.png',
  'assets/chars/python_king.png',
  'assets/chars/valley_lord.png',
  'assets/chars/black_wolf.png',
  'assets/chars/dead_tree.png',
  'assets/chars/bandit.png',
  'assets/chars/spider.png',
  'assets/chars/ghost_vine.png',
  'assets/chars/warlock.png',
  'assets/chars/black_wolf_king.png',
  'assets/chars/tree_king.png',
  'assets/chars/bandit_lord.png',
  'assets/chars/bat_anim.png',
  'assets/chars/fox_daoist_anim.png',
  'assets/chars/vine_anim.png',
  'assets/chars/stone_spirit_anim.png',
  'assets/chars/fox_king_anim.png',
  'assets/chars/python_king_anim.png',
  'assets/chars/valley_lord_anim.png',
  'assets/chars/black_wolf_anim.png',
  'assets/chars/dead_tree_anim.png',
  'assets/chars/bandit_anim.png',
  'assets/chars/spider_anim.png',
  'assets/chars/ghost_vine_anim.png',
  'assets/chars/warlock_anim.png',
  'assets/chars/black_wolf_king_anim.png',
  'assets/chars/tree_king_anim.png',
  'assets/chars/bandit_lord_anim.png',
  'assets/audio/map.mp3',
  'assets/audio/battle.mp3',
  'assets/audio/sfx/atk_tixiu_1.wav',
  'assets/audio/sfx/atk_tixiu_2.wav',
  'assets/audio/sfx/atk_tixiu_3.wav',
  'assets/audio/sfx/atk_jianxiu_1.wav',
  'assets/audio/sfx/atk_jianxiu_2.wav',
  'assets/audio/sfx/atk_jianxiu_3.wav',
  'assets/audio/sfx/atk_lingxiu_1.wav',
  'assets/audio/sfx/atk_lingxiu_2.wav',
  'assets/audio/sfx/atk_lingxiu_3.wav',
  'assets/audio/sfx/hit_light.wav',
  'assets/audio/sfx/hit_heavy.wav',
  'assets/audio/sfx/crit.wav',
  'assets/audio/sfx/hurt.wav',
  'assets/audio/sfx/break_escape.wav',
  'assets/audio/sfx/defeat.wav',
  'assets/audio/sfx/jump.wav',
  'assets/audio/sfx/dash.wav',
  'assets/audio/sfx/skill.wav',
  'assets/audio/sfx/quake.wav',
  'assets/audio/sfx/shield.wav',
  'assets/audio/sfx/ult.wav',
  'assets/audio/sfx/fabao.wav',
  'assets/audio/sfx/boss.wav',
  'assets/audio/sfx/boss_warn.wav',
  'assets/audio/sfx/death.wav',
  'assets/audio/sfx/loot.wav',
  'assets/audio/sfx/levelup.wav',
  'assets/audio/sfx/enhance_ok.wav',
  'assets/audio/sfx/enhance_fail.wav',
  'assets/audio/sfx/sell.wav',
  'assets/audio/sfx/ui.wav',
  'assets/audio/sfx/clear.wav',
  'assets/vfx/aura.png'
]

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // 单个失败不影响整体安装
      Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))
    ).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  if (url.origin !== location.origin) return

  const isAsset = url.pathname.includes('/assets/')

  if (isAsset) {
    // 素材：缓存优先，未命中再请求并回填
    e.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }).catch(() => hit)
      })
    )
    return
  }

  // 页面与脚本：网络优先，断网时回落到缓存
  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy))
      }
      return res
    }).catch(() => caches.match(req))
  )
})
