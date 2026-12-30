import { useRef } from 'react'

// A retry of the same draft must keep its key even if the first response was lost.
export function usePlanRequest() {
  const draft = useRef(null)

  function bodyFor(payload) {
    const body = JSON.stringify(payload)
    if (draft.current?.body !== body) {
      draft.current = { body, id: crypto.randomUUID() }
    }
    return JSON.stringify({ ...payload, request_id: draft.current.id })
  }

  function reset() {
    draft.current = null
  }

  return { bodyFor, reset }
}
