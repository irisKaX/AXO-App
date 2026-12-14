import type { SiteAccess } from '../../core/bridge/siteAccess'
import { linkTarget, type LiveSource } from '../xray/locate'
import { HtmlEvidence, ShowOnPage } from './HtmlEvidence'
import { useLinkChecks } from './linkCheck'
import { LinkTable } from './LinkTable'
import { linkRows, type LinkData } from './linkAnalysis'

export function InspectorLinks({ data, access, live }: { data: LinkData; access: SiteAccess; live?: LiveSource }) {
  const checks = useLinkChecks(access)
  const { done, total, pending, stopped } = checks.progress
  const rows = linkRows(data, (url, detail) => {
    if (checks.reason(url, detail)) return
    return pending === url && !checks.results.has(url) ? { state: 'unverified', label: 'Ověřuji…' } : checks.results.get(url)
  })
  const remaining = rows.filter(({ url, detail }) => !checks.reason(url, detail) && !checks.results.has(url))
  const count = new Set(remaining.map(row => row.url)).size

  return <>
    <LinkTable data={data} rows={rows} reason={checks.reason} batch={<div className="flex flex-wrap items-center gap-2">
      {total > 0 && <span role="status">{pending ? 'Ověřování' : stopped ? 'Zastaveno' : 'Dokončeno'} · {done} / {total}</span>}
      {pending ? <>
        <progress value={done} max={total} aria-label="Průběh ověřování" />
        <button className="nav-item border" onClick={checks.cancel}>Zastavit</button>
      </> : count > 0 && <button className="nav-item border" onClick={() => void checks.verify(remaining)}>
        {stopped ? 'Pokračovat' : 'Ověřit všechny způsobilé cíle'} ({count})
      </button>}
    </div>} actions={({ url, index, detail, display }) => {
      const target = live && url && detail ? linkTarget(data.linkDetails, index, live.locator) : undefined
      return <>
        <div className="flex flex-wrap items-center gap-3">
          {!checks.reason(url, detail) && <button type="button" className="nav-item border disabled:opacity-50"
            disabled={!!pending} onClick={() => void checks.verify([{ url, detail }])}>Ověřit dostupnost</button>}
          {target && <ShowOnPage live={live} target={target} label={detail?.anchor || display} />}
        </div>
        {target ? <HtmlEvidence key={live?.locator} live={live} target={target} /> :
          <p>Živý prvek pro zvýraznění a HTML důkaz není k dispozici.</p>}
      </>
    }} />
    <p className="text-sm">Ověření zahrne všechny způsobilé adresy z celé analýzy bez ohledu na filtry.
      Anonymní HEAD je dostupný jen pro vybrané veřejné stránky O2 s povoleným přístupem a nenásleduje přesměrování.
      Neověřený odkaz může fungovat.</p>
  </>
}
