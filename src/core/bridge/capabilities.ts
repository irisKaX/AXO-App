import type { Capability } from '../../../extension/protocol.js'

export type { Capability }

// Data Bridge 0.6.0 and newer send their capabilities with AXO_HELLO. For older versions they are
// derived here from the version, the only place in AXO that compares Data Bridge versions.
const since: [Capability, string][] = [
  ['metadata', '0.0.0'], ['tabs', '0.0.0'], ['images', '0.4.2'], ['screenshots', '0.4.3'],
  ['color-picker', '0.4.6'], ['site-fetch', '0.5.0'],
]

function atLeast(version: string, minimum: string) {
  return version.localeCompare(minimum, undefined, { numeric: true }) >= 0
}

export function capabilitiesOf(version: string, reported?: unknown): Capability[] {
  if (Array.isArray(reported)) return reported.filter((item): item is Capability => typeof item === 'string')
  return since.filter(([, minimum]) => atLeast(version, minimum)).map(([capability]) => capability)
}

export function supports(connection: { label: string; capabilities?: Capability[] }, capability: Capability) {
  return connection.label === 'Connected' && Boolean(connection.capabilities?.includes(capability))
}
