import { useRef, useState, type FormEvent } from 'react'
import { GoogleIndexStatus } from './GoogleIndexStatus'

import type { SearchConsoleToken } from '../lib/searchConsole'

export function UrlNavigation({ token }: { token?: SearchConsoleToken }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)

  function openPicker() {
    setError('')
    if (input.current) input.current.value = url
    dialog.current?.showModal()
  }

  function selectUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = input.current?.value.trim() ?? ''

    try {
      const candidate = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`)
      if (!['https:', 'http:'].includes(candidate.protocol) || candidate.username || candidate.password) {
        throw new Error('Unsupported address')
      }
      setUrl(candidate.href)
      dialog.current?.close()
    } catch {
      setError('Enter a valid HTTP or HTTPS address.')
    }
  }

  return (
    <div className="url-navigation">
      <button type="button" className="url-trigger" onClick={openPicker} aria-haspopup="dialog" title={url || undefined}
        aria-label={url ? `Change URL. Current URL: ${url}` : 'Choose URL'}>
        <span className="url-label">{url || 'Choose URL'}</span>
      </button>
      <GoogleIndexStatus url={url} token={token} />
      <dialog ref={dialog} className="url-dialog" aria-labelledby="url-picker-title">
        <h2 id="url-picker-title">Choose URL</h2>
        <form onSubmit={selectUrl}>
          <label htmlFor="manual-url">Enter URL</label>
          <input id="manual-url" ref={input} type="text" inputMode="url" required
            spellCheck={false} autoComplete="url" placeholder="https://example.com"
            aria-invalid={Boolean(error)} aria-describedby={error ? 'manual-url-error' : undefined}
            onChange={() => { if (error) setError('') }} />
          {error && <p id="manual-url-error" role="alert">{error}</p>}
          <div className="url-dialog-actions">
            <button type="button" className="nav-item" onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" className="nav-item url-submit">Use URL</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
