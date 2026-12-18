import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { AccessNotice } from '../../components/AccessNotice'
import { PageContext } from '../../components/PageContext'
import { Screen } from '../../components/shell/Screen'
import type { PageCaptureProps } from '../../components/PageCapture'
import { covers, missingOrigins } from '../../core/bridge/siteAccess'
import { captureOccurrences, readPage, type PageEvidence } from '../../core/collector/collector'
import { database, type StoredPage } from '../../core/data/database'
import { pageAddress } from '../../core/data/identity'
import { checkPage, indexedText, type Finding, type Profile, type Purpose, type O2Rules } from './rules'
import { linkRows } from '../inspector/linkAnalysis'
import { ShowOnPage } from '../inspector/HtmlEvidence'
import { headingTarget, linkTarget } from '../xray/locate'

import { supports } from '../../core/bridge/capabilities'
import { nativeApp, post, type BridgePort, type PageMetadata } from '../../core/bridge/bridge'
import { useSocial } from './Preview'
import { Metadata } from './Metadata'
import { Images } from './Images'
import { Offers, useOfferReport } from './Offers'
import { schema } from './schema'
import { Structured } from './Structured'
import { Responsive, renderFindings, idle, type State as RenderState } from './Responsive'
import type { BrowserTab } from '../../core/bridge/bridge'
import { Outline } from './Outline'
import { Actions, fromControl } from './Actions'
import { dashboardResult, type DashboardResult } from './dashboardResult'
import { ProfileGrid } from './ProfileCard'

type Props = { background?:boolean; restored?:DashboardResult; reportResult?:(result:DashboardResult)=>void; port?: BridgePort; page: PageCaptureProps; url: string; hasQuery?: boolean; tabId?: number; analyze: () => void
  responsive: RenderState; tab?: BrowserTab }

export function Preflight(props: Props) {
  const [initial] = useState(props.restored)
  const [profile, setProfile] = useState<Profile>(props.restored?.profile ?? 'CMS Preview')
  const [purpose, setPurpose] = useState<Purpose>(props.restored?.purpose ?? 'unknown')
  const [enabled, enable] = useState(!!props.restored?.rules)
  const [o2, configure] = useState(props.restored?.rules ?? { avoid: '', required: '', urlPrefix: '' })
  const controls = (
    <div data-settings="" className="flex min-w-0 flex-wrap items-center gap-3">
      <label>Hodnotit jako <select className="ui-field max-w-full" value={profile} onChange={e => setProfile(e.target.value as Profile)}><option value="CMS Preview">CMS náhled</option><option value="Live Web">Živý web</option></select></label>
      {profile === 'Live Web' && <label>Účel stránky <select className="ui-field max-w-full" value={purpose} onChange={e => setPurpose(e.target.value as Purpose)}>
        <option value="unknown">Neurčený</option><option value="indexed">Má být indexována</option><option value="private">Nemá být indexována</option></select></label>}
      <label><input type="checkbox" checked={enabled} onChange={e => enable(e.target.checked)} /> O2 Rules</label>
      {enabled && <fieldset className="grid w-full gap-2"><legend>Vlastní pravidla pro tuto kontrolu</legend>
        <p>Texty se hledají v title, description a nadpisech. U uloženého HTML se zahrne také indexovaný text ze stejného sběru. Každý výraz zadejte na samostatný řádek.</p>
        <label>Nevhodné výrazy <textarea className="ui-field block w-full" value={o2.avoid} onChange={e => configure({...o2, avoid:e.target.value})} /></label>
        <label>Povinné texty <textarea className="ui-field block w-full" value={o2.required} onChange={e => configure({...o2, required:e.target.value})} /></label>
        <label>Očekávaný prefix URL <input className="ui-field block w-full" value={o2.urlPrefix} onChange={e => configure({...o2, urlPrefix:e.target.value})} /></label>
      </fieldset>}
    </div>
  )
  return <Report key={JSON.stringify([props.tabId, props.url, props.hasQuery])} {...props} restored={initial}
    profile={profile} purpose={purpose} rules={enabled ? o2 : undefined} controls={controls} />
}

function Report({ background, reportResult, restored, port, page, url, hasQuery, tabId, analyze, controls, profile, purpose, rules, responsive: shared }: Props & {
  controls: ReactNode; profile: Profile; purpose: Purpose; rules?: O2Rules
}) {
  const [source, chooseSource] = useState(restored?.source ?? 'snapshot')
  const [revision, pin] = useState(restored?.at)
  function setSource(next:string) { pin(undefined); chooseSource(next) }
  const [stored, setStored] = useState<PageEvidence & { indexed?: StoredPage }>()
  const [storageError, setStorageError] = useState(false)
  const address = pageAddress(url)?.href
  const allowed = !!address && page.connection.label === 'Connected' && page.access.managed && covers(page.access, url)
  const result = page.capture && 'data' in page.capture && covers(page.access, page.capture.data.url) ? page.capture : undefined
  const failure = page.capture && 'error' in page.capture ? page.capture : undefined
  const useIndex = source === 'served-html' && !!rules
  useEffect(() => {
    if (!allowed || !address || hasQuery !== false) return
    const sub = liveQuery(async () => {
      const evidence = await readPage(address)
      if (!evidence || !useIndex) return evidence
      return { ...evidence, indexed: await (await database()).pages.get(address) }
    }).subscribe({ next: setStored, error: () => setStorageError(true) })
    return () => sub.unsubscribe()
  }, [address, allowed, hasQuery, useIndex])
  // A redacted variant key cannot identify a specific query or tab. Only its in-memory response is attributable.
  const records = allowed && stored?.url === address && hasQuery === false
    ? stored?.collections.filter(r => r.channel === 'page' && r.data && (!r.data.finalUrl || covers(page.access, r.data.finalUrl))) ?? [] : []
  const saved = records.find(r => r.method === source)
  const live = source === 'snapshot' ? result : undefined
  const actual = live ? live.capturedAt : saved?.data?.collectedAt
  const outdated = revision !== undefined && actual !== revision
  const data = outdated ? undefined : live?.data ?? saved?.data
  const complete = live ? live.data.truncated === false : saved?.data?.reliability === 'complete'
  const at = live?.capturedAt ?? saved?.data?.collectedAt
  // The regular bridge sync sleeps while AXO is hidden. Keep only the open
  // report connected to document/grant invalidations across browser tab switches.
  // Never recover a lost port by reusing a snapshot keyed by a redacted URL.
  useEffect(() => {
    if (!allowed || !port || !data) return
    const sync = () => {
      if (!document.hidden) return
      try { post(port, { type: 'AXO_SYNC' }) } catch { /* useBridge invalidates the disconnected report. */ }
    }
    sync()
    const timer = window.setInterval(sync, 10000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [allowed, port, data])
  const report = useMemo(() => schema(data?.structured ?? []), [data?.structured])
  const timing = useOfferReport(data, report, complete, profile)
  const requiredOrigins = missingOrigins(page.access, url && failure?.access && new URL(failure.access).origin !== new URL(url).origin ? [failure.access] : [])
  const newer = live && records.some(r => r.method === 'rendered-dom' && r.attempt.at > live.capturedAt)
  const stale = newer || saved?.current === false
  // #94 I11: the renders are shared with Page Inspector; they belong to the current live capture only.
  const responsive = allowed && !stale && nativeApp && tabId !== undefined && supports(page.connection,'responsive') && live?.imageCapture
    ? shared : idle
  const social = useSocial(allowed ? data : undefined,page,!!live && !stale)
  const findings = data && allowed ? checkPage(data, complete, profile, purpose, rules, indexedText(saved?.data, stored?.indexed), report, timing.verified)
    .filter(f => f.title !== 'HTTP dostupnost odkazů').concat(timing.findings,renderFindings(responsive),social.findings) : []
  const summary = reportResult && allowed && address && data && at && !stale && !page.reading
    ? dashboardResult(findings,{url:address,at,source,profile,purpose,rules,partial:!complete}) : undefined
  useEffect(()=>{ if(summary) reportResult?.(summary) },[reportResult,JSON.stringify(summary)])
  if (background) return null
  const locate = (locator?: string) => !stale && nativeApp && tabId !== undefined && live && locator
    ? { tabId, url: live.data.url, locator } : undefined
  // #94 P3: the occurrence a finding refers to, in its context, with Ukázat when the live element can be located.
  function context(f: Finding): ReactNode {
    const item = f.item
    if (!data || !item) return null
    if (item.startsWith('heading:')) {
      const heading = data.headings[Number(item.slice(8))]
      if (!heading) return null
      const source = locate(live?.data.headingLocator)
      return <p>První výskyt · H{heading.level} · {heading.text ? '„' + heading.text + '“' : heading.textUnavailable ? 'text nedostupný' : 'prázdný nadpis'}
        {heading.global ? ' · globální prvek' : ' · obsah stránky'}{source && <> · <ShowOnPage live={source}
          target={headingTarget(data.headings, heading, source.locator)} label={'H' + heading.level + ' ' + heading.text} /></>}</p>
    }
    if (item.startsWith('issue:')) {
      const rows = linkRows(data).filter(r => r.issues.includes(item.slice(6) as never))
      const first = rows[0]
      if (!first) return null
      const source = locate(live?.data.linkLocator)
      const target = source && first.url && first.detail ? linkTarget(data.linkDetails, first.index, source.locator) : undefined
      return <p>Výskyty · {rows.length} · první · {first.detail?.anchor || 'bez textu'} · {first.display || 'cíl nedoložen'}
        {source && target && <> · <ShowOnPage live={source} target={target} label={first.detail?.anchor || first.display} /></>}</p>
    }
    if (item === 'control:unnamed' && data.controls) {
      const hits = data.controls.map(fromControl).filter(c => c.issues.length > 0)
      if (!hits.length) return null
      return <p>Výskyty · {hits.length} · první · {hits[0].type} · {hits[0].place}{hits[0].hidden ? ' · skryté' : ''}</p>
    }
    if (item.startsWith('filter:') && Array.isArray(data.images)) {
      type Image = PageMetadata['images'][number]
      const tests: Record<string, (i: Image) => boolean> = {
        noAlt: i => i.kind !== 'background' && i.alt === null,
        emptyAlt: i => i.kind !== 'background' && i.alt !== null && !i.alt.trim(),
        failed: i => !!i.failed, noSize: i => i.kind !== 'background' && (!i.width || !i.height), noSource: i => !i.url,
      }
      const test = tests[item.slice(7)]
      if (!test) return null
      const hits = data.images.filter(test)
      if (!hits.length) return null
      const hidden = hits.filter(i => i.visible === false).length
      if (hidden) return <p>Výskyty · {hits.length} · z toho skryté · {hidden} · unikátní obrázky · {new Set(hits.map(i => i.url)).size}</p>
      return <p>Výskyty · {hits.length} · unikátní obrázky · {new Set(hits.map(i => i.url)).size}</p>
    }
    return null
  }
  // #103 template A: the title band carries Preflight and its actions; one panel holds context, verdict and findings.
  return <Screen title="Preflight" description="Připravenost stránky k publikaci: verdikt a nálezy podle priority"
    actions={<>
      <button className="ui-button ui-button-primary" disabled={!address || !page.access.managed || page.reading || responsive.busy}
        onClick={() => { setSource('snapshot'); analyze() }}>{page.reading ? 'Probíhá kontrola…' : data ? 'Zkontrolovat znovu' : 'Spustit kontrolu'}</button>
      <a className="ui-button" href={'#/inspector' + (tabId === undefined ? '' : '?tab=' + tabId)}>Page Inspector</a>
    </>}>
    <div className="layout-single"><div className="panel space-y-4 text-sm [overflow-wrap:anywhere]">
    {/* #94 I1: the same page context as Page Inspector: page, evaluation settings and source. */}
    <PageContext title={allowed ? data?.title : undefined} address={address && address + (hasQuery ? ' · varianta URL' : '')}
      settings={<>
        {controls}
        {allowed && <label className="min-w-0">Zdroj <select className="ui-field max-w-full" value={source} disabled={responsive.busy} onChange={e => setSource(e.target.value)}>
          <option value="snapshot">Živá stránka · aktuální snímek DOM</option>
          {source !== 'snapshot' && !saved && <option value={source}>Evidence nedostupná</option>}
          {records.map(r => <option key={r.method} value={r.method}>{r.method === 'served-html' ? 'Uložené HTML ze serveru' : 'Uložený snímek DOM'}</option>)}</select></label>}
      </>}
      notice={<>
        {page.connection.label !== 'Connected' || !page.access.managed ? <p role="status">Vyžaduje AXO Data Bridge s přístupem na vyžádání · {page.connection.label}</p>
          : <AccessNotice key={JSON.stringify([tabId,url,failure?.access])} onGranted={analyze} access={page.access} origins={requiredOrigins}>Přesměrování vede na další web</AccessNotice>}
        {failure && <p role="alert">{failure.error}</p>}
      </>} />
    {allowed && <>
      {storageError && <p role="alert">Uloženou evidenci nelze načíst.</p>}
      {page.reading ? <p role="status">Načítání snímku…</p> : (!data || at === undefined)
        ? <p role="status">{outdated ? "Původní výsledek není dostupný." : "Pro tento zdroj chybí snímek."}  Spusťte kontrolu nebo vyberte uloženou evidenci.</p>
        : <>
          <p role="status">{data.url !== address && data.url + ' · '}{live ? 'Živá stránka · snímek DOM' : source === 'served-html' ? 'Uložené HTML ze serveru' : 'Uložený snímek DOM'}
            {' · '}kontrola {new Date(at).toLocaleString('cs')} · {complete ? 'úplný sběr' : 'částečný sběr'}
            {stale && <strong> · Zastaralá evidence, po snímku proběhl další pokus o sběr.</strong>}</p>
          <ProfileGrid key={JSON.stringify([source,at,live?.imageCapture])} {...{ findings, source, tabId, at, context }}>
            {{
              offers: <Offers data={data} timing={timing} affected />,
              Metadata: <Metadata data={data} complete={complete} evidence={live?.data.metaEvidence} />,
              Social: social.content,
              'Structured Data': <Structured blocks={data.structured} report={report} />,
              Headings: <Outline headings={data.headings} live={locate(live?.data.headingLocator)}
                complete={data.diagnostics?.incomplete ? !data.diagnostics.incomplete.includes('headings') : complete} />,
              Images: saved?.data?.method === 'served-html' ? <p>Uložené HTML obsahuje jen výběr ALT textů. Jednotlivé obrázky získáte analýzou DOM.</p> :
                <Images images={live?.data.images ?? storedImages(stored,saved)} live={!!live && !stale} access={page.access} />,
              Links: <Actions data={data} live={locate(live?.data.linkLocator)} />,
              responsive: <Responsive diagnostics={data.diagnostics} state={responsive} />,
            }}
          </ProfileGrid>
        </>}
    </>}
    </div></div>
  </Screen>
}

function storedImages(stored?: PageEvidence, saved?: PageEvidence['collections'][number]): PageMetadata['images'] {
  if (!stored || !saved?.data) return []
  if (saved.data.method === 'served-html') return []
  const rows = captureOccurrences(stored, saved, saved.data)
  if (!rows.occurrencesAvailable) return []
  // An asset's most recent rendition may be from another capture.
  const urls = new Map(stored.assets.filter(a => a.lastSeenAt === saved.data?.collectedAt).map(a => [a.id, a.url]))
  return rows.occurrences.map(o => ({ ...o, url: urls.get(o.assetId) ?? '' }))
}
