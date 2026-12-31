const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path'),
  fs = require('node:fs')
const origin = process.argv[2]
assert.match(origin, /^http:\/\/localhost:\d+$/)
const dir = path.join(__dirname, '../test-results/polish')
fs.mkdirSync(dir, { recursive: true })
let stage = 'initial'
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(9000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    await page.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(origin + '/')
        ? route.continue()
        : route.abort(),
    )
    await page.addInitScript(() => {
      sessionStorage.setItem('retainai.private', 'yes')
      const send = window.fetch
      window.fetch = (url, ...args) =>
        send(
          String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin),
          ...args,
        )
    })
    const button = (name) => page.getByRole('button', { name, exact: true }).first()
    const wait = (sel) => page.locator(sel).first().waitFor()
    async function visit(hash) {
      stage = hash
      await page.goto(origin + '/index.html#' + hash)
      await page.waitForFunction(
        (h) =>
          document
            .querySelector('main h1')
            ?.innerText.toLowerCase()
            .replaceAll(' & ', '-')
            .replaceAll(' ', '-') === h,
        hash,
      )
      await wait('main .enter')
    }
    const stat = (name) => page.locator('button.stat').filter({ hasText: name })
    async function fit(name) {
      await page.evaluate(() => document.fonts.ready)
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
        false,
        name,
      )
      assert.equal(
        await page
          .locator('.plan,.lane,.board,dialog[open]')
          .evaluateAll((els) =>
            els.every(
              (el) =>
                el.scrollWidth <= el.clientWidth + 1 &&
                (!el.matches('.plan,.lane') || el.scrollHeight <= el.clientHeight + 1),
            ),
          ),
        true,
        name + ' clipping',
      )
    }
    async function shot(name) {
      await page.screenshot({ path: path.join(dir, name + '.png') })
    }
    if (!process.env.LAYOUT_ONLY) {
      // Native input and change events can be separated by a React render, unlike selectOption.
      await visit('predictions')
      const field = (name) => page.locator(`select[name="${name}"]`)
      await button('Next').click()
      assert.equal(await field('MaritalStatus').getAttribute('aria-invalid'), 'true')
      await field('MaritalStatus').press('m')
      await field('Gender').press('f')
      assert.equal(await field('MaritalStatus').inputValue(), 'Married')
      assert.equal(await field('MaritalStatus').getAttribute('aria-invalid'), 'false')
      assert.equal(await field('Gender').inputValue(), 'Female')
      await page.getByLabel('Select employee').selectOption({ index: 2 })
      await field('MaritalStatus').press('End')
      await field('MaritalStatus').press('ArrowUp')
      await field('Education').press('End')
      await field('Education').press('ArrowUp')
      for (let i = 0; i < 3; i++) await button('Next').click()
      await field('OverTime').press('End')
      await field('OverTime').press('ArrowUp')
      assert.equal(await field('OverTime').inputValue(), 'No')
      await field('OverTime').press('ArrowDown')
      assert.equal(await field('OverTime').inputValue(), 'Yes')
      await button('Review inputs').click()
      assert.match(await page.locator('.snapshot').innerText(), /Married/)
      await button('Previous').click()
      assert.equal(await field('OverTime').inputValue(), 'Yes')
      for (let i = 0; i < 3; i++) await button('Previous').click()
      assert.equal(await field('Education').inputValue(), '4')
      assert.equal(await field('MaritalStatus').inputValue(), 'Married')
      await visit('employees')
      await button('Add employee').click()
      await field('MaritalStatus').press('m')
      assert.equal(await field('MaritalStatus').inputValue(), 'Married')
      await page.keyboard.press('Escape')
      assert.deepEqual(errors, [])
      console.log('Native dropdown changes, validation, step navigation and employee editor passed')
      if (process.env.FIELDS_ONLY) return
    }
    if (!process.env.LAYOUT_ONLY && !process.env.FINISH_ONLY) {
      await visit('overview')
      await wait('.stat')
      assert.equal(await button('Dismiss welcome').count(), 0)
      assert.match(await stat('Overdue reviews').innerText(), /1/)
      await stat('Overdue reviews').press('Enter')
      await wait('article.plan')
      assert.equal(await page.getByLabel('All reviews').inputValue(), 'Overdue')
      assert.equal(await page.locator('article.plan').count(), 1)
      await visit('overview')
      await stat('Predicted high risk').click()
      await wait('.risk-table')
      assert.equal(await page.getByLabel('All risk levels').inputValue(), 'High')
      await visit('overview')
      await stat('Pending plans').click()
      await wait('article.plan')
      assert.equal(await page.getByLabel('All statuses').inputValue(), 'Pending')
      await button('Board').click()
      assert.equal(await page.getByLabel('All statuses').inputValue(), 'Pending')
      await button('List').click()
      assert.equal(await page.locator('.plan').count(), 1)
      await button('Notifications').click()
      await page.locator('.popover button').filter({ hasText: 'Overdue' }).first().click()
      await wait('.plan .late')
      assert.equal(await page.locator('article.plan').count(), 1)
      console.log('KPI and review navigation, linked completed review, List and Board filters passed')
      stage = 'sidebar'
      const reports = button('Reporting')
      await reports.press('Enter')
      await page.reload()
      await wait('article.plan')
      assert.equal(await reports.getAttribute('aria-expanded'), 'false')
      await visit('prediction-history')
      assert.equal(await reports.getAttribute('aria-expanded'), 'true')
      await wait('main table')
      await page.getByLabel('All risk levels').selectOption('Low')
      await wait('.empty')
      await visit('getting-started')
      const task = page.locator('main input[type=checkbox]').first()
      await task.check()
      await page.reload()
      await task.waitFor()
      assert.ok(await task.isChecked())
      await button('Reset progress').click()
      assert.ok(!(await task.isChecked()))
      await visit('predictions')
      await button('Next').click()
      assert.ok(await page.locator('[name=Age]').evaluate((n) => document.activeElement === n))
      await wait('.field-error')
      await visit('employees')
      await button('Profile').click()
      await wait('dialog .snapshot')
      assert.ok(!(await page.locator('dialog').innerText()).includes('Internal ID'))
      await page.keyboard.press('Escape')
      console.log(
        'Sidebar persistence, active group, history empty state, onboarding, form focus and profile passed',
      )
      await visit('what-if-simulator')
      await page.getByLabel('Select employee').selectOption({ index: 2 })
      await button('Compare scenario').click()
      await page.getByText('0.00 pp', { exact: true }).waitFor()
      const overtime = page.getByLabel('Overtime', { exact: true })
      await overtime.selectOption((await overtime.inputValue()) === 'Yes' ? 'No' : 'Yes')
      await wait('.dirty')
      assert.ok(await button('Save privately').isDisabled())
      assert.ok(await button('PDF').isDisabled())
      await button('Reset scenario').click()
      assert.equal(await page.locator('.dirty').count(), 0)
      await page.locator('.control input[type=number]').first().fill('6100')
      await button('Compare scenario').click()
      await page.locator('.dirty').waitFor({ state: 'hidden' })
      await button('Save privately').click()
      await button('Load').first().waitFor()
      await button('Load').click()
      assert.equal(await page.locator('.dirty').count(), 0)
      for (const format of ['PDF', 'CSV', 'XLSX']) {
        const event = page.waitForEvent('download')
        await button(format).click()
        const file = await event
        await file.saveAs(path.join(dir, 'comparison.' + format.toLowerCase()))
      }
      await page.getByLabel('Select employee').selectOption({ index: 1 })
      assert.equal(await page.locator('.trio').count(), 0)
      console.log('Unchanged, dirty, reset, compare, save, load, exports and employee switch passed')
    }
    if (!process.env.LAYOUT_ONLY) {
      await visit('predictions')
      await page.getByLabel('Select employee').selectOption({ index: 2 })
      await page.locator('[name=Education]').selectOption('4')
      assert.match(await page.locator('[name=Education] option:checked').innerText(), /Master/)
      await button('Next').click()
      await button('Previous').click()
      assert.equal(await page.locator('[name=Education]').inputValue(), '4')
      for (let i = 0; i < 3; i++) await button('Next').click()
      await page.locator('[name=JobSatisfaction]').selectOption('3')
      await button('Review inputs').click()
      await wait('.snapshot')
      assert.match(await page.locator('.snapshot').innerText(), /Travels rarely/)
      const payload = page.waitForRequest(
        (r) => r.url() === origin + '/api/predict' && r.method() === 'POST',
      )
      await button('Predict attrition').click()
      const employee = (await payload).postDataJSON()
      assert.equal(employee.Education, 4)
      assert.equal(employee.JobSatisfaction, 3)
      assert.equal(employee.BusinessTravel, 'Travel_Rarely')
      assert.equal(Object.keys(employee).length, 30)
      await wait('.prediction-result')
      console.log('Form retention, readable review and unchanged API input encodings passed')
      await visit('what-if-simulator')
      await button('Compare scenario').click()
      await page.getByText('0.00 pp', { exact: true }).waitFor()
      let release
      const hold = new Promise((resolve) => {
        release = resolve
      })
      const requested = page.waitForRequest((r) => r.url().endsWith('/api/work/scenario'))
      await page.route(
        '**/api/work/scenario',
        async (route) => {
          await hold
          await route.continue()
        },
        { times: 1 },
      )
      const salary = page.getByLabel('Monthly income value')
      await salary.fill('5700')
      await button('Compare scenario').click()
      await requested
      await salary.fill('6300')
      release()
      await page.waitForFunction(() => !document.querySelector('.sim-run-button').disabled)
      assert.equal(await page.locator('.scenario-delta').innerText(), '0.00 pp')
      assert.equal(await page.locator('.dirty').count(), 1)
      await button('Compare scenario').click()
      await page.locator('.dirty').waitFor({ state: 'hidden' })
      assert.match(await page.locator('.scenario-delta').innerText(), /^[+-]\d+\.\d{2} pp$/)
      console.log('Delayed response discarded and fresh delta displayed')
    }
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 960 })
      for (const theme of ['dark', 'light']) {
        await visit(process.env.FINISH_ONLY ? 'retention-plans' : 'overview')
        if (!(await page.locator('.app.' + theme).count())) await button('Switch theme').click()
        if (process.env.FINISH_ONLY) {
          await button('Board').click()
        } else {
          await wait('.review-group')
          await fit('overview')
          await shot('overview-' + theme + width)
          if (width === 360) {
            await button('Open navigation').click()
            await wait('aside.open')
            await page.keyboard.press('Escape')
          }
          await visit('retention-plans')
          await button('Board').click()
        }
        for (const [status, description] of [
          ['Pending', 'Awaiting action'],
          ['In Progress', 'Currently in progress'],
          ['Completed', 'Completed plans'],
        ]) {
          await stat(description).click()
          await wait('.lane .plan')
          assert.equal(await page.getByLabel('All statuses').inputValue(), status)
          await fit(status + theme + width)
        }
        await page.getByLabel('All statuses').selectOption('')
        await fit('board')
        await wait('.plan-person strong')
        assert.ok(
          await page
            .locator('.plan-person strong')
            .first()
            .evaluate((b) => b.clientWidth >= b.closest('article').clientWidth - 40),
        )
        await shot('plans-' + theme + width)
        if (process.env.FINISH_ONLY) {
          await visit('my-account')
          await wait('.method-name')
          await fit('account')
          await visit('reports-exports')
          await wait('main .exports')
          assert.equal(await page.locator('main .exports').count(), 8)
          await fit('reports')
          console.log('Plan headers, board, account and reports passed', width, theme)
          continue
        }
        for (const [name, selector] of [
          ['retention-outcomes', 'main table'],
          ['model-performance', '.matrix'],
          ['risk-analytics', '.risk-table'],
          ['workspace-settings', 'main .stat'],
          ['reports-exports', 'main .exports'],
        ]) {
          await visit(name)
          await wait(selector)
          await fit(name)
          if (name === 'model-performance') {
            assert.ok((await page.locator('.stats').innerText()).includes('80.95%'))
            await shot('metrics-' + theme + width)
          }
        }
        console.log('Targeted layouts passed', width, theme)
      }
    }
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(stage, e.name, e.message.slice(0, 430))
  process.exitCode = 1
})
