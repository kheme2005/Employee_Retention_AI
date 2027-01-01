import { useState, useEffect, useRef } from 'react'
import { Fingerprint, Mail, ShieldCheck, ArrowRight, KeyRound } from 'lucide-react'
import { authenticate } from './passkey'
import { api, changeSession } from './api'
import { post, useTask } from './work'
import { useApiRead } from './useApi'
import { Panel, ErrorText, Loading, Confirm } from './Kit'

const send = (path, body = {}) => post('/api/auth/' + path, body)
function enter(r) {
  if (!r.token) throw Error('Sign-in was not completed.')
  changeSession(r.token, r.expires_in)
  location.replace('#overview')
}

let sdk
function googleSdk() {
  if (window.google?.accounts) return Promise.resolve(window.google.accounts.id)
  if (!sdk)
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      const unavailable = () => {
        clearTimeout(timer)
        script.remove()
        sdk = null
        reject(Error('Could not load Google sign-in. Check your connection and browser settings.'))
      }
      const timer = setTimeout(unavailable, 12000)
      script.onload = () => {
        clearTimeout(timer)
        if (window.google?.accounts?.id) resolve(window.google.accounts.id)
        else unavailable()
      }
      script.onerror = unavailable
      document.head.append(script)
    })
  return sdk
}

function Google({ client, onSuccess }) {
  const ref = useRef(),
    t = useTask()
  const [started, set] = useState(false)
  // GIS verifies the embedding origin. Keep the rest of the app's no-referrer policy.
  useEffect(() => {
    if (!client) return
    const policy = document.querySelector('meta[name="referrer"]')
    if (!policy) return
    const previous = policy.content
    policy.content = 'strict-origin-when-cross-origin'
    return () => {
      policy.content = previous
    }
  }, [client])
  function begin() {
    t.run(async () => {
      const [id, { nonce }] = await Promise.all([googleSdk(), send('google-options')])
      if (!ref.current) return
      id.initialize({
        client_id: client,
        nonce,
        auto_select: false,
        ux_mode: 'popup',
        callback: ({ credential }) => {
          if (ref.current) t.run(async () => onSuccess(await send('google', { credential, nonce })))
        },
      })
      ref.current.replaceChildren()
      id.renderButton(ref.current, {
        type: 'standard',
        size: 'large',
        theme: 'outline',
        text: 'continue_with',
      })
      set(true)
    })
  }
  if (!client) return <small>Google sign-in requires a configured web client.</small>
  return (
    <>
      <div ref={ref} />
      <button type="button" disabled={t.busy} onClick={begin}>
        {t.busy ? 'Connecting…' : started ? 'Refresh Google sign-in' : 'Continue with Google'}
      </button>
      <ErrorText error={t.error} />
    </>
  )
}

function EmailForm({ mode, onSuccess, mail, address, withCode = false }) {
  const [email, set] = useState(address || ''),
    [sent, step] = useState(withCode),
    [remaining, countdown] = useState(0),
    [requested, requestedAt] = useState(0),
    [notice, say] = useState('')
  const t = useTask(),
    login = mode === 'login'
  useEffect(() => {
    if (!requested) return
    const stop = new AbortController()
    const interval = setInterval(() => {
      const left = Math.max(0, 60 - Math.floor((Date.now() - requested) / 1000))
      countdown(left)
      if (!left) clearInterval(interval)
    }, 1000)
    // Check service health only. No account-specific delivery status is exposed.
    const timers = [2500, 12500].map((delay) =>
      setTimeout(async () => {
        try {
          const status = await api('/api/auth/providers', { signal: stop.signal })
          if (status.mailUnavailable)
            say('Email service interrupted. If no code arrives, request another in a minute.')
        } catch {
          // Keep the code form available after a connection interruption.
        }
      }, delay),
    )
    return () => {
      stop.abort()
      clearInterval(interval)
      timers.forEach(clearTimeout)
    }
  }, [requested])
  async function requestCode() {
    const result = await send('code', { email: email.trim(), purpose: mode })
    say(result.message)
    countdown(60)
    requestedAt(Date.now())
    step(true)
  }
  function submit(e) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    t.run(async () => {
      const body = { email: email.trim(), purpose: mode }
      if (!login && !sent) return requestCode()
      const password = f.get('password')
      if (!login && password !== f.get('repeat')) throw Error('Passwords do not match.')
      const r = login
        ? await send('login', { email: body.email, password })
        : await send('confirm', { ...body, password, code: f.get('code') })
      onSuccess(r)
    })
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Email address
        <input
          required
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          value={email}
          maxLength={254}
          readOnly={!!address || !!requested || t.busy}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {notice && <p role="status">{notice}</p>}
      {sent && (
        <label>
          12-digit email code
          <input
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{12}"
            required
            maxLength={12}
          />
          <small>Expires after 10 minutes.</small>
        </label>
      )}
      {(login || sent) && (
        <label>
          {login ? 'Password' : 'New password'}
          <input
            name="password"
            type="password"
            required
            minLength={15}
            maxLength={128}
            autoComplete={login ? 'current-password' : 'new-password'}
          />
          {!login && <small>Use 15–128 characters. A unique passphrase works well.</small>}
        </label>
      )}
      {sent && (
        <label>
          Confirm password
          <input type="password" name="repeat" autoComplete="new-password" required />
        </label>
      )}
      {login && (
        <a className="link" href="#forgot-password">
          Forgot password?
        </a>
      )}
      <ErrorText error={t.error} />
      <button className="primary" disabled={t.busy || (!login && !sent && (!mail || !!remaining))}>
        {t.busy
          ? 'Working…'
          : login
            ? 'Sign in'
            : sent
              ? mode === 'reset'
                ? 'Reset password'
                : mode === 'link'
                  ? 'Add email sign-in'
                  : 'Verify and create account'
              : remaining
                ? `Request again in ${remaining}s`
                : 'Send verification code'}
        <ArrowRight />
      </button>
      {!login && mail === false && (
        <small>
          Email delivery is unavailable in this environment. Registration and recovery by email are
          disabled.
        </small>
      )}
      {!login && !sent && (
        <button type="button" disabled={t.busy} onClick={() => step(true)}>
          I already have a code
        </button>
      )}
      {sent && (
        <button
          type="button"
          disabled={t.busy || !!remaining || !mail || !email.trim()}
          onClick={(e) => {
            const input = e.currentTarget.form.querySelector('[name=code]')
            t.run(async () => {
              await requestCode()
              input.value = ''
            })
          }}
        >
          {remaining ? `Resend in ${remaining}s` : 'Resend verification code'}
        </button>
      )}
      {sent && !address && (
        <button
          type="button"
          disabled={t.busy}
          onClick={() => {
            step(false)
            say('')
            requestedAt(0)
            countdown(0)
          }}
        >
          Change email
        </button>
      )}
    </form>
  )
}

export default function Auth({ mode, guest, expired, withCode }) {
  const providers = useApiRead('/api/auth/providers'),
    t = useTask()
  const [reset, done] = useState(false)
  const login = mode === 'login',
    recover = mode === 'reset'
  return (
    <div className="authPage">
      <div className="authCopy">
        <span className="mode">
          <ShieldCheck /> Private workspace
        </span>
        <h1>{recover ? 'Recover access.' : login ? 'Welcome back.' : 'Start with your own data.'}</h1>
        <p>
          {recover
            ? 'Verify your email to set a new password. Resetting signs out every active session.'
            : 'Explore attrition estimates, compare scenarios and track follow-ups in one workspace. Use fictional data only.'}
        </p>
        <small>New to RetainAI? Explore the benchmark without signing up.</small>
        <button onClick={guest}>
          Continue as Guest <ArrowRight />
        </button>
      </div>
      <Panel
        title={recover ? 'Password recovery' : login ? 'Sign in' : 'Create an account'}
        className="authCard"
      >
        {expired && (
          <p role="alert">
            Your session expired or could not be restored. Sign in to access private records.
          </p>
        )}
        {providers.loading && <p role="status">Connecting to sign-in services… This may take a few minutes.</p>}
        <ErrorText {...providers} />
        {reset ? (
          <>
            <p role="status">Password updated. Sign in with your new password.</p>
            <a href="#sign-in">Return to sign in</a>
          </>
        ) : (
          <EmailForm
            mode={mode}
            withCode={withCode}
            mail={providers.data?.mail}
            onSuccess={recover ? () => done(true) : enter}
          />
        )}
        {!recover && (
          <>
            <div className="or">or</div>
            <button
              disabled={t.busy}
              onClick={() => t.run(async () => enter(await authenticate(login ? 'login' : 'register')))}
            >
              <Fingerprint />
              {login ? 'Sign in with a passkey' : 'Create a passkey'}
            </button>
            <ErrorText error={t.error} />
            {providers.data && <Google client={providers.data.google} onSuccess={enter} />}
          </>
        )}
        <a className="link" href={login ? '#register' : '#sign-in'}>
          {login ? 'New here? Create an account' : 'Already registered? Sign in'}
        </a>
      </Panel>
    </div>
  )
}

export function Methods() {
  const providers = useApiRead('/api/auth/providers')
  const [data, set] = useState(),
    [error, fail] = useState(''),
    [revision, reload] = useState(0),
    [edit, choose] = useState('')
  const t = useTask()
  useEffect(() => {
    let live = true
    send('methods')
      .then((d) => {
        if (live) set(d)
      })
      .catch((e) => {
        if (live) fail(e.message)
      })
    return () => {
      live = false
    }
  }, [revision])
  function refresh() {
    choose('')
    fail('')
    reload((v) => v + 1)
  }
  if (error) return <ErrorText error={error} retry={refresh} />
  if (!data) return <Loading />
  return (
    <Panel title="Sign-in methods">
      <p>Adding a method keeps your workspace and all existing records. Only link accounts you control.</p>
      <div className="line">
        <Mail />{' '}
        <div className="method-name">
          <strong>Email and password</strong>
          <small>{data.email || 'No verified email linked'}</small>
        </div>
        <button onClick={() => choose(data.email ? 'reset' : 'link')}>
          {data.email ? 'Reset password' : 'Add email'}
        </button>
      </div>
      {edit && (
        <EmailForm
          address={data.email}
          key={edit}
          mode={edit}
          mail={providers.data?.mail}
          onSuccess={
            edit === 'link'
              ? refresh
              : () => {
                  changeSession()
                  location.replace('#sign-in')
                }
          }
        />
      )}
      <div className="line">
        <Fingerprint />
        <strong>Passkey</strong>
        {data.passkey ? (
          <b>Registered</b>
        ) : (
          <button
            disabled={t.busy}
            onClick={() =>
              t.run(async () => {
                await authenticate('link')
                refresh()
              })
            }
          >
            Add passkey
          </button>
        )}
      </div>
      <div className="line">
        <KeyRound />
        <strong>Google</strong>
        {data.google ? (
          <b>Linked</b>
        ) : (
          providers.data && <Google client={providers.data.google} onSuccess={refresh} />
        )}
      </div>
      <ErrorText error={t.error} />
      <ErrorText {...providers} />
      <Confirm
        title="Sign out all devices?"
        action={async () => {
          await send('revoke')
          changeSession()
          location.replace('#sign-in')
        }}
      >
        Sign out everywhere
      </Confirm>
    </Panel>
  )
}
