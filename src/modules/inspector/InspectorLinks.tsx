import { useEffect, useRef, useState } from 'react'
import { nativeApp } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'
import { LinkTable } from './LinkTable'
import { linkRows, type LinkData } from './linkAnalysis'
import { checkLink, linkStatus, publicPage } from './linkCheck'

export function InspectorLinks({ data, access }: { data: LinkData; access: SiteAccess }) {
  const [results, setResults] = useState(new Map<string, string>())
  const [pending, setPending] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (pending && (!access.managed || !covers(access, pending))) {
      active.current?.abort()
      active.current = null
      setPending('')
    }
  }, [access, pending])
  async function verify(url: string, exact: boolean) {
    if (active.current || !nativeApp || !access.managed || !covers(access, url)) return
    const controller = new AbortController()
    active.current = controller
    setPending(url)
    const result = await checkLink(url, exact, () =>
      chrome.permissions.contains({ origins: [new URL(url).origin + '/*'] }), controller.signal)
    if (!controller.signal.aborted) {
      setResults(previous => new Map(previous).set(url, result))
      setPending('')
      active.current = null
    }
  }

  const allowed = (url: string) => publicPage(url) && nativeApp && access.managed && covers(access, url)
  const rows = linkRows(data, url => {
    const label = allowed(url) && results.get(url)
    if (!label) return
    const status = Number(label.match(/HTTP (\d+)$/)?.[1]) || undefined
    const state = label.startsWith(linkStatus(302, 'basic')) ? 'redirect'
      : status === 404 || status === 410 ? 'notfound'
      : label.startsWith(linkStatus(503, 'basic')) ? 'error' : 'other'
    return { label, status, state }
  })
  return <>
    <LinkTable data={data} rows={rows} actions={({ url, detail }) =>
      detail?.exact && allowed(url) && <button type="button" className="nav-item border disabled:opacity-50"
        disabled={!!pending} onClick={() => verify(url, true)}>
        {pending === url ? 'Ověřuji…' : 'Ověřit dostupnost'}
      </button>} />
    <p className="text-sm">V rozšíření lze ručně ověřit vybrané veřejné stránky O2 s již povoleným přístupem.
      Kontrola HEAD nepoužívá přihlášení ani nenásleduje přesměrování. Neověřený odkaz může fungovat.</p>
  </>
}
