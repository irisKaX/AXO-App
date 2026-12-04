import { useEffect, useId, useState } from 'react'
import {
  authorizeSearchConsole, ExpiredSearchConsoleToken, googleClientId, inspectGoogleIndex,
  loadGoogleOAuth, type Inspection, type SearchConsoleToken,
} from '../lib/searchConsole'

export function GoogleIndexStatus({ url }: { url: string }) {
  const tooltipId = useId()
  const [oauth, setOAuth] = useState<Awaited<ReturnType<typeof loadGoogleOAuth>>>()
  const [token, setToken] = useState<SearchConsoleToken>()
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ url: string; inspection: Inspection }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!googleClientId || !url || oauth) return
    let cancelled = false
    void loadGoogleOAuth().then(
      (client) => { if (!cancelled) setOAuth(client) },
      () => {},
    )
    return () => { cancelled = true }
  }, [url, oauth, attempt])

  useEffect(() => {
    if (!url || !token) return
    const controller = new AbortController()

    void inspectGoogleIndex(url, token, controller.signal).then(
      (inspection) => {
        if (!controller.signal.aborted) setResult({ url, inspection })
      },
      (failure: unknown) => {
        if (controller.signal.aborted) return
        if (failure instanceof ExpiredSearchConsoleToken) {
          setToken(undefined)
          setError('Google authorization expired. Select to reconnect.')
        } else {
          const detail = failure instanceof Error ? failure.message : 'Google Search Console is unavailable.'
          setResult({ url, inspection: { state: 'unknown', detail } })
        }
      },
    )
    return () => controller.abort()
  }, [url, token, attempt])

  async function check() {
    if (!googleClientId || connecting) return
    setError('')
    if (token) {
      setResult(undefined)
      setAttempt((value) => value + 1)
      return
    }

    if (!oauth) {
      setConnecting(true)
      try {
        setOAuth(await loadGoogleOAuth())
        setError('Google authorization is ready. Select again to connect.')
      } catch {
        setError('Google authorization is unavailable. Select to try again.')
      } finally {
        setConnecting(false)
      }
      return
    }

    setConnecting(true)
    try {
      setResult(undefined)
      setToken(await authorizeSearchConsole(oauth))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Google authorization failed.')
    } finally {
      setConnecting(false)
    }
  }

  if (!url) return null

  const inspection = result?.url === url && token ? result.inspection : undefined
  const label = inspection?.state === 'indexed' ? 'Indexed by Google'
    : inspection?.state === 'excluded' ? 'Not indexed by Google' : 'Google index status unknown'
  const detail = inspection?.detail || error || (
    !googleClientId ? 'Google Search Console is not configured.'
      : connecting ? 'Connecting to Google Search Console…'
      : token ? 'Checking Google Search Console…'
      : 'Select to connect your Google Search Console account.'
  )

  return (
    <span className="index-status" data-state={inspection?.state ?? 'unknown'}>
      <button className="index-status-button" type="button" aria-label={label}
        aria-describedby={tooltipId} onClick={() => void check()}>
        <span className="index-status-dot" aria-hidden="true" />
      </button>
      <span className="index-status-tooltip" id={tooltipId} role="tooltip" aria-live="polite">
        <strong>{label}</strong>
        <span>{detail}</span>
      </span>
    </span>
  )
}
