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
        f(String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin), ...args)
    })
    const p = await context.newPage()
    p.setDefaultTimeout(20000)
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 70)))
    p.on('dialog', (d) => d.accept())
    await p.goto(origin + '/index.html#overview')
    return p
  }
  const page = await open()
  const nav = async (name) => {
    if (page.viewportSize().width <= 1000)
      await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('link', { name, exact: true }).click()
    await page.getByRole('heading', { name, level: 1, exact: true }).waitFor()
    await page.locator('main .enter').waitFor()
  }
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
    for (const scenario of [
      workflows,
      passkeys,
      recovery,
      ...(process.env.TEST_MAILBOX ? [email] : []),
      ...(process.env.FLOW === 'google' ? [google] : []),
    ]) {
      if (!process.env.FLOW || process.env.FLOW === scenario.name) await run(browser, scenario)
    }
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err.message.slice(0, 500))
  process.exitCode = 1
})

const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
async function predict(page) {
  await page.click('.sample-fill-button')
  await page.fill('[name=Age]', '12')
  assert.equal(await page.locator('[name=Age]').evaluate((e) => e.checkValidity()), false)
  await page.click('.clear-form-button')
  assert.equal(await page.inputValue('[name=Age]'), '')
  await page.click('.sample-fill-button')
  for (let i = 0; i < 5; i++) await page.click('.prediction-page [type=submit]')
  await page.waitForSelector('.prediction-result-details')
}
async function workflows({ page, nav, wait, open }) {
  await wait('.welcome-section')
  await button(page, 'Collapse sidebar').click()
  await page.reload()
  await wait('.app.compact')
  await button(page, 'Expand sidebar').click()
  await nav('Employee Analytics')
  for (const [dept, total] of [
    ['Sales', 446],
    ['Human Resources', 63],
    ['Research & Development', 961],
    ['', 1470],
  ]) {
    await page.locator('main select').first().selectOption(dept)
    assert.equal(
      (await page.locator('.stat strong').first().innerText()).replaceAll(',', ''),
      String(total),
    )
  }
  await nav('Predictions')
  await predict(page)
  await wait('.prediction-page .retention-primary')
  await page.fill('.prediction-page input[type=date]', '2030-01-01')
  await page.fill('.prediction-page textarea', 'Fictional plan A')
  await page.click('.prediction-page .retention-primary')
  await button(page, 'View Retention Plans').click()
  await wait('.plan')
  await button(page, 'New plan').click()
  await page.locator('dialog select[aria-label="Select employee"]').selectOption('demo-1')
  await page.fill('dialog textarea', 'Fictional plan B')
  await button(page.locator('dialog'), 'Create plan').click()
  await page.waitForSelector('dialog', { state: 'hidden' })
  assert.equal(await page.locator('.plan').count(), 2)
  await button(page, 'Board').click()
  const card = page.locator('article').filter({ hasText: 'Fictional plan B' })
  for (const status of ['Pending', 'In Progress', 'Completed']) {
    if (status !== 'Pending') await card.locator('select').selectOption(status)
    await page.waitForFunction(
      (s) =>
        [...document.querySelectorAll('.lane')].some(
          (l) => l.querySelector('h3').textContent === s && l.innerText.includes('Fictional plan B'),
        ),
      status,
    )
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 770 })
      await card.getByText('Delete').scrollIntoViewIfNeeded()
      assert.ok(
        await card.evaluate(
          (e) =>
            e.scrollHeight <= e.clientHeight + 1 && document.documentElement.scrollWidth === innerWidth,
        ),
      )
      await card.getByText('Edit').click()
      await page.locator('dialog textarea').fill('Fictional plan B ' + status)
      await button(page, 'Save changes').click()
      await page.waitForSelector('dialog', { state: 'hidden' })
    }
  }
  await page.reload()
  await wait('.plan')
  assert.equal(await card.locator('select').inputValue(), 'Completed')
  await nav('Risk Analytics')
  await page.selectOption('[aria-label="All risk levels"]', 'High')
  await page.locator('.risk-table th button').nth(3).click()
  await page.locator('.risk-table tbody .link').first().click()
  await button(page, 'Explain current inputs').click()
  await page
    .getByText(/log-odds/)
    .first()
    .waitFor()
  await button(page, 'Close').click()
  await nav('Prediction History')
  await wait('.history-table')
  await button(page, '#1 Details').click()
  await button(page, 'Open simulator').click()
  await button(page, 'Compare scenario').click()
  await page.getByText('0.00 pp', { exact: true }).waitFor()
  await nav('Prediction History')
  const download = page.waitForEvent('download')
  await button(page, 'CSV').click()
  assert.ok((await (await download).suggestedFilename()).endsWith('.csv'))
  const second = await open()
  await second.getByRole('link', { name: 'Prediction History' }).click()
  await second.locator('.history-empty').waitFor()
  await button(page, 'Clear all').click()
  await button(page, 'Confirm').click()
  await wait('.history-empty')
  console.log(
    'Manual prediction, benchmark plan, status changes, mobile scrolling, history, risk, isolation and downloads passed',
  )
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
  }
  await wait('.welcome-section')
  await page.click('.workspace')
  await verifyDialog('Create a passkey')
  await page.getByText('Private · Fictional records').waitFor()
  await nav('Import & Bulk Prediction')
  const pending = page.waitForEvent('download')
  await button(page, 'XLSX template').click()
  const template = await pending
  const path = await template.path()
  assert.ok(path)
  await page.locator('input[type=file]').setInputFiles({
    name: 'fictional.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: require('node:fs').readFileSync(path),
  })
  await button(page, 'Confirm import').click()
  await button(page, 'Select import').click()
  await page.getByLabel('Save predictions to history').check()
  await button(page, 'Predict selected (1)').click()
  await page.getByText('Batch results', { exact: true }).waitFor()
  await nav('Risk Analytics')
  await page.locator('.risk-table tbody .link').first().click()
  await button(page, 'Model insights').click()
  await page.getByText('Increasing risk', { exact: true }).waitFor()
  await button(page, 'Open simulator').click()
  await page.getByLabel('Overtime', { exact: true }).selectOption('No')
  await button(page, 'Save privately').click()
  await button(page, 'Load').waitFor()
  await page.reload()
  await button(page, 'Load').click()
  await page.locator('.scenario-delta').waitFor()
  for (const name of ['Training option', 'Salary option']) {
    await page.getByLabel('Scenario name').fill(name)
    await page
      .locator('.control input[type=number]')
      .first()
      .fill(name.startsWith('Training') ? '6000' : '6200')
    await button(page, 'Compare scenario').click()
    await page.getByRole('heading', { name, exact: true }).waitFor()
  }
  assert.equal(await page.locator('.scenario-delta').count(), 3)
  for (const delta of await page.locator('.scenario-delta').allTextContents())
    assert.match(delta, /^(?:[+-]\d+\.\d{2}|0\.00) pp$/)
  await page.getByLabel('Scenario name').fill('Fourth')
  assert.ok(await button(page, 'Compare scenario').isDisabled())
  await nav('Employees')
  await button(page, 'Plan').click()
  await button(page, 'Create plan').click()
  await page.waitForSelector('dialog', { state: 'hidden' })
  await nav('Retention Plans')
  await page.locator('article select').selectOption('Completed')
  await page.waitForFunction(() => document.querySelector('article select')?.value === 'Completed')
  await button(page, 'Follow up').click()
  await page.fill('[name=responsible]', 'Fictional owner')
  await page.fill('[name=action]', 'Practice conversation')
  await page.fill('[name=intervention]', '2025-01-01')
  await page.selectOption('[name=outcome]', 'Retained')
  await page.fill('[name=outcome_date]', '2025-02-01')
  await button(page, 'Record outcome').click()
  await page.getByText(/100.0% retained/).waitFor()
  await nav('Employees')
  await button(page, 'Profile').click()
  await button(page, 'Edit').click()
  await page.locator('dialog input[name=name]').fill('Fictional example ' + 'Z'.repeat(75))
  await button(page, 'Save employee').click()
  await page.waitForSelector('dialog', { state: 'hidden' })
  await page.setViewportSize({ width: 320, height: 800 })
  await button(page, 'Profile').click()
  assert.ok(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await button(page, 'Archive').click()
  await button(page, 'Confirm').click()
  await page.waitForSelector('dialog', { state: 'hidden' })
  await button(page, 'Show archived').click()
  await button(page, 'Profile').click()
  await button(page, 'Restore').click()
  await button(page, 'Confirm').click()
  await page.waitForSelector('dialog', { state: 'hidden' })
  await button(page, 'Show active').click()
  await button(page, 'Profile').waitFor()
  await page.setViewportSize({ width: 1440, height: 900 })
  console.log('Three comparisons, comparison cap, long name, profile edit, archive and restore passed')
  await nav('Reports & Exports')
  const pdf = page.waitForEvent('download')
  await button(page.locator('section').filter({ hasText: 'Retention outcomes' }), 'PDF').click()
  assert.equal(
    require('node:fs')
      .readFileSync(await (await pdf).path())
      .subarray(0, 4)
      .toString(),
    '%PDF',
  )
  await nav('Prediction History')
  await wait('.history-table')
  assert.equal(await page.locator('.history-table tbody tr').count(), 1)
  assert.ok(
    await page.evaluate(
      () =>
        ![...Object.values(sessionStorage), ...Object.values(localStorage)].some((v) =>
          String(v).includes('session_'),
        ),
    ),
  )
  await page.click('.workspace')
  await button(page, 'Sign out').click()
  await wait('.history-empty')
  await page.click('.workspace')
  await verifyDialog('Sign in with a passkey')
  await wait('.history-table')
  const visitor = await open()
  await visitor.getByRole('link', { name: 'Prediction History' }).click()
  await visitor.locator('.history-empty').waitFor()
  console.log(
    'Passkey, Excel, bulk, SHAP, persisted scenario, refresh, plan, outcome, PDF, sign-out and login passed',
  )
}

async function recovery({ page, nav, wait }) {
  await wait('.welcome-section')
  await nav('Predictions')
  let saves = 0,
    manual = 0,
    reads = 0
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
  await predict(page)
  await page
    .locator('.prediction-result [role=alert]')
    .filter({ hasText: /History save could not be confirmed/ })
    .waitFor()
  await button(page, 'Retry recommendations').click()
  await wait('.prediction-page .retention-primary')
  assert.equal(manual, 2)
  assert.equal(saves, 1)
  await nav('Prediction History')
  await wait('.history-page .api-error')
  await button(page.locator('.history-page'), 'Retry').click()
  await wait('.history-empty')
  await page.context().setOffline(true)
  await wait('.app[data-connection="Offline"]')
  await page.context().setOffline(false)
  await wait('.app[data-connection="Online"]')
  assert.equal(saves, 1)
  console.log('Read retry, independent SHAP recovery, failed history save, offline and reconnect passed')
}

async function google({ page, nav, wait }) {
  await page.addInitScript(() => {
    let options
    window.google = {
      accounts: {
        id: {
          initialize(value) {
            options = value
          },
          renderButton(node) {
            if (
              options.auto_select !== false ||
              options.ux_mode !== 'popup' ||
              options.client_id !== '123-fixture.apps.googleusercontent.com'
            )
              throw Error('Unexpected GIS options')
            const choice = document.createElement('button')
            choice.textContent = 'Test account'
            choice.onclick = () => options.callback({ credential: 'fixture-' + options.nonce })
            node.append(choice)
          },
        },
      },
    }
  })
  for (const route of ['register', 'sign-in']) {
    await page.goto(origin + '/index.html#' + route)
    await page.reload()
    await button(page, 'Continue with Google').click()
    await button(page, 'Test account').click()
    await wait('.welcome-section')
    await nav('My Account')
    await page.getByText('Linked', { exact: true }).first().waitFor()
    await button(page, 'Sign out everywhere').click()
    await button(page, 'Confirm').click()
    await wait('.authCard')
  }
  console.log('Simulated Google registration, sign-in and session revocation passed')
}

async function email({ page, nav, wait }) {
  const fs = require('node:fs'),
    path = require('node:path')
  const address = 'review@example.org'
  let secret = require('node:crypto').randomBytes(24).toString('hex')
  const visit = (route) => page.goto(origin + '/index.html#' + route)
  async function verify(purpose) {
    await page.fill('input[type=email]', address)
    await button(page, 'Send verification code').click()
    await wait('[name=code]')
    assert.ok(await page.getByRole('button', { name: /Resend in/ }).isDisabled())
    await visit(purpose === 'register' ? 'verify-email' : 'reset-password')
    await wait('[name=code]')
    await page.fill('input[type=email]', address)
    const file = path.join(process.env.TEST_MAILBOX, purpose + '.mail')
    await page.fill('[name=code]', fs.readFileSync(file, 'utf8'))
    await page.fill('[name=password]', secret)
    await page.fill('[name=repeat]', secret)
    await page.click('.authCard form .primary')
  }
  await visit('sign-in')
  await button(page, 'Continue as Guest').click()
  await wait('.welcome-section')
  await visit('register')
  await verify('register')
  await wait('.welcome-section')
  await page.reload()
  await wait('.welcome-section')
  await nav('My Account')
  await page.getByText(address, { exact: false }).first().waitFor()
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
  await button(page, 'Add passkey').click()
  await page.getByText('Registered', { exact: true }).waitFor()
  await button(page, 'Sign out everywhere').click()
  await button(page, 'Confirm').click()
  await wait('.authCard')
  await visit('forgot-password')
  secret = require('node:crypto').randomBytes(24).toString('hex')
  await verify('reset')
  await page.getByText(/Password updated/).waitFor()
  await visit('sign-in')
  await page.fill('input[type=email]', address)
  await page.fill('[name=password]', secret)
  await button(page, 'Sign in').click()
  await wait('.welcome-section')
  await nav('Activity Log')
  await page.getByText('Passkey added', { exact: true }).waitFor()
  assert.equal((await page.locator('tbody').innerText()).includes(address), false)
  console.log(
    'Temporary mailbox registration, passkey linking, revocation, recovery, password login and activity isolation passed',
  )
}
