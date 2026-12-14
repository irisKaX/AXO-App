// The extension has no DNS/IP inspection permission. Do not fetch arbitrary hostnames,
// even if a broad host permission is present. Start with public O2 editorial pages only.
// Only known public landing pages, never paths with arbitrary user or action segments.
const pages = new Set(['/', '/osobni', '/osobni/oneplay', '/osobni/internet', '/osobni/volani',
  '/osobni/volani/mobilni-tarify', '/osobni/telefony-a-zarizeni', '/osobni/televize',
  '/osobni/mobilni-tarify', '/osobni/sluzby'])

export function publicPage(url: string) {
  const match = /^https:\/\/(?:www\.)?o2\.cz(\/[a-z/-]*)$/.exec(url)
  if (!match || match[0] !== url || url.includes('//', 8)) return false
  return pages.has(match[1] === '/' ? '/' : match[1].replace(/\/$/, ''))
}

export function linkStatus(status: number, type: string) {
  if (type === 'opaqueredirect' || (status >= 300 && status < 400 && status !== 304)) return 'Přesměrování'
  if (status >= 200 && status < 300) return 'Dostupné'
  if ([401, 403, 407, 429, 451].includes(status)) return 'Omezený přístup'
  if ([404, 410].includes(status)) return 'Nenalezeno'
  if (status >= 500 && status !== 501) return 'Chyba serveru'
  return 'Neověřeno'
}

export async function checkLink(url: string, exact: boolean, granted: () => Promise<boolean>, signal: AbortSignal) {
  if (!exact || !publicPage(url) || signal.aborted) return 'Neověřeno'
  try {
    if (!await granted() || signal.aborted) return 'Neověřeno'
    const response = await fetch(url, {
      method: 'HEAD', credentials: 'omit', redirect: 'manual', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    })
    return linkStatus(response.status, response.type) + (response.status ? ' · HTTP ' + response.status : '')
  } catch {
    // Includes timeout, unavailable permission and browser restrictions. No GET fallback.
    return 'Neověřeno · požadavek se nezdařil'
  }
}
