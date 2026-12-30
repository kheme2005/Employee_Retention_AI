import { useEffect, useRef, useState } from 'react'
import { api, changeSession } from './api'

async function authenticate(action) {
  const create = action === 'register'
  if (!window.PublicKeyCredential?.parseCreationOptionsFromJSON ||
      !window.PublicKeyCredential?.parseRequestOptionsFromJSON) {
    throw new Error('Use a current passkey-compatible browser on a secure connection.')
  }
  const post = (path, body) => api('/api/auth/' + path, { method: 'POST', body: JSON.stringify(body) })
  const { ticket, publicKey } = await post('options', { action })
  const credential = create
    ? await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(publicKey) })
    : await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(publicKey) })
  return post('verify', { ticket, credential: credential.toJSON() })
}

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
        try {
          await api('/api/auth/logout', { method: 'POST', body: '{}' })
        } finally {
          changeSession()
        }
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
    <dialog className="account-dialog" aria-labelledby="account-title" ref={ref}
      onCancel={event => { event.preventDefault(); if (!busy && !locked) onClose() }}>
      <p className="eyebrow">RETAINAI</p>
      <h2 id="account-title">{signedIn ? 'Passkey workspace' : locked ? 'Sign in again' : 'Your workspace'}</h2>
      {signedIn ? (
        <p>This tab is signed in for up to 30 minutes. Sign in again after a refresh or server restart.</p>
      ) : (
        <>
          <p>Anyone using this browser profile can see its demo records. Clearing site data removes access.</p>
          <p>A passkey opens a separate workspace for fictional data. Keep access to your passkey. There is no password reset. Switching workspaces clears unsaved edits.</p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {signedIn ? <button onClick={() => run('logout')}>Sign out</button> : (
          <>
            <button onClick={() => run('login')}>Sign in with a passkey</button>
            <button onClick={() => run('register')}>Create a passkey</button>
          </>
        )}
        <button onClick={onClose}>{locked ? 'Use browser demo' : 'Close'}</button>
      </fieldset>
    </dialog>
  )
}
