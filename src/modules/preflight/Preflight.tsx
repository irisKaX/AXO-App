import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { AccessNotice } from '../../components/AccessNotice'
import type { PageCaptureProps } from '../../components/PageCapture'
import { covers, missingOrigins } from '../../core/bridge/siteAccess'
import { captureOccurrences, readPage, type PageEvidence } from '../../core/collector/collector'
import { database, type StoredPage } from '../../core/data/database'
import { pageAddress } from '../../core/data/identity'
import { checkPage, indexedText, type Profile, type Purpose, type O2Rules } from './rules'

import { supports } from '../../core/bridge/capabilities'
import { nativeApp, post, type BridgePort, type PageMetadata } from '../../core/bridge/bridge'
import { useSocial } from './Preview'
import { Metadata } from './Metadata'
import { Images } from './Images'
import { Offers, useOfferReport } from './Offers'
import { schema } from './schema'
import { Structured } from './Structured'
import { Responsive, renderFindings, useResponsive } from './Responsive'
import { Outline } from './Outline'
import { Actions } from './Actions'
import { ProfileGrid } from './ProfileCard'
import { requestWebImage } from '../../core/bridge/webImageTransfer'

type Props = { port?: BridgePort; page: PageCaptureProps; url: string; hasQuery?: boolean; tabId?: number; analyze: () => void }

export function Preflight(props: Props) {
  const [profile, setProfile] = useState<Profile>('CMS Preview')
  const [purpose, setPurpose] = useState<Purpose>('unknown')
  const [enabled, enable] = useState(false)
  const [o2, configure] = useState({ avoid: '', required: '', urlPrefix: '' })
  const controls = (
    <div data-settings="" className="flex min-w-0 flex-wrap items-center gap-3">
      <label>Hodnotit jako <select className="ui-field max-w-full" value={profile} onChange={e => setProfile(e.target.value as Profile)}>
        <option value="CMS Preview">CMS náhled</option><option value="Live Web">Živý web</option></select></label>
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
  return <Report key={JSON.stringify([props.tabId, props.url, props.hasQuery])} {...props}
    profile={profile} purpose={purpose} rules={enabled ? o2 : undefined} controls={controls} />
}

function Report({ port, page, url, hasQuery, tabId, analyze, controls, profile, purpose, rules }: Props & {
  controls: ReactNode; profile: Profile; purpose: Purpose; rules?: O2Rules
}) {
  const [source, setSource] = useState('snapshot')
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
  const data = live?.data ?? saved?.data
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
  const requiredOrigins = missingOrigins(page.access, failure?.access ? [url, failure.access] : [url])
  const newer = live && records.some(r => r.method === 'rendered-dom' && r.attempt.at > live.capturedAt)
  const stale = newer || saved?.current === false
  const responsive = useResponsive(port, allowed && !stale && nativeApp && tabId !== undefined && supports(page.connection,'responsive')
    ? live?.imageCapture : undefined)
  const social = useSocial(allowed ? data : undefined,page,!!live && !stale)
  const capture = !stale && nativeApp && port ? live?.imageCapture : undefined
  // #86 F2: images of origins without access go through Data Bridge, like the gallery.
  const read = useMemo(() => capture && port ? (index: number, signal: AbortSignal) => requestWebImage(port, capture, index, 'file', signal) : undefined,
    [port, capture])
  const findings = data && allowed ? checkPage(data, complete, profile, purpose, rules, indexedText(saved?.data, stored?.indexed), report, timing.verified)
    .filter(f => f.title !== 'HTTP dostupnost odkazů').concat(timing.findings,renderFindings(responsive),social.findings) : []
  const locate = (locator?: string) => !stale && nativeApp && tabId !== undefined && live && locator
    ? { tabId, url: live.data.url, locator } : undefined
  return <section aria-label="Preflight" className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-semibold">Preflight</h1>
      <button className="ui-button ui-button-primary" disabled={!allowed || page.reading || responsive.busy}
        onClick={() => { setSource('snapshot'); analyze() }}>{page.reading ? 'Probíhá kontrola…' : data ? 'Zkontrolovat znovu' : 'Spustit kontrolu'}</button></header>
    {address ? <p>{address}{hasQuery && ' · varianta URL'}</p> : <p>Vyberte webovou kartu nebo adresu v horní URL liště.</p>}
    {page.connection.label !== 'Connected' || !page.access.managed ? <p role="status">Vyžaduje AXO Data Bridge s přístupem na vyžádání · {page.connection.label}</p>
      : <AccessNotice access={page.access} origins={requiredOrigins}>Pro kontrolu povolte přístup k webu</AccessNotice>}
    {failure && <p role="alert">{failure.error}</p>}
    <div className="widget flex flex-wrap items-center gap-3">
      {controls}
      {allowed && <label className="min-w-0">Zdroj <select className="ui-field max-w-full" value={source} disabled={responsive.busy} onChange={e => setSource(e.target.value)}>
        <option value="snapshot">Živá stránka · aktuální karta</option>
        {source !== 'snapshot' && !saved && <option value={source}>Uložený výsledek nedostupný</option>}
        {records.map(r => <option key={r.method} value={r.method}>{r.method === 'served-html' ? 'Uložené HTML ze serveru' : 'Uložený DOM'}</option>)}</select></label>}
    </div>
    {allowed && <>
      {storageError && <p role="alert">Uloženou evidenci nelze načíst.</p>}
      {page.reading ? <p role="status">Načítání snímku…</p> : (!data || at === undefined)
        ? <p role="status">Pro tento zdroj chybí snímek. Spusťte kontrolu nebo vyberte uloženou evidenci.</p>
        : <>
          <p role="status"><strong>{live ? 'Živá stránka' : source === 'served-html' ? 'Uložené HTML ze serveru' : 'Uložený DOM'}</strong>
            {data.url !== address && ' · ' + data.url}{' · kontrola '}{new Date(at).toLocaleString('cs')} · {complete ? 'úplný sběr' : 'částečný sběr'}
            {stale && <strong> · Zastaralá evidence, po snímku proběhl další pokus o sběr.</strong>}</p>
          <ProfileGrid key={JSON.stringify([source,at,live?.imageCapture])} {...{ findings, source, tabId, at }}>
            {{
              offers: <Offers data={data} timing={timing} />,
              Metadata: <Metadata data={data} complete={complete} evidence={live?.data.metaEvidence} findings={findings} />,
              Social: social.content(findings),
              'Structured Data': <Structured blocks={data.structured} report={report} />,
              Headings: <Outline headings={data.headings} live={locate(live?.data.headingLocator)} findings={findings}
                complete={data.diagnostics?.incomplete ? !data.diagnostics.incomplete.includes('headings') : complete} />,
              Images: saved?.data?.method === 'served-html' ? <p>Uložené HTML obsahuje jen výběr ALT textů. Jednotlivé obrázky získáte analýzou DOM.</p> :
                <Images images={live?.data.images ?? storedImages(stored,saved)} live={!!live && !stale} access={page.access} read={read} />,
              Links: <Actions data={data} live={locate(live?.data.linkLocator)} />,
              responsive: <Responsive diagnostics={data.diagnostics} state={responsive} findings={findings} />,
            }}
          </ProfileGrid>
        </>}
    </>}
  </section>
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
