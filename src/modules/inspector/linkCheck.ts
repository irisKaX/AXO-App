import { useCallback, useEffect, useRef, useState } from 'react'
import { nativeApp, type PageMetadata } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'

// The extension has no DNS/IP inspection permission. Do not fetch arbitrary hostnames, even if a broad
// host permission is present: a private DNS target could not be excluded. Only the public O2 web, whose
// host is known, and only editorial paths: the original landing pages and explicitly identified public product pages.
const pages = new Set(['/', '/osobni', '/osobni/oneplay', '/osobni/internet', '/osobni/volani',
  '/osobni/volani/mobilni-tarify', '/osobni/telefony-a-zarizeni', '/osobni/televize',
  '/osobni/mobilni-tarify', '/osobni/sluzby', '/osobni/oneplay/hbo-a-max'])

export function publicPage(url: string) {
  const match = /^https:\/\/(?:www\.)?o2\.cz(\/[a-z0-9/-]*)$/.exec(url)
  if (!match || match[0] !== url || url.includes('//', 8)) return false
  const path = match[1] === '/' ? '/' : match[1].replace(/\/$/, '')
  return pages.has(path)
}

/** The outcome of one explicit check. `unverified` is never evidence that a link is broken. */
export type LinkCheck = {
  state: 'ok' | 'redirect' | 'restricted' | 'notfound' | 'error' | 'unverified'
  status?: number
  label: string
}

const labels: Record<LinkCheck['state'], string> = {
  ok: 'Dostupné', redirect: 'Přesměrování', restricted: 'Omezený přístup', notfound: 'Nenalezeno',
  error: 'Chyba serveru', unverified: 'Neověřeno',
}
export const unverified: LinkCheck = { state: 'unverified', label: labels.unverified }

export function linkStatus(status: number, type: string): LinkCheck {
  const state: LinkCheck['state'] = type === 'opaqueredirect' || (status >= 300 && status < 400 && status !== 304) ? 'redirect'
    : status >= 200 && status < 300 ? 'ok'
    : [401, 403, 407, 429, 451].includes(status) ? 'restricted'
    : [404, 410].includes(status) ? 'notfound'
    : status >= 500 && status !== 501 ? 'error' : 'unverified'
  // A manual redirect is opaque: its target is not readable without following it, which is not allowed.
  const label = labels[state] + (status ? ' · HTTP ' + status : '') + (state === 'redirect' ? ' · cíl přesměrování neověřen' : '')
  return status ? { state, status, label } : { state, label }
}

export async function checkLink(url: string, exact: boolean, granted: () => Promise<boolean>, signal: AbortSignal): Promise<LinkCheck> {
  if (!exact || !publicPage(url) || signal.aborted) return unverified
  try {
    if (!await granted() || signal.aborted) return unverified
    const response = await fetch(url, {
      method: 'HEAD', credentials: 'omit', redirect: 'manual', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    })
    return linkStatus(response.status, response.type)
  } catch {
    // Includes timeout, unavailable permission and browser restrictions. No GET fallback.
    return { state: 'unverified', label: 'Neověřeno · požadavek se nezdařil' }
  }
}

type Detail = NonNullable<PageMetadata['linkDetails']>[number]
const batchSize = 25

/** Process every unique eligible request. The batch boundary only changes pacing. */
export async function checkQueue(urls: string[], signal: AbortSignal,
  grant: (url: string) => Promise<boolean>, report: (url: string, result?: LinkCheck) => void,
  wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))) {
  const unique = [...new Set(urls)]
  for (let i = 0; i < unique.length && !signal.aborted; i++) {
    if (i) await wait(i % batchSize ? 300 : 1000)
    if (signal.aborted) break
    const url = unique[i]
    report(url)
    const result = await checkLink(url, true, () => grant(url), signal)
    if (!signal.aborted) report(url, result)
  }
}

export function useLinkChecks(access: SiteAccess) {
  const [results, setResults] = useState(new Map<string, LinkCheck>())
  const [progress, setProgress] = useState({ done: 0, total: 0, pending: '', stopped: false })
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => {
    active.current?.abort()
    active.current = null
  }, [])
  useEffect(() => {
    if (progress.pending && (!access.managed || !covers(access, progress.pending))) active.current?.abort()
  }, [access, progress.pending])

  const reason = useCallback((url: string, detail?: Detail) => {
    if (!url) return 'Bez ověřitelného HTTP(S) cíle'
    if (!detail || detail.url !== url || detail.exact === undefined) return 'Chybí původní údaje pro bezpečné ověření'
    if (detail.exact !== true) return 'Maskovaná adresa nebo akční odkaz'
    if (!url.startsWith('https:')) return 'Kontrola vyžaduje HTTPS'
    if (!publicPage(url)) return 'Cíl není na seznamu bezpečných veřejných adres'
    if (!nativeApp || !access.managed) return 'Vyžaduje nativní rozšíření'
    if (!covers(access, url)) return 'Chybí přístup k webu'
    return ''
  }, [access])

  async function verify(rows: { url: string; detail?: Detail }[]) {
    if (active.current) return
    const urls = [...new Set(rows.filter(row => !reason(row.url, row.detail)).map(row => row.url))]
    if (!urls.length) return
    const controller = new AbortController()
    active.current = controller
    setProgress({ done: 0, total: urls.length, pending: urls[0], stopped: false })
    try {
      await checkQueue(urls, controller.signal, async url => {
        const granted = await chrome.permissions.contains({ origins: [new URL(url).origin + '/*'] })
        if (!granted) controller.abort()
        return granted
      }, (url, result) => {
        if (result) setResults(previous => new Map(previous).set(url, result))
        setProgress(previous => ({ ...previous, pending: url, done: previous.done + Number(!!result) }))
      })
    } finally {
      if (active.current === controller) {
        active.current = null
        setProgress(previous => ({ ...previous, pending: '', stopped: controller.signal.aborted }))
      }
    }
  }
  return { results, progress, reason, verify, cancel: () => active.current?.abort() }
}
