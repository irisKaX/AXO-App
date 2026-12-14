import { useCallback, useEffect, useRef, useState } from 'react'
import { nativeApp, type PageMetadata } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'

// The extension has no DNS/IP inspection permission. Do not fetch arbitrary hostnames, even if a broad
// host permission is present: a private DNS target could not be excluded. Only the public O2 web, whose
// host is known, and only editorial paths: the 10 original landing pages and readable pages under /osobni.
const pages = new Set(['/', '/osobni', '/osobni/oneplay', '/osobni/internet', '/osobni/volani',
  '/osobni/volani/mobilni-tarify', '/osobni/telefony-a-zarizeni', '/osobni/televize',
  '/osobni/mobilni-tarify', '/osobni/sluzby'])
// Only extend known product sections with editorial slugs, never arbitrary IDs or action paths.
const editorial = new Set(['oneplay', 'internet', 'volani', 'mobilni-tarify', 'televize'])
const segment = /^[a-z]{1,20}(?:-[a-z]{1,20}){0,7}$/
const sensitive = /verify|overit|odeslat|send|subscribe|pridat|add|koupit|buy|purchase|kontakt|contact|souhlas|consent|nastav|change|update|redirect|prihl|odhl|login|logout|sign|regist|ucet|account|moje|muj|profil|kosik|cart|basket|objedn|order|checkout|platb|pay|faktur|invoice|api|admin|auth|token|secret|heslo|passw|reset|aktiv|activ|potvr|confirm|zrus|cancel|smaz|delete|remove|unsub|download|export|upload|formular|form|search|hledat|vyhled|eshop|shop|xml|json|pdf/

export function publicPage(url: string) {
  const match = /^https:\/\/(?:www\.)?o2\.cz(\/[a-z0-9/-]*)$/.exec(url)
  if (!match || match[0] !== url || url.includes('//', 8)) return false
  const path = match[1] === '/' ? '/' : match[1].replace(/\/$/, '')
  if (pages.has(path)) return true
  const parts = path.split('/').slice(1)
  return parts[0] === 'osobni' && editorial.has(parts[1]) && parts.length <= 4 && path.length <= 200 &&
    parts.every(part => segment.test(part) && !sensitive.test(part))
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
/** The most unique addresses one explicit batch requests, one at a time. */
export const batchLimit = 25
const pause = 300

/**
 * #53: explicit availability checks for one Link Inspector evidence. Results are per address and kept only
 * while the evidence is shown; nothing is stored. One request at a time, a single batch of at most
 * `batchLimit` unique eligible addresses, and every pending request stops when access to the site goes.
 */
export function useLinkChecks(access: SiteAccess) {
  const [results, setResults] = useState(new Map<string, LinkCheck>())
  const [pending, setPending] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (pending && (!access.managed || !covers(access, pending))) {
      active.current?.abort()
      active.current = null
      setPending('')
    }
  }, [access, pending])
  const eligible = useCallback((url: string, detail?: Detail) => detail?.exact === true && detail.url === url &&
    publicPage(url) && nativeApp && access.managed && covers(access, url), [access])
  async function run(urls: string[]) {
    if (active.current || !nativeApp) return
    const controller = new AbortController()
    active.current = controller
    try {
      for (const [i, url] of urls.entries()) {
        if (controller.signal.aborted || !access.managed || !covers(access, url)) break
        if (i) await new Promise(resolve => setTimeout(resolve, pause))
        if (controller.signal.aborted) break
        setPending(url)
        const result = await checkLink(url, true, () =>
          chrome.permissions.contains({ origins: [new URL(url).origin + '/*'] }), controller.signal)
        if (controller.signal.aborted) break
        setResults(previous => new Map(previous).set(url, result))
      }
    } finally {
      if (active.current === controller) {
        active.current = null
        setPending('')
      }
    }
  }
  return {
    results, pending, eligible,
    verify: (url: string, detail?: Detail) => eligible(url, detail) ? run([url]) : Promise.resolve(),
    /** Checks the not yet checked eligible addresses among `rows`, in order, up to `batchLimit`. */
    verifyAll: (rows: { url: string; details?: Detail }[]) => run([...new Set(rows
      .filter(row => eligible(row.url, row.details) && !results.has(row.url)).map(row => row.url))].slice(0, batchLimit)),
    cancel: () => active.current?.abort(),
  }
}
