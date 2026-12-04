import { useState } from 'react'
import { authorizeSearchConsole, googleClientId, loadGoogleOAuth, type SearchConsoleToken } from '../lib/searchConsole'

export function Settings({ token, onToken }: {
  token: SearchConsoleToken | undefined
  onToken: (token: SearchConsoleToken | undefined) => void
}) {
  const [oauth, setOAuth] = useState<Awaited<ReturnType<typeof loadGoogleOAuth>>>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const connected = token && token.expiresAt > Date.now()

  async function connect() {
    setBusy(true)
    setMessage('')
    try {
      if (oauth) onToken(await authorizeSearchConsole(oauth))
      else {
        setOAuth(await loadGoogleOAuth())
        setMessage('Select Connect Google Search Console again to authorize your account.')
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Google authorization failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="self-start space-y-4">
      <h1 className="screen-title">Settings</h1>
      <section className="widget space-y-2" aria-labelledby="gsc-title">
        <h2 id="gsc-title" className="font-medium">Google Search Console</h2>
        <p className="text-sm">Optional verification for URLs covered by your Search Console properties.</p>
        {!googleClientId ? <p className="text-sm">Google Search Console is not configured.</p>
          : connected ? <button type="button" className="nav-item url-submit" onClick={() => onToken(undefined)}>Disconnect Google Search Console</button>
          : <button type="button" className="nav-item url-submit" onClick={() => void connect()} disabled={busy}>Connect Google Search Console</button>}
        {message && <p className="text-sm" role="status">{message}</p>}
      </section>
    </div>
  )
}
