import { ACCESS_BATCH, originPattern, webOrigin } from '../../../extension/protocol.js'
import { nativeApp } from '../../core/bridge/bridge'

function host(text: string) {
  const name = text.trim()
  if (!name || /[\\*?#@%\s]/.test(name)) return
  const address = name.includes('://') ? name : 'https://' + name
  if (!/^https?:\/\/[^/]+\/?$/i.test(address)) return
  const origin = webOrigin(address)
  if (!origin) return
  const parsed = new URL(origin)
  if (parsed.port || parsed.hostname.endsWith('.')) return
  return parsed
}

// Explicit hosts keep Chrome's optional grants as narrow as the original Data Bridge.
// Never infer a registrable domain or request a wildcard for an unknown public suffix.
export function scopes(text: string, extra?: string) {
  const base = host(text)
  if (!base) return []
  const result = new Set([base.origin])
  if (extra !== undefined) {
    for (const name of extra.split(/[,\n]/)) {
      const child = host(name.includes('://') ? name : base.protocol + '//' + name.trim())
      if (!child || child.protocol !== base.protocol || !child.hostname.endsWith('.' + base.hostname)) return []
      result.add(child.origin)
    }
  }
  return result.size <= ACCESS_BATCH ? [...result] : []
}

export async function changeSites(origins: string[], persistent: boolean, edit = false) {
  if (!nativeApp || !origins.length) return false
  const prepared = await chrome.runtime.sendMessage({ type: 'AXO_SETTINGS_ACCESS', origins, persistent, edit })
  if (prepared !== true) return false
  const request = { origins: origins.map(originPattern) }
  if (!edit) {
    if (!await chrome.permissions.request(request)) return false
    if (persistent) for (const origin of origins) {
      if (!await changeSites([origin], true, true)) return false
    }
  }
  return chrome.permissions.contains(request)
}
