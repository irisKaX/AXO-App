import { patternCovers, webOrigin, type AccessGrant } from '../../../extension/protocol.js'

export type { AccessGrant }

/**
 * Web access of the connected Data Bridge. A bridge with the `site-access` capability starts without
 * access and asks the user per site (`managed`); older bridges have access to every site, so nothing is
 * missing for them.
 */
export type SiteAccess = {
  managed: boolean
  grants: AccessGrant[]
  /** Asks the user for access to the origins (the first ACCESS_BATCH of them); resolves whether they were granted. */
  request: (origins: string[]) => Promise<boolean>
  revoke: (pattern: string) => void
}

export const noAccess: SiteAccess = { managed: false, grants: [], request: async () => false, revoke: () => {} }

export function covers(access: SiteAccess, address: string) {
  return !access.managed || access.grants.some(({ pattern }) => patternCovers(pattern, address))
}

/** Origins of the addresses that the bridge may not read, in first-seen order. */
export function missingOrigins(access: SiteAccess, addresses: Iterable<string>) {
  if (!access.managed) return []
  const missing = new Set<string>()
  for (const address of addresses) {
    const origin = webOrigin(address)
    if (origin && !missing.has(origin) && !covers(access, origin + '/')) missing.add(origin)
  }
  return Array.from(missing)
}

/** `https://example.com/*` → `example.com`; any other pattern is shown as it is. */
export function patternLabel(pattern: string) {
  const match = /^(\*|https?):\/\/([^/]+)\/\*$/.exec(pattern)
  if (!match) return pattern
  return match[2] === '*' ? `všechny weby (${match[1] === '*' ? 'http i https' : match[1]})` : match[1] === 'http' ? `http://${match[2]}` : match[2]
}
