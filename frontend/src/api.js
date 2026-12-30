// Local development has a loopback default. A public build can only target our Render API.
const baseUrl = import.meta.env?.PROD
  ? import.meta.env.VITE_API_URL
  : (import.meta.env?.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

// Immediate gateway failures can continue throughout a roughly 50-second cold start.
const delays = [3000, 7000, 15000, 25000]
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
  listeners.forEach(listener => listener())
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
  if (route === '/api/auth/options') return Boolean(data.ticket && data.publicKey)
  if (route === '/api/auth/verify') return /^session_[a-f0-9]{64}$/.test(data.token) && Number.isFinite(data.expires_in)
  if (route === '/api/auth/logout') return Boolean(data.message)
  if (route === '/') return data.message === 'Employee Retention AI API is running'
  if (method !== 'GET') {
    if (method !== 'POST') return Boolean(data.message)
    if (route === '/api/simulator/run') return Number.isFinite(data.simulated_probability)
    if (route === '/api/predict' || route === '/api/insights/manual') return Number.isFinite(data.attrition_probability)
    return data.id != null
  }
  if (route === '/api/history') return Array.isArray(data.records)
  if (route === '/api/retention-plans') return Array.isArray(data.plans) && Boolean(data.summary)
  if (route === '/api/analytics') return Number.isFinite(data.total_employees)
  if (route === '/api/insights/summary') return Array.isArray(data.global_importance)
  if (route.startsWith('/api/insights/employee/')) return Array.isArray(data.top_contributors)
  if (route.startsWith('/api/simulator/employee/')) return Boolean(data.employee_data)
  if (route === '/api/simulator/employees' || route === '/api/risk-analytics') return Array.isArray(data.employees)
  return false
}

function requestError(detail, status) {
  if (Array.isArray(detail)) {
    return detail.map(item => [item.loc?.at(-1), item.msg].filter(Boolean).join(': ')).join(', ')
  }
  return typeof detail === 'string' ? detail : `Request failed (HTTP ${status}).`
}

// Only synthetic demo records belong in this browser-scoped workspace.
// Storage disabled or unavailable (including Node tests) falls back to this tab.
let temporaryToken
function demoToken() {
  const key = 'retainai.demo.workspace.v1'
  if (temporaryToken) return temporaryToken
  const create = () => 'demo_' + Array.from(crypto.getRandomValues(new Uint8Array(32)),
    byte => byte.toString(16).padStart(2, '0')).join('')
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

// Passkey credentials never leave the authenticator. The short-lived session
// exists only in this page and is discarded on reload, timeout or sign-out.
let session = ''
let sessionTimer

export function currentSession() {
  return session
}

export function changeSession(token = '', seconds = 0) {
  clearTimeout(sessionTimer)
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
  if (path === '/api/auth/logout') headers.Authorization = 'Bearer ' + session
  return headers
}

async function attempt(path, { method, body, signal, records, headers }) {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.throwIfAborted()
  signal?.addEventListener('abort', cancel, { once: true })
  // Keep the deadline active through body consumption, including a stalled JSON stream.
  const timer = setTimeout(cancel, method === 'GET' ? 15000 : 60000)
  try {
    const response = await fetch(baseUrl + (records ? '/v2' : '') + path, {
      method, body, signal: controller.signal, cache: 'no-store',
      headers, redirect: 'error',
    })
    const data = await response.json().catch(() => null)
    return { response, data }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

// Only GET can repeat. A failed write may already have reached the database.
export async function api(path, { method = 'GET', body, signal } = {}) {
  const read = method === 'GET'
  const writes = path.startsWith('/api/history') || path.startsWith('/api/retention-plans')
  const headers = requestHeaders(path, method, body)
  function markSlow() {
    if (slowRequests.has(markSlow)) return
    slowRequests.add(markSlow)
    listeners.forEach(listener => listener())
  }
  const slow = setTimeout(markSlow, 3000)
  try {
    for (let i = 0; ; i++) {
      let result
      try {
        result = await attempt(path, { method, body, signal, records: writes, headers })
      } catch (err) {
        signal?.throwIfAborted()
        if (err.name !== 'AbortError' && !(err instanceof TypeError)) throw err
      }
      signal?.throwIfAborted()
      const { response, data } = result || {}
      if (response?.ok && validResponse(path, method, data)) {
        if (status !== 'Offline') reportConnection('Online')
        return data
      }
      if (response && !response.ok && !transient.has(response.status)) {
        if (response.status === 401 && writes && session && headers.Authorization === 'Bearer ' + session) {
          changeSession()
        }
        if (response.status < 500 && path !== '/') {
          throw new Error(requestError(data?.detail, response.status))
        }
        break
      }
      // A hosting wake-up page can be HTML even when it returns HTTP 200.
      if (!read || i >= delays.length) break
      markSlow()
      await wait(delays[i], signal)
    }
    if (status !== 'Offline') reportConnection('Unavailable')
    if (!read && writes) {
      throw new Error('Could not confirm the change. Check saved records before trying again.')
    }
    throw new Error('The server did not return the requested data. Please try again.')
  } finally {
    clearTimeout(slow)
    if (slowRequests.delete(markSlow)) listeners.forEach(listener => listener())
  }
}
