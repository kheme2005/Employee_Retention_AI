import { api } from './api'
export async function authenticate(action) {
  const create = action !== 'login'
  if (
    !window.PublicKeyCredential?.parseCreationOptionsFromJSON ||
    !window.PublicKeyCredential?.parseRequestOptionsFromJSON
  ) {
    throw new Error('Use a current passkey-compatible browser on a secure connection.')
  }
  const post = (path, body) => api('/api/auth/' + path, { method: 'POST', body: JSON.stringify(body) })
  const { ticket, publicKey } = await post('options', { action })
  const credential = create
    ? await navigator.credentials.create({
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(publicKey),
      })
    : await navigator.credentials.get({
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(publicKey),
      })
  return post('verify', { ticket, credential: credential.toJSON() })
}
