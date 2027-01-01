// Local development has a loopback default. A public build can only target our Render API.
const baseUrl = import.meta.env?.PROD
  ? import.meta.env.VITE_API_URL
  : (
      import.meta.env?.VITE_API_URL ||
      (typeof location !== 'undefined' && location.hostname === 'localhost'
        ? 'http://localhost:8000'
        : 'http://127.0.0.1:8000')
    ).replace(/\/$/, '')
if (!import.meta.env?.PROD && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(baseUrl)) {
  throw new Error('Development requires a loopback API.')
}

// Even immediate gateway errors get a final attempt after 140 seconds.
const delays = [3000, 7000, 15000, 25000, 30000, 30000, 30000]
const readBudget = 180000
const pendingReads = new Map()
let lastSuccess = null
const transient = new Set([408, 502, 503, 504])

let status = 'Checking'
const listeners = new Set()
const slowRequests = new Set()

export function connectionStatus() {
  if (status === 'Offline') return status
  return slowRequests.size ? 'Connecting' : status
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function reportConnection(next) {
  if (status === next) return
  status = next
  listeners.forEach((listener) => listener())
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    signal?.addEventListener('abort', cancel, { once: true })
  })
}

function validResponse(path, method, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  const route = path.split('?')[0]
  if (route === '/api/auth/resume')
    return data.active === false || /^session_[a-f0-9]{64}$/.test(data.token)
  if (route === '/api/auth/providers') return typeof data.mail === 'boolean'
  if (route === '/api/auth/methods') return typeof data.passkey === 'boolean'
  if (route === '/api/auth/google-options') return Boolean(data.nonce)
  if (
    [
      '/api/auth/code',
      '/api/auth/confirm',
      '/api/auth/google',
      '/api/auth/login',
      '/api/auth/revoke',
    ].includes(route)
  )
    return (
      Boolean(data.message) ||
      (/^session_[a-f0-9]{64}$/.test(data.token) && Number.isFinite(data.expires_in))
    )
  if (route === '/api/work/activity') return Array.isArray(data.events)
  if (route === '/api/work/trends') return Array.isArray(data.counts)
  if (route === '/api/work') return Array.isArray(data.people) && data.private === Boolean(session)
  if (route.startsWith('/api/work/progress/')) return Number.isInteger(data.completed)
  if (route.startsWith('/api/work/'))
    return Boolean(data.content || data.message || data.id || data.simulated || data.headers)
  if (route === '/api/performance') return Array.isArray(data.matrix)
  if (route === '/api/auth/options') return Boolean(data.ticket && data.publicKey)
  if (route === '/api/auth/verify')
    return (
      Boolean(data.message) ||
      (/^session_[a-f0-9]{64}$/.test(data.token) && Number.isFinite(data.expires_in))
    )
  if (route === '/api/auth/logout') return Boolean(data.message)
  if (route === '/') return data.message === 'Employee Retention AI API is running'
  if (method !== 'GET') {
    if (method !== 'POST') return Boolean(data.message)
    if (route === '/api/simulator/run') return Number.isFinite(data.simulated_probability)
    if (route === '/api/predict' || route === '/api/insights/manual')
      return Number.isFinite(data.attrition_probability)
    return data.id != null
  }
  if (route === '/api/history') return Array.isArray(data.records)
  if (route === '/api/retention-plans') return Array.isArray(data.plans) && Boolean(data.summary)
  if (route === '/api/analytics') return Number.isFinite(data.total_employees)
  if (route === '/api/insights/summary') return Array.isArray(data.global_importance)
  if (route.startsWith('/api/insights/employee/')) return Array.isArray(data.top_contributors)
  if (route.startsWith('/api/simulator/employee/')) return Boolean(data.employee_data)
  if (route === '/api/simulator/employees' || route === '/api/risk-analytics')
    return Array.isArray(data.employees)
  return false
}

function requestError(detail, status) {
  if (Array.isArray(detail)) {
    return detail.map((item) => [item.loc?.at(-1), item.msg].filter(Boolean).join(': ')).join(', ')
  }
  return typeof detail === 'string' ? detail : `Request failed (HTTP ${status}).`
}

// Only synthetic demo records belong in this browser-scoped workspace.
// Storage disabled or unavailable (including Node tests) falls back to this tab.
let temporaryToken
function demoToken() {
  const key = 'retainai.demo.workspace.v1'
  if (temporaryToken) return temporaryToken
  const create = () =>
    'demo_' +
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
  if (typeof window === 'undefined') return (temporaryToken = create())
  try {
    const current = window.localStorage.getItem(key)
    if (/^demo_[0-9a-f]{64}$/.test(current)) return current
    const token = create()
    window.localStorage.setItem(key, token)
    return token
  } catch {
    temporaryToken = create()
    return temporaryToken
  }
}

// The access token stays in memory. Only the origin-checked resume endpoint reads the cookie.
let session = ''
let sessionTimer

export function currentSession() {
  return session
}

export function changeSession(token = '', seconds = 0) {
  clearTimeout(sessionTimer)
  pendingReads.clear()
  session = token
  if (token) sessionTimer = setTimeout(() => changeSession(), seconds * 1000)
  window.dispatchEvent(new Event('workspacechange'))
}

function requestHeaders(path, method, body) {
  const headers = body ? { 'Content-Type': 'application/json' } : {}
  if (path.startsWith('/api/history') || path.startsWith('/api/retention-plans')) {
    headers.Authorization = 'Bearer ' + (session || demoToken())
    if (path === '/api/history' && method === 'DELETE') headers['X-Confirm-Clear'] = 'history'
  }
  if (path.startsWith('/api/work')) headers.Authorization = 'Bearer ' + (session || demoToken())
  if (['/api/predict', '/api/insights/manual'].includes(path))
    headers.Authorization = 'Bearer ' + (session || demoToken())
  if (
    session &&
    path.startsWith('/api/auth/') &&
    !['/api/auth/providers', '/api/auth/resume'].includes(path)
  )
    headers.Authorization = 'Bearer ' + session
  return headers
}

async function attempt(path, { method, body, signal, records, headers, timeout }) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.throwIfAborted()
  signal?.addEventListener('abort', cancel, { once: true })
  // Keep the deadline active through body consumption, including a stalled JSON stream.
  const timer = setTimeout(cancel, timeout)
  try {
    const response = await fetch(baseUrl + (records ? '/v2' : '') + path, {
      method,
      body,
      signal: controller.signal,
      cache: 'no-store',
      headers,
      redirect: 'error',
      credentials: path.startsWith('/api/auth/') ? 'include' : 'omit',
    })
    const data = await response.json().catch(() => null)
    return { response, data }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

// Share concurrent reads only. A component leaving must not cancel another reader.
function sharedRead(path, signal) {
  signal?.throwIfAborted()
  let entry = pendingReads.get(path)
  if (!entry) {
    const controller = new AbortController()
    entry = { controller, readers: 0 }
    pendingReads.set(path, entry)
    entry.promise = request(path, { method: 'GET', signal: controller.signal }).finally(() => {
      if (pendingReads.get(path) === entry) pendingReads.delete(path)
    })
  }
  entry.readers++
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason)
    signal?.addEventListener('abort', cancel, { once: true })
    entry.promise.then(resolve, reject).finally(() => signal?.removeEventListener('abort', cancel))
  }).finally(() => {
    if (--entry.readers === 0) {
      if (pendingReads.get(path) === entry) pendingReads.delete(path)
      entry.controller.abort()
    }
  })
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const owner = session
  // Wake the service once before starting expensive reads or resuming a session.
  const idle = lastSuccess !== null && Date.now() - lastSuccess >= 15 * 60 * 1000
  if (path !== '/' && (idle || status === 'Checking' || pendingReads.has('/'))) {
    await sharedRead('/', signal)
    if (owner !== session) throw new Error('Workspace changed. Try again.')
  }
  if (method === 'GET') return sharedRead(path, signal)
  try {
    return await request(path, { method, body, signal })
  } finally {
    // A subsequent refresh must observe the write, even if a prior GET is still running.
    for (const key of pendingReads.keys()) if (key !== '/') pendingReads.delete(key)
  }
}

// Only GET can repeat. A failed write may already have reached the database.
async function request(path, { method, body, signal }) {
  const read = method === 'GET'
  const deadline = Date.now() + readBudget
  const writes = path.startsWith('/api/history') || path.startsWith('/api/retention-plans')
  const headers = requestHeaders(path, method, body)
  function markSlow() {
    if (slowRequests.has(markSlow)) return
    slowRequests.add(markSlow)
    listeners.forEach((listener) => listener())
  }
  const slow = setTimeout(markSlow, 3000)
  try {
    for (let i = 0; ; i++) {
      let result
      try {
        const timeout = read ? Math.min(45000, deadline - Date.now()) : 60000
        if (timeout <= 0) break
        result = await attempt(path, { method, body, signal, records: writes, headers, timeout })
      } catch (err) {
        signal?.throwIfAborted()
        if (err.name !== 'AbortError' && !(err instanceof TypeError)) throw err
      }
      signal?.throwIfAborted()
      const { response, data } = result || {}
      if (response?.ok && validResponse(path, method, data)) {
        lastSuccess = Date.now()
        if (status !== 'Offline') reportConnection('Online')
        return data
      }
      if (
        !read &&
        path.startsWith('/api/auth/') &&
        response?.status === 503 &&
        typeof data?.detail === 'string'
      ) {
        throw new Error(data.detail)
      }
      if (response && !response.ok && !transient.has(response.status)) {
        if (
          response.status === 401 &&
          (!path.startsWith('/api/auth/') || path === '/api/auth/methods') &&
          session &&
          headers.Authorization === 'Bearer ' + session
        ) {
          changeSession()
        }
        if (response.status < 500 && path !== '/') {
          throw new Error(requestError(data?.detail, response.status))
        }
        break
      }
      // A hosting wake-up page can be HTML even when it returns HTTP 200.
      if (!read || i >= delays.length || Date.now() + delays[i] >= deadline) break
      markSlow()
      await wait(delays[i], signal)
    }
    if (status !== 'Offline') reportConnection('Unavailable')
    if (!read && (writes || path.startsWith('/api/work/'))) {
      throw new Error('Could not confirm the change. Check saved records before trying again.')
    }
    throw new Error('The server did not return the requested data. Please try again.')
  } finally {
    clearTimeout(slow)
    if (slowRequests.delete(markSlow)) listeners.forEach((listener) => listener())
  }
}
