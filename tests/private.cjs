// Run only from the temporary loopback API created by tests/run_browser.py.
const { chromium } = require('playwright-core')
const origin = process.argv[2]
require('node:assert/strict').match(origin, /^http:\/\/localhost:\d+$/)
let phase = 'start'
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' })
    const page = await context.newPage()
    const session = await context.newCDPSession(page)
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

    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    )
    await page.addInitScript(() => {
      const send = window.fetch
      window.fetch = (url, ...args) =>
        send(String(url).replace('https://employee-retention-ai-api.onrender.com', location.origin), ...args)
    })
    await page.goto(origin + '/index.html#home')
    await page.waitForSelector('.showcase')
    await page.exposeFunction('step', (s) => {
      phase = s
      console.log(s)
    })
    await page.evaluate(async () => {
      const assert = (b) => {
        if (!b) throw Error()
      }
      const host = location.origin
      const uuid = () => crypto.randomUUID()
      const hash = async (b) =>
        Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)))
          .map((n) => n.toString(16).padStart(2, '0'))
          .join('')
      let token
      const send = async (path, body, method = body ? 'POST' : 'GET', bearer = token, expect = 200) => {
        const r = await fetch(host + path, {
          method,
          redirect: 'error',
          credentials: 'include',
          headers: {
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        })
        if (r.status !== expect) {
          await window.step(path.split('/').slice(0, 4).join('/') + ' status ' + r.status)
          throw Error()
        }
        return r.json()
      }
      assert((await send('/openapi.json')).info.version === '1.1')
      const auth = async (action) => {
        const { ticket, publicKey } = await send('/api/auth/options', { action })
        const create = action === 'register'
        assert((create ? publicKey.rp.id : publicKey.rpId) === location.hostname)
        const options = create
          ? PublicKeyCredential.parseCreationOptionsFromJSON(publicKey)
          : PublicKeyCredential.parseRequestOptionsFromJSON(publicKey)
        const c = await navigator.credentials[create ? 'create' : 'get']({ publicKey: options })
        token = (await send('/api/auth/verify', { ticket, credential: c.toJSON() })).token
        assert(token)
      }
      await window.step('Virtual passkey')
      await auth('register')
      const work = '/api/work',
        plans = '/v2/api/retention-plans',
        history = '/v2/api/history'
      const exportRows = async (kind, rows, template = false) =>
        atob((await send(work + '/export', { kind, rows, template, title: 'Release smoke' })).content)
      await window.step('Template and fictional employees')
      const template = await exportRows('csv', [['Example']], true)
      const [header, row] = template
        .replace(/^\xEF\xBB\xBF/, '')
        .trim()
        .replaceAll('"', '')
        .split(/\r?\n/)
        .map((s) => s.split(','))
      assert(header.length === 33 && row.length === 33)
      const employee_data = Object.fromEntries(
        header.slice(3).map((k, i) => [k, /^\d+$/.test(row[i + 3]) ? Number(row[i + 3]) : row[i + 3]]),
      )
      const person = { employee_data, number: 'V11-TEST-01', name: 'Fictional test' }
      const id = (await send(work + '/people', person)).id
      await send(work + '/people/' + id, { ...person, name: 'Fictional edit' }, 'PATCH')
      const upload = { kind: 'csv', content: btoa(template) }
      assert((await send(work + '/import', upload)).valid === 1)
      await send(work + '/import', { ...upload, confirm: true })
      const people = (await send(work)).people
      assert(people.length === 2 && people.some((p) => p.name === 'Fictional edit'))
      await window.step('Thresholds, batch, history and explanations')
      await send(work + '/thresholds', { medium: 35, high: 65 }, 'PATCH')
      const batch = await send(work + '/batch', {
        ids: people.map((p) => p.id),
        request_id: uuid(),
        save: true,
      })
      assert(batch.results.length === 2 && !batch.failed.length)
      const single = await send('/api/predict', employee_data)
      assert(
        single.threshold === 65 && single.attrition_probability === batch.results[0].attrition_probability,
      )
      assert((await send('/api/insights/manual', { employee_data })).top_contributors.length > 0)
      assert((await send(history)).total === 2)
      const guest = 'demo_' + (await hash(crypto.getRandomValues(new Uint8Array(32))))
      assert((await send(history, null, 'GET', guest)).total === 0)
      await window.step('Scenarios, plans and outcomes')
      const scenario = (changes) =>
        send(work + '/scenario', {
          changes,
          name: 'Fictional',
          employee_data,
          person_id: id,
          request_id: uuid(),
          save: true,
        })
      assert((await scenario({})).difference === 0)
      assert((await scenario({ OverTime: employee_data.OverTime === 'Yes' ? 'No' : 'Yes' })).difference !== 0)
      const today = new Date().toISOString().slice(0, 10)
      const plan = (
        await send(plans + '/manual', { employee_data, person_id: id, request_id: uuid(), follow_up: today })
      ).id
      await send(plans + '/' + plan, { status: 'In Progress', follow_up: today }, 'PATCH')
      const current = (await send(plans)).plans[0]
      assert(current.status === 'In Progress' && current.follow_up === today)
      await send(work + '/outcomes', {
        request_id: uuid(),
        plan_id: plan,
        responsible: 'Fictional',
        action: 'Release smoke',
        intervention: today,
        outcome: 'Retained',
        outcome_date: today,
      })
      assert((await send(work)).outcomes.length === 1)
      await window.step('Exports, logout and revocation')
      const rows = [
        ['Fictional', 'Score'],
        ['Sample', single.attrition_probability],
      ]
      assert((await exportRows('csv', rows)).includes('Sample'))
      assert((await exportRows('xlsx', rows)).startsWith('PK'))
      assert((await exportRows('pdf', rows)).startsWith('%PDF'))
      await send('/api/auth/logout', {})
      await send(history, null, 'GET', token, 401)
      token = null
      await auth('login')
      const workspace = await send(work)
      assert(
        workspace.people.length === 2 && workspace.outcomes.length === 1 && workspace.scenarios.length === 2,
      )
      assert(workspace.thresholds[1] === 65)
      sessionStorage.setItem('retainai.private', 'yes')
      assert((await send(history)).total === 2)
    })

    phase = 'session refresh'
    await page.goto(origin + '/index.html#overview')
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.stat strong')?.textContent === '2')
    phase = 'separate private workspace'
    await page.evaluate(async () => {
      const post = async (path, body) => {
        const r = await fetch('/api/auth/' + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!r.ok) throw Error()
        return r.json()
      }
      const { ticket, publicKey } = await post('options', { action: 'register' })
      const credential = await navigator.credentials.create({
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(publicKey),
      })
      const { token } = await post('verify', { ticket, credential: credential.toJSON() })
      const get = async (path) =>
        (await fetch(path, { headers: { Authorization: 'Bearer ' + token } })).json()
      const w = await get('/api/work')
      if (
        !w.private ||
        w.people.length ||
        w.scenarios.length ||
        w.outcomes.length ||
        w.imports.length ||
        w.batches.length ||
        (await get('/v2/api/history')).total ||
        (await get('/v2/api/retention-plans')).plans.length
      )
        throw Error()
    })
    console.log('Isolated private workspace, reload and second-account isolation passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error('Stopped', phase, e.name)
  process.exitCode = 1
})
