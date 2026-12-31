const { chromium } = require('playwright-core')
const fs = require('node:fs')
const origin = process.argv[2]
if (!/^http:\/\/localhost:\d+$/.test(origin)) throw Error('Expected isolated browser runner')
const mode = process.env.CAPTURE
if (!['after', 'before'].includes(mode)) throw Error('Use before or after')
const dir = require('path').join(__dirname, '../test-results', mode)
fs.mkdirSync(dir, { recursive: true })
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' })
    await p.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(origin + '/')
        ? r.continue()
        : r.abort(),
    )
    await p.addInitScript(() => {
      const f = window.fetch
      window.fetch = (u, ...a) =>
        f(String(u).replace('https://employee-retention-ai-api.onrender.com', location.origin), ...a)
    })
    p.on('pageerror', (e) => {
      console.error(e.message)
      process.exitCode = 1
    })
    await p.goto(origin + '/index.html#overview')
    p.setDefaultTimeout(6000)
    const nav = p.locator('.nav-item')
    await nav.first().waitFor()
    for (let i = 0; i < (await nav.count()); i++) {
      await p.setViewportSize({ width: 1440, height: 950 })
      const name = await nav.nth(i).getAttribute('aria-label')
      await nav.nth(i).click()
      await p.waitForTimeout(400)
      await p.locator('main .enter').waitFor()
      await p.locator('main .skeleton').first().waitFor({ state: 'hidden', timeout: 20000 })
      await p.waitForTimeout(250)
      if (await p.locator('main .api-error').count()) {
        console.error('Request failed', name)
        process.exitCode = 1
      }
      for (const theme of ['dark', 'light']) {
        if (!(await p.locator('.app.' + theme).count())) await p.locator('.theme-button').click()
        for (const width of [1440, 1920, 1280, 1024, 820, 390, 360, 320]) {
          await p.setViewportSize({ width, height: 950 })
          await p.waitForTimeout(75)
          const issues = await p.evaluate(() => {
            const bad = [...document.querySelectorAll('main *, .top *')].filter((e) => {
              if (!e.clientWidth || e.closest('.scroll, svg, .plot, .popover, select')) return false
              const rect = e.getBoundingClientRect()
              return (
                rect.right > innerWidth + 2 ||
                rect.left < -2 ||
                (e.matches('button,label,h1,h2,.stat strong') && e.scrollWidth > e.clientWidth + 2)
              )
            })
            return [
              document.documentElement.scrollWidth - innerWidth,
              ...bad.map((e) => e.tagName + '.' + e.className).slice(0, 4),
            ]
          })
          if (issues[0] > 1 || issues.length > 1) {
            console.error(name, theme, width, issues)
            process.exitCode = 1
          }
          if (width === 1440 || width === 390)
            await p.screenshot({
              path:
                dir +
                '/' +
                (width === 1440 && theme === 'dark' ? i : i + '-' + theme + '-' + width) +
                '.png',
              fullPage: true,
            })
        }
      }
      console.log(i, name, 'checked')
    }
  } finally {
    await browser.close()
  }
})()
