import { ShieldCheck, ShieldAlert, ShieldPlus } from 'lucide-react'
import type { SiteAction } from '../core/bridge/useSiteAction'

export function SiteStatus({ site }: { site: SiteAction }) {
  if (!site.managed || !site.origin) return null
  const denied = site.status === 'denied' && !site.allowed
  const label = site.allowed ? 'Přístup povolen' : denied ? 'Spravovat přístup' :
    site.status === 'asking' ? 'Čekám na souhlas…' : 'Povolit přístup'
  const Icon = site.allowed ? ShieldCheck : denied ? ShieldAlert : ShieldPlus
  const content = <><Icon size={15} /><span>{label}</span>
    <span className="header-tip" aria-hidden="true">{denied ? 'Přístup nebyl povolen. ' : ''}{label} · {new URL(site.origin).hostname}</span></>
  return <div className="site-status" data-site-access={site.origin} data-status={site.allowed ? 'allowed' : site.status}>
    {site.allowed || denied ? <a href="#/settings" aria-label={denied ? 'Přístup nebyl povolen. Spravovat přístup' : 'Přístup povolen · Spravovat přístup'}>{content}</a> :
      <button type="button" aria-label={label} disabled={site.status === 'asking'} onClick={() => void site.ask()}>{content}</button>}
    {denied && <span role="status" className="sr-only">Přístup nebyl povolen.</span>}
  </div>
}
