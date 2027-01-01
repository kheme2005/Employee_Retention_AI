const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const origin = process.argv[2]
assert.match(origin, /^http:\/\/localhost:\d+$/)

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    await page.addInitScript(() => {
      const send = window.fetch
      window.fetch = (url, ...args) =>
        send(String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin), ...args)
    })
    let probes = 0
    let work = 0
    let predictions = 0
    await page.route('**/*', (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/' && ++probes <= 5) return route.fulfill({ status: 503, body: 'Starting' })
      if (url.pathname === '/api/work') work++
      if (url.pathname === '/api/predict') {
        predictions++
        return route.fulfill({ status: 503, body: 'Unavailable' })
      }
      return route.continue()
    })
    const button = (name) => page.getByRole('button', { name, exact: true }).first()
    await page.goto(origin + '/index.html#predictions')
    await page.getByText(/Startup can take/).waitFor()
    assert.equal(work, 0)
    await button('Load sample employee').waitFor({ timeout: 115000 })
    assert.equal(probes, 6)
    assert.equal(work, 1)
    await button('Load sample employee').click()
    await page.locator('[name=Age]').fill('43')
    for (let i = 0; i < 3; i++) await button('Next').click()
    await button('Review inputs').click()
    await button('Predict attrition').click()
    await page.locator('.prediction-page .api-error').first().waitFor()
    assert.equal(predictions, 1)
    await button('Retry').first().click()
    await page.waitForSelector('.app[data-connection="Online"]')
    for (let i = 0; i < 4; i++) await button('Previous').click()
    assert.equal(await page.locator('[name=Age]').inputValue(), '43')
    assert.equal(predictions, 1)
    console.log('Single wake sequence, automatic recovery after 80s, no repeated write and draft retained')
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error.name, error.message.slice(0, 260))
  process.exitCode = 1
})
