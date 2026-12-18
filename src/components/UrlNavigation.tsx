import { useRef, useState, type ReactNode, type FormEvent } from 'react'

import type { BrowserTab, PageSelection } from '../core/bridge/bridge'

export type IndexStatus = `${'index' | 'noindex'}/${'follow' | 'nofollow'}` | 'Neznámý stav'

export function UrlNavigation({ status, url, indexStatus, tabs, onSelectPage }: {
  status?: ReactNode
  url: string
  indexStatus: IndexStatus
  tabs: BrowserTab[]
  onSelectPage: (source: PageSelection) => void
}) {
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
      selectPage({ kind: 'url', url: candidate.href })
    } catch {
      setError('Enter a valid HTTP or HTTPS address.')
    }
  }

  function selectPage(source: PageSelection) {
    onSelectPage(source)
    dialog.current?.close()
  }

  return (
    <div className="url-navigation">
      <button type="button" className="url-trigger" onClick={openPicker} aria-haspopup="dialog" title={url || undefined}
        aria-label={url ? `Change URL. Current URL: ${url}` : 'Choose URL'}>
        <span className="url-label">{url || 'Choose URL'}</span>
      </button>
      <span className="index-dot" data-index-status={indexStatus} role="img"
        aria-label={indexStatus} title={indexStatus} />
      {status}
      <dialog ref={dialog} className="url-dialog" aria-labelledby="url-picker-title">
        <h2 id="url-picker-title">Choose URL</h2>
        <h3 className="mb-1 text-sm font-medium">Open tabs</h3>
        <ul className="mb-4 max-h-52 overflow-y-auto">
          {tabs.map((tab) => (
            <li key={tab.id}>
              <button type="button" className="nav-item w-full items-start justify-items-start text-left"
                onClick={() => selectPage({ kind: 'tab', tabId: tab.id })}>
                <span className="max-w-full break-all">{tab.title || tab.url}</span>
                {tabs.some(other => other.id !== tab.id && other.url === tab.url) &&
                  <span className="text-xs">Karta {tab.id}{tab.windowId !== undefined && ` · okno ${tab.windowId}`}</span>}
                {tab.title && <span className="max-w-full break-all text-xs text-muted-foreground">{tab.url}</span>}
              </button>
            </li>
          ))}
          {!tabs.length && <li className="text-sm text-muted-foreground">No browser tabs available.</li>}
        </ul>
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
