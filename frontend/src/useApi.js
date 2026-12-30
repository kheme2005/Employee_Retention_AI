import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { api, connectionStatus, reportConnection, subscribe } from './api'

// The current URL and revision identify the only result allowed on screen.
export function useApiRead(path, delay = 0) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const query = useMemo(() => ({ path, revision }), [path, revision])
  const current = result?.query === query

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const data = await api(path, { signal })
        if (!signal.aborted) setResult({ query, data })
      } catch (err) {
        if (!signal.aborted) setResult({ query, error: err.message })
      }
    }, delay)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [path, query, delay])

  return {
    data: current ? result.data : null,
    error: current ? result.error : '',
    loading: Boolean(path) && !current,
    retry: () => setRevision(n => n + 1),
  }
}

export function useConnection() {
  const status = useSyncExternalStore(subscribe, connectionStatus)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let timer
    let controller
    function check() {
      clearTimeout(timer)
      controller?.abort()
      if (!navigator.onLine) {
        reportConnection('Offline')
        return
      }
      if (document.hidden) return
      if (connectionStatus() !== 'Online') reportConnection('Checking')
      controller = new AbortController()
      const { signal } = controller
      api('/', { signal }).catch(() => {
        if (!signal.aborted) reportConnection('Unavailable')
      }).finally(() => {
        if (!signal.aborted) timer = setTimeout(check, 60000)
      })
    }
    timer = setTimeout(check, 0)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [revision])
  return { status, check: () => setRevision(n => n + 1) }
}
