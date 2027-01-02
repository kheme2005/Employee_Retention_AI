// FLOW=maintenance via run_browser.py. Only the disposable loopback API is allowed.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const origin = process.argv[2]
assert.match(origin, /^http:\/\/localhost:\d+$/)
const dir = path.join(__dirname, '../test-results/maintenance')
fs.mkdirSync(dir, { recursive: true })

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' })
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    let exports = 0,
      probes = 0
    await page.route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/' && ++probes === 1) return route.fulfill({ status: 503 })
      if (url.pathname === '/api/work/export') {
        exports++
        const data = req.postDataJSON()
        assert.equal(data.rows.length, 1471)
        assert.match(data.summary, /^Benchmark profiles 1470 /)
        fs.writeFileSync(path.join(dir, 'local.json'), JSON.stringify(data.rows))
      }
      return route.continue()
    })
    await page.addInitScript(() => {
      const f = window.fetch
      window.fetch = (url, ...args) =>
        f(String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin), ...args)
      // Inspect the source Blob without fetching blob: URLs under the site's CSP.
      const create = URL.createObjectURL
      URL.createObjectURL = (file) => {
        window.lastBlobType = file.type
        return create.call(URL, file)
      }
      // Simulate a browser that blocks delayed programmatic downloads.
      document.addEventListener(
        'click',
        (event) => {
          if (!event.isTrusted && event.target.matches('a[download]')) event.preventDefault()
        },
        true,
      )
    })
    const button = (name) => page.getByRole('button', { name, exact: true }).first()
    const visit = (hash) => page.goto(origin + '/index.html#' + hash)
    const fits = async () => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), page.url())
    }
    async function display(width, theme) {
      await page.setViewportSize({ width, height: 850 })
      if (!(await page.locator('.app.' + theme).count())) await button('Switch theme').click()
      await page.locator('.app.' + theme).waitFor()
    }
    await visit('overview')
    await page.getByText(/Startup can take a few minutes after inactivity/).waitFor()
    await page.getByText('Benchmark profiles', { exact: true }).first().waitFor()
    assert.equal(probes, 2)
    await button('Dismiss welcome').click()
    await visit('employees')
    await page.getByLabel('Filter employees').fill('zzzz-missing')
    await page.getByText('No matching records. Try different filters.').waitFor()
    assert.equal(await button('Add Employee').count(), 0)
    await visit('employee-analytics')
    await page.getByLabel('min age').fill('61')
    await page.getByText(/No employees match. Widen/).waitFor()
    console.log('Startup recovery, benchmark label and filtered messages passed')
    await visit('reports-exports')
    const panel = page.locator('.panel').filter({ hasText: 'Workforce analytics' }).first()
    await panel.getByText(/1470 rows/).waitFor()
    const pdf = panel.getByRole('button', { name: 'PDF', exact: true })
    await pdf.click()
    await panel.getByText('Preparing PDF…').waitFor()
    assert.ok(await pdf.isDisabled())
    const link = panel.getByRole('link', { name: 'Download again' })
    await link.waitFor({ timeout: 65000 })
    assert.equal(await page.evaluate(() => window.lastBlobType), 'application/pdf')
    for (const width of [1440, 360])
      for (const theme of ['dark', 'light']) {
        await display(width, theme)
        await fits()
        assert.ok(await link.isVisible())
      }
    const download = page.waitForEvent('download')
    await link.click()
    await (await download).saveAs(path.join(dir, 'local.pdf'))
    assert.equal(exports, 1)
    console.log('PDF recovery with one server request passed')
    const session = await page.context().newCDPSession(page)
    await session.send('WebAuthn.enable')
    await session.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    })
    await display(1440, 'dark')
    await page.locator('.workspace').click()
    await button('Create a passkey').click()
    await page.getByText(/Private · Fictional records/).waitFor()
    for (const width of [1440, 360])
      for (const theme of ['dark', 'light']) {
        await display(width, theme)
        for (const route of [
          'overview',
          'employees',
          'employee-analytics',
          'risk-analytics',
          'reports-exports',
          'predictions',
          'what-if-simulator',
        ]) {
          await visit(route)
          await page
            .getByText(/No employees yet/)
            .first()
            .waitFor()
          if (route === 'overview') await page.getByText('Active profiles', { exact: true }).waitFor()
          assert.ok(await button('Import Employees').isVisible())
          assert.ok(await button('Add Employee').isVisible())
          await fits()
          if (route === 'employees' || route === 'employee-analytics') {
            await button('Add Employee').click()
            await page.getByRole('dialog', { name: 'Add employee' }).waitFor()
            await page.keyboard.press('Escape')
          }
        }
        await button('Import Employees').click()
        await page.locator('input[type=file]').waitFor({ state: 'attached' })
        assert.equal(await page.getByText(/No matching records/).count(), 0)
        await fits()
        console.log('Empty private workspace passed', width, theme)
      }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e.stack)
  process.exitCode = 1
})
