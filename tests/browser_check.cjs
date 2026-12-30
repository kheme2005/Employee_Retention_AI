const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const origin = process.argv[2]
assert.match(origin, /^http:\/\/localhost:\d+$/)

async function run(browser, scenario) {
  const errors = []
  async function open() {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: 'block',
    })
    // Enforce loopback even if the frontend starts using another API client.
    await context.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(origin + '/')
        ? route.continue()
        : route.abort(),
    )
    await context.addInitScript(() => {
      const f = window.fetch
      window.fetch = (url, ...args) =>
        f(
          String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin),
          ...args,
        )
    })
    const p = await context.newPage()
    p.setDefaultTimeout(20000)
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 70)))
    p.on('dialog', (d) => d.accept())
    await p.goto(origin + '/index.html')
    return p
  }
  const page = await open()
  const nav = (name) => page.locator('.nav-item').filter({ hasText: name }).click()
  const wait = (selector) => page.locator(selector).first().waitFor()
  try {
    await scenario({ page, nav, wait, open, errors })
    assert.deepEqual(errors, [])
  } finally {
    for (const context of browser.contexts()) await context.close()
  }
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const scenario of [workflows, passkeys, layout, recovery]) await run(browser, scenario)
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err.message.slice(0, 500))
  process.exitCode = 1
})

async function workflows({ page, nav, wait, open }) {
  const count = async (selector, n) =>
    page.waitForFunction(([sel, n]) => document.querySelectorAll(sel).length === n, [selector, n])
  await nav('Employee Analytics')
  for (const [department, n] of [
    ['Sales', 446],
    ['Human Resources', 63],
    ['Research & Development', 961],
    ['All', 1470],
  ]) {
    await page.selectOption('select.analytics-filter', department)
    await page.waitForFunction(
      (n) =>
        [...document.querySelectorAll('main h2')].some(
          (x) => x.textContent.replaceAll(',', '') === String(n),
        ),
      n,
    )
  }
  console.log('All four department totals passed')
  await nav('Predictions')
  await page.click('.sample-fill-button')
  await page.fill('[name=Age]', '12')
  assert.equal(await page.locator('[name=Age]').evaluate((e) => e.checkValidity()), false)
  await page.click('.clear-form-button')
  assert.equal(await page.inputValue('[name=Age]'), '')
  await page.click('.sample-fill-button')
  await page.click('.prediction-page [type=submit]')
  await wait('.prediction-page .retention-primary')
  await page.fill('.prediction-page input[type=date]', '2030-01-01')
  await page.fill('.prediction-page textarea', 'Sample A')
  await page.click('.prediction-page .retention-primary')
  await page.getByText('View Retention Plans').click()
  await wait('.retention-plan-card')
  await page.selectOption('#retention-employee', '1')
  await wait('.retention-action')
  for (const box of await page.locator('.retention-action input').all()) await box.uncheck()
  await page.fill('#retention-notes', 'Sample B')
  await page.click('form .retention-primary')
  await count('.retention-plan-card', 2)
  await page.reload()
  await count('.retention-plan-card', 2)
  await page.fill('.retention-filters input', 'Dataset')
  await count('.retention-plan-card', 1)
  assert.match(await page.innerText('.retention-plan-actions'), /0 action/)
  await page.getByText('Manage', { exact: true }).click()
  await page.selectOption('.retention-edit select', 'Completed')
  await page.waitForFunction(
    () => document.querySelector('.retention-status')?.textContent === 'Completed',
  )
  await page.fill('.retention-filters input', 'Manual')
  await page.waitForFunction(() =>
    document.querySelector('.retention-plan-top strong')?.textContent.includes('Manual'),
  )
  await page.getByText('Manage', { exact: true }).click()
  assert.equal(await page.inputValue('.retention-edit textarea'), 'Sample A')
  assert.equal(await page.inputValue('.retention-edit input'), '2030-01-01')
  await page.fill('.retention-edit textarea', 'Updated')
  await page.locator('.retention-edit textarea').blur()
  await page.waitForSelector('.retention-edit', { state: 'detached' })
  await page.reload()
  await count('.retention-plan-card', 2)
  await page.selectOption('.retention-filters select', 'Completed')
  await count('.retention-plan-card', 1)
  await page.click('.retention-delete')
  await page.getByText('No retention plans yet').waitFor()
  await page.selectOption('.retention-filters select', 'All')
  await count('.retention-plan-card', 1)
  await page.getByText('Manage', { exact: true }).click()
  assert.equal(await page.inputValue('.retention-edit textarea'), 'Updated')
  console.log('Manual and dataset plans, edits, dates, filters, status, refresh, deletion passed')
  await nav('What-if Simulator')
  await page.click('.sim-run-button')
  await wait('.sim-delta')
  assert.match(await page.innerText('.sim-delta strong'), /^0\.00/)
  const overtime = page.locator('.sim-edit-grid select').first()
  await overtime.selectOption((await overtime.inputValue()) === 'Yes' ? 'No' : 'Yes')
  await page.click('.sim-run-button')
  await wait('.sim-change-row')
  assert.doesNotMatch(await page.innerText('.sim-delta strong'), /^0\.00/)
  await page.click('.sim-reset-button')
  assert.equal(await page.locator('.sim-delta').count(), 0)
  await nav('Prediction History')
  await count('.history-table tbody tr', 1)
  await page.fill('.history-search input', 'sales')
  await count('.history-table tbody tr', 1)
  await page.click('.history-view')
  await wait('.history-modal')
  await page.click('.history-modal-close')
  const download = page.waitForEvent('download')
  await page.click('.history-export')
  const file = await download
  const exported = require('node:fs').readFileSync(await file.path(), 'utf8')
  assert.equal(exported.trim().split('\n').length, 2)
  assert.ok(exported.includes('Sales'))
  const other = await open()
  for (const [name, sel] of [
    ['Prediction History', '.history-empty'],
    ['Retention Plans', '.retention-empty strong'],
  ]) {
    await other.locator('.nav-item', { hasText: name }).click()
    await other.waitForSelector(sel)
  }
  await page.click('.history-clear')
  await wait('.history-empty')
  console.log('Simulation, history snapshot and filtered CSV, second visitor isolation and clear passed')
  await nav('Risk Analytics')
  await wait('.risk-employee-link')
  const selects = page.locator('main select')
  await selects.nth(1).selectOption('High')
  await selects.nth(2).selectOption('asc')
  const riskRows = page.locator('table.risk-table').last().locator('tbody tr')
  assert.equal(await riskRows.count(), 100)
  await riskRows.first().locator('button').click()
  await wait('.risk-profile-disclaimer')
  console.log('Risk filtering, sorting and opening a profile passed')
}

async function passkeys({ page, nav, wait, open }) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  async function verifyDialog(action) {
    await page.getByRole('button', { name: action, exact: true }).click()
    await page.waitForFunction(
      () => !document.querySelector('dialog[open]') || document.querySelector('dialog [role=alert]'),
    )
    const msg = page.locator('dialog [role=alert]')
    if (await msg.count()) throw Error('Passkey verification: ' + (await msg.textContent()))
    await page.locator('button.top-avatar', { hasText: 'Me' }).waitFor()
  }
  await nav('Prediction History')
  await wait('.history-empty')
  await page.click('.top-avatar')
  await verifyDialog('Create a passkey')
  console.log('Registration with virtual passkey and user verification passed')
  await nav('Predictions')
  await page.click('.sample-fill-button')
  await page.click('.prediction-page [type=submit]')
  await wait('.prediction-page .retention-primary')
  await nav('Prediction History')
  await wait('.history-table tbody tr')
  assert.equal(await page.locator('.history-table tbody tr').count(), 1)
  await page.reload()
  await wait('dialog[open]')
  assert.equal(await page.locator('.history-table tbody tr').count(), 0)
  await verifyDialog('Sign in with a passkey')
  await wait('.history-table tbody tr')
  assert.equal(await page.locator('.history-table tbody tr').count(), 1)
  assert.ok(
    await page.evaluate(
      () =>
        ![...Object.values(sessionStorage), ...Object.values(localStorage)].some((v) =>
          String(v).includes('session_'),
        ),
    ),
  )
  await page.click('.top-avatar')
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await wait('.history-empty')
  const visitor = await open()
  await visitor.locator('.nav-item', { hasText: 'Prediction History' }).click()
  await visitor.waitForSelector('.history-empty')
  console.log('Passkey login after refresh, account isolation, sign-out and guest separation passed')
}

async function layout({ page, nav, wait, errors }) {
  const pages = {
    Overview: '.welcome-section',
    'Employee Analytics': '.analytics-filter',
    Predictions: '.prediction-form',
    'Prediction History': '.history-panel',
    'Risk Analytics': '.risk-table',
    'Model Insights': '.mi-chart',
    'Retention Plans': '.retention-panel',
    'What-if Simulator': '.sim-edit-grid',
  }
  for (const [name, sel] of Object.entries(pages)) {
    await nav(name)
    await wait(sel)
    if (name === 'Predictions') {
      await page.click('.sample-fill-button')
      await page.click('.prediction-page [type=submit]')
      await wait('.prediction-page .retention-primary')
      await page.fill('.prediction-page textarea', 'Layout test')
      await page.click('.prediction-page .retention-primary')
      await page.getByText('View Retention Plans').waitFor()
    }
    if (name === 'Retention Plans') {
      await wait('.retention-plan-card')
      await page.locator('.retention-plan-actions button').first().click()
      await wait('.retention-edit')
    }
    if (name === 'Model Insights') {
      await page.fill('.mi-search input', '1')
      await page.click('.mi-search button')
      await wait('.mi-result')
    }
    let results = []
    for (const width of [1440, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 840 })
      for (const theme of ['dark', 'light']) {
        if (!(await page.locator('.app.' + theme).count())) await page.click('.theme-button')
        await page.waitForTimeout(210)
        const issues = await page.evaluate(() => {
          const tooWide = document.documentElement.scrollWidth - innerWidth
          const bad = []
          for (const e of document.querySelectorAll('main *')) {
            const rect = e.getBoundingClientRect()
            if (!rect.width || e.closest('table,svg,.recharts-wrapper,[role=tooltip]')) continue
            const container = e.closest('.rechart-area,.mi-chart,.history-table-wrap,.risk-table-wrap')
            if (
              container &&
              container !== e &&
              ['auto', 'scroll'].includes(getComputedStyle(container).overflowX)
            )
              continue
            if (
              (rect.right > innerWidth + 2 || rect.left < -2) &&
              !e.closest('.history-table-wrap,.risk-table-wrap')
            )
              bad.push(e.className || e.tagName)
          }
          return {
            tooWide,
            bad: [...new Set(bad)].slice(0, 4),
            charts: [...document.querySelectorAll('.recharts-responsive-container')].filter(
              (e) => !e.clientWidth || !e.clientHeight,
            ).length,
          }
        })
        if (issues.tooWide > 1 || issues.bad.length || issues.charts)
          results.push([width, theme, issues])
      }
    }
    console.log(name, results.length ? results : 'both themes passed at four widths')
    if (results.length) errors.push('Check layout ' + name)
    await page.reload()
    await wait(sel)
  }
}

async function recovery({ page, nav, wait }) {
  let reads = 0,
    saves = 0,
    manual = 0
  await page.route('**/api/history**', (route) => {
    if (route.request().method() === 'POST') {
      saves++
      return route.abort()
    }
    if (!reads++) return route.fulfill({ status: 500, body: 'Unavailable' })
    return route.continue()
  })
  await page.route('**/api/insights/manual', (route) =>
    ++manual === 1 ? route.fulfill({ status: 503 }) : route.continue(),
  )
  await nav('Predictions')
  await page.click('.sample-fill-button')
  await page.click('.prediction-page [type=submit]')
  await wait('.prediction-result-details')
  await page.getByText(/History save could not be confirmed/).waitFor()
  await page.getByText('Retry recommendations').click()
  await wait('.prediction-page .retention-primary')
  assert.equal(manual, 2)
  assert.equal(saves, 1)
  await nav('Prediction History')
  await wait('.history-page .api-error')
  assert.equal(await page.locator('.history-empty').count(), 0)
  await page.click('.history-page .api-error button')
  await wait('.history-empty')
  console.log('Failed save and read recovery, retained score, independent recommendation retry passed')
  await page.setViewportSize({ width: 320, height: 844 })
  for (const [name, selector] of [
    ['Employee Analytics', '.rechart-area'],
    ['Model Insights', '.mi-chart'],
  ]) {
    await nav(name)
    await wait(selector)
    if (name === 'Model Insights') {
      await page.fill('.mi-search input', '1')
      await page.click('.mi-search button')
      await wait('.mi-result')
    }
    for (const theme of ['dark', 'light']) {
      if (!(await page.locator('.app.' + theme).count())) await page.click('.theme-button')
      await page.waitForTimeout(350)
      const pass = await page.evaluate((sel) => {
        const charts = Array.from(document.querySelectorAll(sel))
        return (
          document.documentElement.scrollWidth === innerWidth &&
          charts.every((el) => {
            el.scrollLeft = el.scrollWidth
            return (
              el.scrollLeft > 0 &&
              el.getBoundingClientRect().right <= innerWidth &&
              el.querySelector('svg')?.getBoundingClientRect().width > 0
            )
          })
        )
      }, selector)
      assert.ok(pass, name + ' ' + theme)
    }
  }
  console.log('320px charts scroll inside the card with no page overflow in both themes')
  await nav('What-if Simulator')
  await wait('.sim-run-button')
  await page.context().setOffline(true)
  await wait('.app[data-connection="Offline"]')
  assert.ok((await page.locator('.sim-status').innerText()).includes('OFFLINE'))
  await page.context().setOffline(false)
  await wait('.app[data-connection="Online"]')
  assert.equal(saves, 1)
  console.log('Mobile offline and reconnect passed')
}
