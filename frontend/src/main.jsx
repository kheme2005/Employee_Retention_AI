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
  root.render(<p role="status">Restoring your private workspace… Startup can take a few minutes. This page will continue automatically.</p>)
  api('/api/auth/resume', { method: 'POST', body: '{}' })
    .then((r) => {
      if (r.active) changeSession(r.token, r.expires_in)
    })
    .catch(() => {})
    .finally(render)
} else render()
