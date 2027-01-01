import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { api, connectionStatus, reportConnection } from '../src/api.js'

function setup(t, handler) {
  reportConnection('Online')
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  return t.mock.method(globalThis, 'fetch', handler)
}

async function tick(t, ms) {
  t.mock.timers.tick(ms)
  await setImmediate()
}

test('cold start tolerates HTML, network errors and a gateway response', async t => {
  const replies = [
    () => new Response('<html>Starting</html>'),
    () => { throw new TypeError('Disconnected') },
    () => new Response('', { status: 502 }),
    () => Response.json({ message: 'Employee Retention AI API is running' }),
  ]
  const fetch = setup(t, async () => replies.shift()())
  const pending = api('/')
  await setImmediate()
  assert.equal(connectionStatus(), 'Connecting')
  for (const delay of [3000, 7000, 15000]) await tick(t, delay)
  await pending
  assert.equal(fetch.mock.callCount(), 4)
  assert.equal(connectionStatus(), 'Online')
})

test('stalled response bodies share a three-minute deadline across attempts', async t => {
  const fetch = setup(t, async (url, { signal }) => ({
    ok: true,
    json: () => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
    }),
  }))
  const failure = assert.rejects(api('/api/history'), /try again/)
  await setImmediate()
  for (const delay of [3000, 7000, 15000]) {
    await tick(t, 45000)
    await tick(t, delay)
  }
  await tick(t, 20000)
  await failure
  assert.equal(fetch.mock.callCount(), 4)
  assert.equal(connectionStatus(), 'Unavailable')
})

test('one wake-up sequence serves concurrent readers after 80 seconds', async t => {
  const calls = []
  setup(t, async url => {
    const path = new URL(url).pathname
    calls.push(path)
    if (path !== '/') return Response.json({ records: [] })
    if (Date.now() < 80000) return new Response('Starting', { status: 503 })
    return Response.json({ message: 'Employee Retention AI API is running' })
  })
  reportConnection('Checking')
  const pending = Promise.all([api('/'), api('/api/history'), api('/api/history')])
  await setImmediate()
  for (const delay of [3000, 7000, 15000, 25000]) await tick(t, delay)
  assert.deepEqual(calls, Array(5).fill('/'))
  await tick(t, 30000)
  await pending
  assert.deepEqual(calls, [...Array(6).fill('/'), '/v2/api/history'])
  assert.equal(connectionStatus(), 'Online')
})

test('one cancelled subscriber does not interrupt another reader', async t => {
  const controller = new AbortController()
  const fetch = setup(t, async () => {
    await setImmediate()
    return Response.json({ records: [] })
  })
  const first = api('/api/history', { signal: controller.signal })
  const second = api('/api/history')
  controller.abort()
  await assert.rejects(first, { name: 'AbortError' })
  assert.deepEqual(await second, { records: [] })
  assert.equal(fetch.mock.callCount(), 1)
})

test('an idle tab sends nothing until the next action and wakes before a single write', async t => {
  const calls = []
  setup(t, async (url, init) => {
    const path = new URL(url).pathname
    calls.push([init.method, path])
    if (calls.length === 2) return new Response('', { status: 502 })
    return Response.json(path === '/' ? { message: 'Employee Retention AI API is running' } : { id: 1 })
  })
  await api('/')
  await tick(t, 16 * 60 * 1000)
  assert.equal(calls.length, 1)
  const pending = api('/api/history', { method: 'POST', body: '{}' })
  await setImmediate()
  assert.deepEqual(calls[1], ['GET', '/'])
  await tick(t, 3000)
  await pending
  assert.deepEqual(calls.slice(2), [['GET', '/'], ['POST', '/v2/api/history']])
})

test('leaving a page cancels retries and clears the wake-up state', async t => {
  const fetch = setup(t, async () => new Response('', { status: 503 }))
  const controller = new AbortController()
  const pending = api('/api/history', { signal: controller.signal })
  await setImmediate()
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  await tick(t, 60000)
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(connectionStatus(), 'Online')
})

test('a validation error preserves its explanation without retry', async t => {
  const fetch = setup(t, async () => Response.json({ detail: 'Unknown employee' }, { status: 404 }))
  await assert.rejects(api('/api/insights/employee/9999'), /Unknown employee/)
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(connectionStatus(), 'Online')
})

test('writes are never replayed on gateway failure or timeout', async t => {
  const fetch = setup(t, async (url, { method, signal }) => {
    if (method === 'POST') return new Response('', { status: 503 })
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  })
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    const failure = assert.rejects(api('/api/retention-plans', { method }), /confirm/)
    await setImmediate()
    await tick(t, 60000)
    await failure
  }
  assert.equal(fetch.mock.callCount(), 3)
})

test('missing records cannot masquerade as empty history', async t => {
  const fetch = setup(t, async () => Response.json({}))
  const failure = assert.rejects(api('/api/history'), /try again/)
  await setImmediate()
  for (const delay of [3000, 7000, 15000, 25000, 30000, 30000, 30000]) await tick(t, delay)
  await failure
  assert.equal(fetch.mock.callCount(), 8)
})

test('record operations require versioned paths and confirmation stays on clear only', async t => {
  const fetch = setup(t, async () => Response.json({ records: [], message: 'ok' }))
  await api('/api/history?search=Sales')
  await api('/api/retention-plans/3', { method: 'DELETE' })
  await api('/api/history', { method: 'DELETE' })
  const calls = fetch.mock.calls.map(call => call.arguments)
  for (const [url, init] of calls) {
    assert.ok(new URL(url).pathname.startsWith('/v2/api/'))
    assert.match(init.headers.Authorization, /^Bearer demo_[a-f0-9]{64}$/)
    assert.equal(init.redirect, 'error')
  }
  assert.equal(calls[1][1].headers['X-Confirm-Clear'], undefined)
  assert.equal(calls[2][1].headers['X-Confirm-Clear'], 'history')
  await api('/api/history?search=test')
  assert.equal(calls[0][1].headers.Authorization, fetch.mock.calls[3].arguments[1].headers.Authorization)
})

test('the analytics request never receives a workspace credential', async t => {
  const fetch = setup(t, async () => Response.json({ total_employees: 1470 }))
  await api('/api/analytics?department=All')
  assert.equal(fetch.mock.calls[0].arguments[1].headers.Authorization, undefined)
})
