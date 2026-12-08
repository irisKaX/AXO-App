import { adapterFor } from '../domains'

/** Identity of an asset within its domain, and where it comes from. */
export type IdentityResult = {
  key: string
  /** `real`: the site's own ID read by its domain adapter; `derived`: an address normalized by AXO. */
  kind: 'real' | 'derived'
  /** e.g. `o2:url-path` or `url`. */
  source: string
  variant?: string
}

/** Returns the identity of an asset address, or undefined to leave the address out. */
export type AssetIdentity = (url: URL, domain: string) => IdentityResult | undefined

// Query parameters kept in a stored address: only common image-variant parameters with a short plain
// value. Every other parameter is dropped, because an unknown one may be a token or a signature
// (CDN tokens such as hdnts or __token__, imgix `s`, AWS, Google Cloud, Azure SAS…).
const variantParameters = new Set(['w', 'width', 'h', 'height', 'q', 'quality', 'fm', 'format', 'fit', 'crop', 'dpr',
  'size', 'variant', 'v', 'version', 'rendition'])
const plainValue = /^[\w.,:-]{0,32}$/

/** The address of an asset as it may be stored: no user info, fragment or parameter outside the allowlist. */
export function storableAddress(value: URL): URL {
  const url = new URL(value)
  url.username = ''
  url.password = ''
  url.hash = ''
  const kept = Array.from(url.searchParams).filter(([name, parameter]) =>
    variantParameters.has(name.toLowerCase()) && plainValue.test(parameter))
  url.search = new URLSearchParams(kept).toString()
  return url
}

/** The adapter of the asset's own host decides first; otherwise the identity is the storable address. */
export const identifyAsset: AssetIdentity = (url) => {
  const adapter = adapterFor(url.hostname)
  const own = adapter?.assetIdentity(url)
  if (adapter && own) {
    return { key: own.key, kind: 'real', source: `${adapter.id}:${own.source}`, ...(own.variant ? { variant: own.variant } : {}) }
  }
  return { key: storableAddress(url).href, kind: 'derived', source: 'url' }
}

export function assetId(domain: string, key: string) {
  return JSON.stringify([domain, key])
}
