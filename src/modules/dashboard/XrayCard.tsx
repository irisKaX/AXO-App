import { useEffect, useState } from 'react'
import { navigate } from '../../app/routes'
import { nativeApp } from '../../core/bridge/bridge'
import { covers } from '../../core/bridge/siteAccess'
import { XRayLauncher } from '../xray/XRayLauncher'
import type { Layer } from '../xray/layers'
import { Card } from './Card'
import { short } from './Quick'
import type { ContentProps } from './Contents'

const names = { Assets: 'Assety', Components: 'Komponenty', Headings: 'Nadpisy', Links: 'Odkazy', Images: 'Obrázky' }
export function XrayCard({ tile, selectedTab: tab, page }: ContentProps) {
  const [layer, choose] = useState<Layer>('Assets')
  const [active, setActive] = useState<Layer>()
  const large = tile.size === 'M'
  useEffect(() => {
    if (!nativeApp || !tab) return
    let disposed = false
    async function read() {
      if (document.hidden) return
      const value = await chrome.runtime.sendMessage({ type: 'AXO_XRAY_STATUS', id: tab?.id }).catch(() => undefined)
      if (!disposed) setActive(typeof value === 'string' && Object.hasOwn(names, value) ? (value as Layer) : undefined)
    }
    void read()
    const timer = setInterval(read, 1800)
    window.addEventListener('focus', read)
    return () => {
      disposed = true
      clearInterval(timer)
      window.removeEventListener('focus', read)
    }
  }, [tab])
  const action =
    active && tab ? (
      <button
        className="db-primary"
        onClick={() =>
          void chrome.windows
            .update(tab.windowId!, { focused: true })
            .then(() => chrome.tabs.update(tab.id, { active: true }))
        }
      >
        Přejít na stránku
      </button>
    ) : nativeApp && tab ? (
      <XRayLauncher compact tab={tab} layer={large ? layer : 'Assets'} />
    ) : (
      <button className="db-primary" onClick={() => navigate('/xray')}>
        Otevřít X-Ray
      </button>
    )
  return (
    <Card tile={tile} action={action}>
      {tile.size === 'XS' && active && <p>Aktivní · {names[active]}</p>}
      {tile.size !== 'XS' && (
        <div className="db-line">
          <b>{active ? 'Aktivní · ' + names[active] : tab ? short(tab.url) : 'Vyberte stránku v záhlaví.'}</b>
          {active ? (
            <button
              onClick={() =>
                void chrome.runtime
                  .sendMessage({ type: 'AXO_XRAY_STOP', id: tab?.id })
                  .finally(() => setActive(undefined))
              }
            >
              Vypnout
            </button>
          ) : (
            tab && <span>{covers(page.access, tab.url) ? 'Přístup povolen' : 'Je třeba povolit přístup'}</span>
          )}
        </div>
      )}
      {large && !active && (
        <fieldset>
          <legend>Vyberte vrstvu</legend>
          <div className="db-pair">
            {(Object.keys(names) as Layer[]).map((key) => (
              <button key={key} aria-pressed={layer === key} onClick={() => choose(key)}>
                {names[key]}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </Card>
  )
}
