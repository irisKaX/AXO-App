// The extension has no DNS/IP inspection permission. Do not fetch arbitrary hostnames,
// even if a broad host permission is present. Start with public O2 editorial pages only.
export function publicPage(url: string) {
  return /^https:\/\/(?:www\.)?o2\.cz\/(?:osobni(?:\/(?:oneplay|internet|volani|telefony-a-zarizeni|televize|mobilni-tarify|sluzby)(?:\/[a-z][a-z-]{0,49}){0,3})?\/?)?$/.test(url) &&
    !/(?:logout|login|sign|account|auth|token|session|reset|cancel|delete|activate|confirm|subscribe|checkout|basket|order|payment|redirect|prihlas|odhlas|aktiv|potvrd|zrus|smaz|platb|kosik|objedn|heslo|ucet|nakup|odber|souhlas|odeslat|koupit)/i.test(url)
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
