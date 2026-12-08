import type { BridgeStatus } from '../../core/bridge/bridge'
import { patternLabel, type SiteAccess } from '../../core/bridge/siteAccess'

const action = 'rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100'

/** Web access of Data Bridge: what is allowed, for how long, and removal. */
function SiteAccessSettings({ connection, access }: { connection: BridgeStatus; access: SiteAccess }) {
  return (
    <div className="widget min-w-0 space-y-3" aria-label="Přístup k webům">
      <h2 className="font-semibold">Přístup k webům</h2>
      {connection.label !== 'Connected' ? (
        <p>Data Bridge není připojen. Přístup k webům spravuje rozšíření AXO Data Bridge.</p>
      ) : !access.managed ? (
        <p>Připojený Data Bridge v{connection.version} má přístup ke všem webům. Přístup na vyžádání podporuje
          Data Bridge 0.6.0 a novější.</p>
      ) : (
        <>
          <p className="text-sm text-neutral-600">AXO požádá o přístup k webu, až ho nástroj bude potřebovat. Přístup pro
            relaci skončí při příštím spuštění prohlížeče.</p>
          {access.grants.length === 0 ? <p data-access-grants="0">AXO nemá přístup k žádnému webu.</p> : (
            <ul className="space-y-2" data-access-grants={access.grants.length}>
              {access.grants.map(({ pattern, persistent }) => (
                <li key={pattern} className="flex flex-wrap items-center justify-between gap-2" data-pattern={pattern}>
                  <span className="[overflow-wrap:anywhere]">{patternLabel(pattern)}
                    <span className="ml-2 text-sm text-neutral-600">{persistent ? 'trvale' : 'jen pro tuto relaci'}</span></span>
                  <button type="button" className={action} onClick={() => access.revoke(pattern)}>Odebrat</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

export function Settings({ connection, access }: { connection: BridgeStatus; access: SiteAccess }) {
  return (
    <section aria-label="Settings" className="min-w-0 self-start space-y-4">
      <a className="underline" href="?transfer">Přenos dat AXO</a>
      <SiteAccessSettings connection={connection} access={access} />
    </section>
  )
}
