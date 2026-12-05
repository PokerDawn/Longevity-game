import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
const errors = []
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
await page.goto('http://127.0.0.1:5273/', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
await page.locator('[data-name]').fill('地图测')
await page.locator('[data-pwd]').fill('1234')
await page.locator('[data-go]').click(); await page.waitForTimeout(700)
await page.locator('[data-cls="tixiu"]').click(); await page.waitForTimeout(2000)
await page.screenshot({ path: 'tools/shots/20-map.png' })
const b = await page.locator('canvas').boundingBox()
// 悬停第一个地标
await page.mouse.move(b.x + b.width * 148/640, b.y + b.height * 268/360)
await page.waitForTimeout(600)
await page.screenshot({ path: 'tools/shots/21-map-hover.png' })
console.log('errors', errors.length ? errors.slice(0,3).join('\n') : '(none)')
await browser.close()
