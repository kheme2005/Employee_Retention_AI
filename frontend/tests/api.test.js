import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { api, connectionStatus, reportConnection } from '../src/api.js'

function setup(t, handler) {
  reportConnection('Online')
  t.mock.timers.enable({ apis: ['setTimeout'] })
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

test('stalled response body times out and reads stop after five attempts', async t => {
  const fetch = setup(t, async (url, { signal }) => ({
    ok: true,
    json: () => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
    }),
  }))
  const failure = assert.rejects(api('/api/history'), /try again/)
  await setImmediate()
  for (const delay of [3000, 7000, 15000, 25000]) {
    await tick(t, 15000)
    await tick(t, delay)
  }
  await tick(t, 15000)
  await failure
  assert.equal(fetch.mock.callCount(), 5)
  assert.equal(connectionStatus(), 'Unavailable')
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
  for (const delay of [3000, 7000, 15000, 25000]) await tick(t, delay)
  await failure
  assert.equal(fetch.mock.callCount(), 5)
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
