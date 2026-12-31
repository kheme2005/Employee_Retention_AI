import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  const productionApi = 'https://employee-retention-ai-api.onrender.com'
  const env = loadEnv(mode, '.', 'VITE_')
  const api = (env.VITE_API_URL || productionApi).replace(/\/$/, '')
  if (command === 'build' && api !== productionApi) {
    throw new Error('Check VITE_API_URL. Production builds require the RetainAI HTTPS API.')
  }
  return {
    // Concurrent local reviews must not share the older server's dependency cache or lock.
    cacheDir: command === 'serve' && api === 'http://localhost:8001' ? 'node_modules/.vite-review' : undefined,
    plugins: [react(), {
      name: 'production-content-policy',
      apply: 'build',
      transformIndexHtml() {
        return [{
          tag: 'meta',
          injectTo: 'head-prepend',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: [
              "default-src 'self'", "base-uri 'none'", "object-src 'none'",
              "form-action 'none'", "script-src 'self' https://accounts.google.com/gsi/client","frame-src https://accounts.google.com/gsi/", "img-src 'self' data:",
              "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
              "font-src 'self' https://fonts.gstatic.com", "connect-src 'self' https://accounts.google.com/gsi/ " + api,
            ].join('; '),
          },
        }]
      },
    }],
    define: command === 'build' ? { 'import.meta.env.VITE_API_URL': JSON.stringify(api) } : {},
  }
})
