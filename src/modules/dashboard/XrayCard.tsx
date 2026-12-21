import { useEffect, useRef, useState } from 'react'
import { navigate } from '../../app/routes'
import { nativeApp } from '../../core/bridge/bridge'
import { covers } from '../../core/bridge/siteAccess'
import { launchXray } from '../xray/XRayLauncher'
import { names, type Mode } from '../xray/layers'
import { Card } from './Card'
import { short } from './Quick'
import type { ContentProps } from './Contents'

export function XrayCard({ site, tile, selectedTab: tab, page }: ContentProps) {
  const [layer, choose] = useState<Mode>('Universal')
  const [active, setActive] = useState<Mode>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const operation = useRef(0)
  const large = tile.size === 'M'
  const allowed = tab && covers(page.access, tab.url)
  useEffect(() => {
    setActive(undefined)
    setMessage('')
    setBusy(false)
    return () => { operation.current++ }
  }, [tab?.id, tab?.windowId, tab?.url, tab?.hasQuery])

  useEffect(() => {
    if (allowed) setMessage('')
  }, [allowed])

  async function launch() {
    if (!tab || busy) return
    const id = ++operation.current
    setBusy(true)
    setMessage('')
    try {
      // The Bridge checks the current grant before opening its usual site-access dialog.
      const result = await launchXray(tab, large ? layer : 'Universal', async origin => {
        if (operation.current !== id || !page.access.managed) return false
        const granted = site.origin === origin && await site.ask()
        return operation.current === id && granted
      })
      if (operation.current === id && result !== 'started')
        setMessage(result === 'denied' ? 'Přístup zamítnut' : 'Spuštění selhalo. Zkuste po načtení.')
    } catch {
      if (operation.current === id) setMessage('Spuštění selhalo. Zkuste po načtení.')
    } finally {
      if (operation.current === id) setBusy(false)
    }
  }
  useEffect(() => {
    if (!nativeApp || !tab) return
    let disposed = false
    async function read() {
      if (document.hidden) return
      const value = await chrome.runtime.sendMessage({ type: 'AXO_XRAY_STATUS', id: tab?.id }).catch(() => undefined)
      if (!disposed) setActive(typeof value === 'string' && Object.hasOwn(names, value) ? (value as Mode) : undefined)
    }
    void read()
    const timer = setInterval(read, 1800)
    document.addEventListener('visibilitychange', read)
    window.addEventListener('focus', read)
    return () => {
      disposed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
      window.removeEventListener('focus', read)
    }
  }, [tab])
  const status = active ? 'Aktivní · ' + names[active] : busy ? 'Spouštím…' :
    message || names[large ? layer : 'Universal']
  const action =
    active && tab ? (
      <button
        className="db-primary"
        onClick={() => void chrome.runtime.sendMessage({ type:'AXO_XRAY_RETURN', id:tab.id })
          .catch(() => false).then(ok => { if (!ok) setActive(undefined) })}
      >
        Přejít na stránku
      </button>
    ) : nativeApp && tab ? (
      <button className="db-primary" disabled={busy || !page.access.managed} onClick={() => void launch()}>
        {page.access.managed && !covers(page.access, tab.url) ? 'Povolit a spustit X-Ray' : 'Spustit X-Ray'}
      </button>
    ) : (
      <button className="db-primary" onClick={() => navigate('/xray')}>
        Otevřít X-Ray
      </button>
    )
  return (
    <Card tile={tile} action={action}>
      {tile.size === 'XS' && tab && <p role="status">{status}</p>}
      {tile.size !== 'XS' && (
        <div className="db-line">
          <b title={tab?.url}>{active ? status : tab ? short(tab.url) : 'Vyberte stránku v záhlaví.'}</b>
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
            tab && <span role="status">{status}</span>
          )}
        </div>
      )}
      {large && !active && (
        <fieldset disabled={busy}>
          <legend>Vyberte vrstvu</legend>
          <div className="db-pair">
            {(Object.keys(names) as Mode[]).map((key) => (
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
