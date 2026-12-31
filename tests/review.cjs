const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const origin = process.argv[2]
assert.match(origin, /^http:\/\/localhost:\d+$/)
const dir = path.join(__dirname, '../test-results/review')
fs.mkdirSync(dir, { recursive: true })
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 100)))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      if (process.env.CAPTURE === 'assets' && /^\/overview-(light|dark).png$/.test(url.pathname))
        return route.fulfill({ path: path.join(__dirname, '../frontend/public', url.pathname.slice(1)) })
      return route.continue()
    })
    await page.addInitScript(() => {
      const f = window.fetch
      window.fetch = (url, ...args) =>
        f(String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin), ...args)
    })
    const visit = async (hash) => {
      await page.goto(origin + '/index.html#' + hash)
      await page.locator('h1').first().waitFor()
    }
    page.setDefaultTimeout(12000)
    const button = (name) => page.getByRole('button', { name, exact: true }).first()
    await visit('overview')
    await button('Dismiss welcome').click()
    await page.reload()
    await page.waitForSelector('.welcome-section')
    assert.equal(await button('Dismiss welcome').count(), 0)
    if (process.env.CAPTURE === 'assets') {
      for (const theme of ['dark', 'light']) {
        if (!(await page.locator('.app.' + theme).count())) await button('Switch theme').click()
        await page.waitForSelector('[data-connection=Online]')
        await page.waitForTimeout(350)
        assert.equal(await page.locator('.stat strong').first().innerText(), '1,470')
        await page.screenshot({
          path: path.join(__dirname, '../frontend/public/overview-' + theme + '.png'),
          clip: { x: 0, y: 0, width: 1440, height: 720 },
        })
      }
    }
    const routes = {
      home: '.showcase',
      'sign-in': '.authCard',
      register: '.authCard',
      'forgot-password': '.authCard',
      'getting-started': 'main .panel',
      'workspace-settings': 'main input[type=number]',
      'activity-log': 'main input[type=search]',
      'historical-analytics': 'main .panel',
      'my-account': 'main .panel',
    }
    for (const [hash, selector] of Object.entries(routes)) {
      await visit(hash)
      await page.locator(selector).first().waitFor()
      if (hash === 'home') {
        await page.waitForSelector('.evidence')
        assert.ok(
          await page
            .locator('.showcase img')
            .evaluateAll((imgs) => imgs.every((i) => i.naturalWidth === 1440)),
        )
      }
      for (const width of [1440, 360]) {
        await page.setViewportSize({ width, height: 900 })
        for (const theme of ['dark', 'light']) {
          if (!(await page.locator('.app.' + theme).count())) await button('Switch theme').click()
          await page.waitForTimeout(130)
          const issues = await page.evaluate(() => [
            document.documentElement.scrollWidth - innerWidth,
            document.querySelectorAll('dialog[open],.api-error').length,
          ])
          if (issues[0] > 1 || issues[1]) errors.push([hash, width, theme, issues])
          await page.screenshot({
            path: path.join(dir, hash + '-' + theme + '-' + width + '.png'),
            fullPage: true,
          })
        }
      }
      console.log(hash, 'checked')
    }
    await page.setViewportSize({ width: 1280, height: 860 })
    await visit('sign-in')
    await button('Continue as Guest').click()
    await page.waitForSelector('.welcome-section')
    await visit('workspace-settings')
    const inputs = page.locator('main input[type=number]')
    await inputs.first().fill('70')
    assert.ok(await button('Save thresholds').isDisabled())
    await inputs.last().fill('90')
    await button('Save thresholds').click()
    await page.getByText('90% and up').waitFor()
    await page.reload()
    await page.getByText('90% and up').waitFor()
    await visit('overview')
    await page.getByText('Model score ≥ 90%').waitFor()
    await visit('workspace-settings')
    await button('Restore Defaults').click()
    await page.getByText('60% and up').waitFor()
    await visit('activity-log')
    await page.fill('input[type=search]', 'thresholds')
    await page.waitForSelector('main tbody tr')
    assert.equal(await page.locator('main tbody tr').count(), 2)
    assert.deepEqual(errors, [])
    console.log(
      'Onboarding, guest, 36 theme/viewport checks, policy persistence, restoration and activity passed',
    )
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e.message.slice(0, 600))
  process.exitCode = 1
})
