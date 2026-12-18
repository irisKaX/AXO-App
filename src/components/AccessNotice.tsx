import { useLayoutEffect, useRef, useState } from 'react'
import { ACCESS_BATCH } from '../../extension/protocol.js'
import type { SiteAccess } from '../core/bridge/siteAccess'

const action = 'ui-button'

/** Missing web access with a request for it; renders nothing when access is complete. */
export function AccessNotice({ access, origins, children, onGranted }: { onGranted?: () => void; access: SiteAccess; origins: string[]; children: string }) {
  const [state, setState] = useState<{ origins: string; result: 'asking' | 'denied' }>()
  const active = useRef(true)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const key = origins.join(' ')
  if (!access.managed || origins.length === 0) return null
  const current = state?.origins === key ? state.result : undefined

  async function ask() {
    setState({ origins: key, result: 'asking' })
    const route = location.hash
    const granted = await access.request(origins)
    if (granted && active.current && route === location.hash) onGranted?.()
    setState(granted ? undefined : { origins: key, result: 'denied' })
  }

  return (
    <div className="space-y-2" data-access={key}>
      <p role="status">{children} {origins.map((origin) => new URL(origin).host).join(', ')}.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={action} disabled={current === 'asking'} onClick={() => void ask()}>
          {origins.length > ACCESS_BATCH ? `Povolit přístup k prvním ${ACCESS_BATCH}…` : 'Povolit přístup…'}</button>
        {current === 'asking' && <span className="text-sm">Potvrďte přístup v okně AXO Data Bridge.</span>}
        {current === 'denied' && <span className="text-sm" role="alert">Přístup nebyl povolen.</span>}
      </div>
    </div>
  )
}
