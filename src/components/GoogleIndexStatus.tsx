import { useEffect, useId, useState } from 'react'
import { inspectGoogleIndex, type SearchConsoleToken } from '../lib/searchConsole'

type Status = {
  state: 'indexed' | 'excluded' | 'found' | 'not-found' | 'unknown'
  detail: string
  source: string
  checkedAt: string | null
}

const searchSource = 'Google Search (site: via SerpApi)'
const labels: Record<Status['state'], string> = {
  indexed: 'Indexing confirmed by Google',
  excluded: 'Not indexed according to Search Console',
  found: 'Found in Google Search',
  'not-found': 'Not found in the returned Google results',
  unknown: 'Google index status unknown',
}

async function checkUrl(url: string, token: SearchConsoleToken | undefined, signal: AbortSignal): Promise<Status> {
  if (token && token.expiresAt > Date.now()) {
    try {
      const result = await inspectGoogleIndex(url, token, signal)
      if (result.state !== 'unknown') {
        return { ...result, source: 'Google Search Console', checkedAt: new Date().toISOString() }
      }
    } catch (error) {
      if (signal.aborted) throw error
    }
  }

  const target = new URL(url)
  target.hash = ''
  const response = await fetch(`/api/index-check?${new URLSearchParams({ url: target.href })}`, { signal })
  return { ...await response.json(), source: searchSource }
}

export function GoogleIndexStatus({ url, token }: { url: string; token?: SearchConsoleToken }) {
  const tooltipId = useId()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ url: string; token?: SearchConsoleToken; attempt: number; status: Status }>()

  useEffect(() => {
    if (!url || !attempt) return
    const controller = new AbortController()
    void checkUrl(url, token, controller.signal).then(
      (status) => {
        if (!controller.signal.aborted) setResult({ url, token, attempt, status })
      },
      () => {
        if (!controller.signal.aborted) setResult({ url, token, attempt, status: {
          state: 'unknown', source: searchSource, detail: 'Search check is unavailable.', checkedAt: null,
        } })
      },
    )
    return () => controller.abort()
  }, [url, token, attempt])

  if (!url) return null
  const status = result?.url === url && result.token === token && result.attempt === attempt ? result.status : undefined
  const label = labels[status?.state ?? 'unknown']
  const pending = Boolean(attempt && !status)

  return (
    <span className="index-status" data-state={status?.state ?? 'unknown'}>
      <button className="index-status-button" type="button" aria-label={label}
        aria-describedby={tooltipId} aria-disabled={pending}
        onClick={() => { if (!pending) setAttempt((value) => value + 1) }}>
        <span className="index-status-dot" aria-hidden="true" />
      </button>
      <span className="index-status-tooltip" id={tooltipId} role="tooltip" aria-live="polite">
        <strong>{label}</strong>
        <span>{status?.detail ?? (attempt ? 'Checking Google…' : 'Select to check this public URL in Google.')}</span>
        <span>Source: {status?.source ?? searchSource}</span>
        <span>Last check: {status?.checkedAt ? new Date(status.checkedAt).toLocaleString() : '—'}</span>
      </span>
    </span>
  )
}
