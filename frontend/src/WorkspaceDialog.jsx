import { useEffect, useRef, useState } from 'react'
import { api, changeSession } from './api'

import { authenticate } from './passkey'

export default function WorkspaceDialog({ signedIn, locked, onClose }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  async function run(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (action === 'logout') {
        await api('/api/auth/logout', { method: 'POST', body: '{}' })
        changeSession()
      } else {
        const { token, expires_in: seconds } = await authenticate(action)
        changeSession(token, seconds)
      }
      onClose()
    } catch (err) {
      setError(err.name === 'NotAllowedError' ? 'Passkey request cancelled or unavailable.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      className="account-dialog"
      aria-labelledby="account-title"
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy && !locked) onClose()
      }}
    >
      <p className="eyebrow">RETAINAI</p>
      <h2 id="account-title">
        {signedIn ? 'Private workspace' : locked ? 'Sign in again' : 'Your workspace'}
      </h2>
      {signedIn ? (
        <p>
          Your session lasts up to 30 minutes. Refresh can restore it when your browser allows cookies. Sign
          out on shared devices.
        </p>
      ) : (
        <>
          {locked && (
            <p role="alert">
              Your session expired or could not be restored. Sign in to access your private records.
            </p>
          )}
          <p>
            Anyone using this browser profile can see its demo records. Clearing site data removes access.
          </p>
          <p>Sign in to a separate private workspace. Switching workspaces clears unsaved edits.</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {signedIn ? (
          <button onClick={() => run('logout')}>Sign out</button>
        ) : (
          <>
            <button
              onClick={() => {
                onClose()
                location.assign('#sign-in')
              }}
            >
              Sign in or register
            </button>
            <button onClick={() => run('login')}>Sign in with a passkey</button>
            <button onClick={() => run('register')}>Create a passkey</button>
          </>
        )}
        <button onClick={onClose}>{locked ? 'Use browser demo' : 'Close'}</button>
      </fieldset>
    </dialog>
  )
}
