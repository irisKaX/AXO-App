// Fetches public www.o2.cz pages, sitemaps and robots.txt for AXO site search without opening tabs.
// Requests are anonymous (no cookies), limited in rate and concurrency, and honor robots.txt.

const allowedHost = 'www.o2.cz'
export const siteOrigin = `https://${allowedHost}`
const maxBytes = 5 * 1024 * 1024
const maxConcurrent = 2
const minInterval = 600
const privatePath = /^\/(o2service|osobni\/ccc|telefony-a-zarizeni\/(basket|api)|kosik|objednavka|prihlaseni|login|moje-o2)(\/|$)/i

export class SiteError extends Error {
  /** @param {string} message @param {'blocked' | 'error'} kind @param {number} [status] */
  constructor(message, kind, status) {
    super(message)
    this.kind = kind
    this.status = status
  }
}

let active = 0
let nextStart = 0
/** @type {(() => void)[]} */
const waiting = []

/** @param {AbortSignal} signal */
async function acquire(signal) {
  while (active >= maxConcurrent) {
    await new Promise((resolve) => waiting.push(() => resolve(undefined)))
    if (signal.aborted) {
      waiting.shift()?.()
      signal.throwIfAborted()
    }
  }
  active++
  try {
    for (let delay = nextStart - Date.now(); delay > 0; delay = nextStart - Date.now()) {
      await new Promise((resolve) => setTimeout(resolve, delay))
      signal.throwIfAborted()
    }
  } catch (error) {
    release()
    throw error
  }
  nextStart = Date.now() + minInterval
}

function release() {
  active--
  waiting.shift()?.()
}

/** @type {{ rules: { allow: boolean, pattern: RegExp, length: number }[], expires: number } | undefined} */
let robots

/** @param {string} text */
function parseRobots(text) {
  const rules = []
  let agents = []
  let grouping = false
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([a-z-]+)\s*:\s*(.*?)\s*(?:#.*)?$/i.exec(line)
    if (!match) continue
    const field = match[1].toLowerCase()
    if (field === 'user-agent') {
      if (!grouping) agents = []
      grouping = true
      agents.push(match[2].toLowerCase())
      continue
    }
    grouping = false
    if ((field !== 'allow' && field !== 'disallow') || !agents.includes('*') || !match[2]) continue
    const source = match[2].replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
    rules.push({ allow: field === 'allow', pattern: new RegExp('^' + source), length: match[2].length })
  }
  return rules
}

/** @param {URL} url @param {AbortSignal} signal */
async function allowedByRobots(url, signal) {
  if (url.pathname === '/robots.txt') return true
  if (!robots || robots.expires < Date.now()) {
    await acquire(signal)
    try {
      // A network failure is reported like an unavailable robots.txt (#47), never as a silent stop.
      const response = await fetch(`https://${allowedHost}/robots.txt`, { credentials: 'omit', signal }).catch((error) => {
        if (signal.aborted) throw error
        throw new SiteError('robots.txt není dostupný (síťová chyba), sběr je pozastaven.', 'error')
      })
      if (response.ok) robots = { rules: parseRobots(await response.text()), expires: Date.now() + 3600000 }
      else if (response.status >= 400 && response.status < 500) robots = { rules: [], expires: Date.now() + 3600000 }
      else throw new SiteError('robots.txt není dostupný, sběr je pozastaven.', 'error', response.status)
    } finally {
      release()
    }
  }
  const path = url.pathname + url.search
  let decision = { allow: true, length: -1 }
  for (const rule of robots.rules) {
    if (rule.pattern.test(path) && (rule.length > decision.length || rule.length === decision.length && rule.allow)) {
      decision = { allow: rule.allow, length: rule.length }
    }
  }
  return decision.allow
}

/** @param {unknown} value */
function siteUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && url.hostname === allowedHost && !url.username && !url.password &&
        !privatePath.test(url.pathname)) return url
  } catch {
    // Invalid addresses are ineligible.
  }
}

/** @param {unknown} value @param {AbortSignal} signal */
export async function fetchSitePage(value, signal) {
  const url = siteUrl(value)
  if (!url) throw new SiteError('Mimo veřejný web www.o2.cz.', 'blocked')
  url.hash = ''
  if (!(await allowedByRobots(url, signal))) throw new SiteError('Zakázáno v robots.txt.', 'blocked')

  await acquire(signal)
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, 20000)
  try {
    const response = await fetch(url.href, {
      credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer', signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8' },
    })
    if (response.status === 429 || response.status === 503) {
      const retry = Number(response.headers.get('Retry-After'))
      nextStart = Date.now() + (Number.isFinite(retry) && retry > 0 ? Math.min(retry, 300) * 1000 : 30000)
    }
    const finalUrl = siteUrl(response.url)
    if (!finalUrl) throw new SiteError('Přesměrováno mimo veřejný web www.o2.cz.', 'blocked', response.status)
    if (!response.ok) throw new SiteError(`HTTP ${response.status}`, 'error', response.status)
    const contentType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? ''
    if (!/^(text\/html|application\/xhtml\+xml|application\/xml|text\/xml|text\/plain)$/.test(contentType)) {
      throw new SiteError(`Nepodporovaný obsah (${contentType || 'neznámý'})`, 'error', response.status)
    }
    if (Number(response.headers.get('Content-Length')) > maxBytes) throw new SiteError('Stránka je příliš velká.', 'error', response.status)
    const body = await response.text()
    if (body.length > maxBytes) throw new SiteError('Stránka je příliš velká.', 'error', response.status)
    // #74: only the robots directive header, bounded; '' says it was read and absent.
    const directives = (response.headers.get('X-Robots-Tag') ?? '').replace(/\s+/g, ' ').trim()
    const robotsHeader = directives.length <= 512 ? directives : undefined
    return { finalUrl: finalUrl.href, status: response.status, contentType, body, robotsHeader }
  } catch (error) {
    if (error instanceof SiteError) throw error
    if (signal.aborted) throw error
    if (controller.signal.aborted) throw new SiteError('Vypršel časový limit.', 'error')
    // #47: a redirect to an address without access fails like a network error. One request that does not follow
    // redirects tells the two apart; the target itself stays unknown (opaque) and is not read.
    const redirected = await fetch(url.href, { credentials: 'omit', redirect: 'manual', referrerPolicy: 'no-referrer', signal: controller.signal })
      .then((response) => response.type === 'opaqueredirect', () => false)
    throw new SiteError(redirected ? 'Přesměrováno na adresu, kterou AXO nečte (síťová chyba po přesměrování).' : 'Síťová chyba.', 'error')
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
    release()
  }
}
