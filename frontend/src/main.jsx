import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import { api, changeSession } from './api'
import App from './App.jsx'

const root = createRoot(document.getElementById('root'))
function render() {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
let restore = false
try {
  restore = sessionStorage.getItem('retainai.private') === 'yes'
} catch {
  /* optional */
}
if (restore) {
  root.render(<p role="status">Restoring your private workspace…</p>)
  api('/api/auth/resume', { method: 'POST', body: '{}', signal: AbortSignal.timeout(12000) })
    .then((r) => {
      if (r.active) changeSession(r.token, r.expires_in)
    })
    .catch(() => {})
    .finally(render)
} else render()
