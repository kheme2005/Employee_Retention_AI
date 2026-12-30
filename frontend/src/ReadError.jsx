export default function ReadError({ title, error, retry }) {
  if (!error) return null
  return (
    <div className="api-notice api-error" role="alert">
      <div><strong>{title}</strong><p>{error}</p></div>
      <button type="button" onClick={retry}>Try again</button>
    </div>
  )
}
