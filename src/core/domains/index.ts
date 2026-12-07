import type { DomainAdapter } from './adapter'
import { o2 } from './o2'

export type { DomainAdapter } from './adapter'
export { componentIdentity } from './adapter'

const adapters: readonly DomainAdapter[] = [o2]

export function adapterFor(host: string): DomainAdapter | undefined {
  return adapters.find((adapter) => adapter.hosts.includes(host.toLowerCase()))
}
