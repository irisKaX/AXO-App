import { collectionState, stateLabel, covered } from '../../core/collector/coverage'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { AccessNotice } from '../../components/AccessNotice'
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
import { OutcomeChip, PeriodNotice, ProfileGrid, areaNotes, sections, verdict, type Section } from './ProfileCard'
import { Braces, Check, FileSearch, Heading1, Image as ImageIcon, Link2, MonitorSmartphone, Play, RotateCw, Share2, ShieldCheck, Tag } from 'lucide-react'

import { dashboardResult, type DashboardResult } from './dashboardResult'

type Props = { background?: boolean; restored?: DashboardResult; reportResult?: (result: DashboardResult) => void
  port?: BridgePort; page: PageCaptureProps; url: string; hasQuery?: boolean; tabId?: number; analyze: () => void
  responsive: RenderState; tab?: BrowserTab }

type Scope = 'all' | 'custom'
const areaIcons: Record<Section, typeof Tag> = { Metadata: FileSearch, Headings: Heading1, Links: Link2, Images: ImageIcon, offers: Tag,
  'Structured Data': Braces, Social: Share2, responsive: MonitorSmartphone }

/** One segmented choice of the Stitch setup bar. */
function Choice<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: Record<T, string>; onChange: (value: T) => void; disabled?: boolean }) {
  return <span className="flex items-center gap-2 text-xs text-muted-foreground"><span>{label}:</span>
    <span role="group" aria-label={label} className="segmented">{(Object.keys(options) as T[]).map(key =>
      <button key={key} type="button" aria-pressed={value === key} disabled={disabled} onClick={() => onChange(key)}>{options[key]}</button>)}</span></span>
}

export function Preflight(props: Props) {
  const [initial] = useState(props.restored)
  const [profile, setProfile] = useState<Profile>(initial?.profile ?? 'CMS Preview')
  const [purpose, setPurpose] = useState<Purpose>(initial?.purpose ?? 'unknown')
  const [enabled, enable] = useState(!!initial?.rules)
  const [o2, configure] = useState(initial?.rules ?? { avoid: '', required: '', urlPrefix: '' })
  const [scope, setScope] = useState<Scope>(initial?.areas ? 'custom' : 'all')
  const [areas, setAreas] = useState<Set<Section>>(() => new Set(initial?.areas ?? Object.keys(sections) as Section[]))
  // #94 Preflight 01: the evaluation settings in one bar; the same values stay with the result and its repetition.
  const controls = (
    <div data-settings="" data-profile={profile} data-purpose={purpose} className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
      <Choice label="Prostředí" value={profile} options={{ 'CMS Preview': 'CMS náhled', 'Live Web': 'Živý web' }} onChange={setProfile} />
      {profile === 'Live Web' && <Choice label="Očekávaná indexace" value={purpose} options={{ unknown: 'Neurčeno', indexed: 'Ano', private: 'Ne' }} onChange={setPurpose} />}
      <label className="switch text-xs font-medium"><input type="checkbox" role="switch" checked={enabled} onChange={e => enable(e.target.checked)} aria-describedby="o2-rules-note" /><span aria-hidden />O₂ pravidla</label>
      {/* #94 Iris: the switch adds only the custom rules below; rules that follow from the o2.cz domain always apply. */}
      <p id="o2-rules-note" className="w-full text-xs text-muted-foreground" data-o2-note="">Přepínač přidá vlastní pravidla pro tuto kontrolu: nevhodné výrazy, povinné texty a očekávaný prefix URL.
        Na webu o2.cz se i při vypnutém přepínači vždy hodnotí formát Meta Title O2 a platnost nabídek v pražském čase.</p>
      {enabled && <fieldset className="grid w-full gap-2 text-sm sm:grid-cols-3"><legend className="mb-1 text-xs text-muted-foreground">Vlastní pravidla pro tuto kontrolu · texty se hledají v title, description a nadpisech (u uloženého HTML i v indexovaném textu). Každý výraz na samostatný řádek.</legend>
        <label className="grid gap-1 text-xs">Nevhodné výrazy <textarea className="ui-field block w-full" rows={2} value={o2.avoid} onChange={e => configure({...o2, avoid:e.target.value})} /></label>
        <label className="grid gap-1 text-xs">Povinné texty <textarea className="ui-field block w-full" rows={2} value={o2.required} onChange={e => configure({...o2, required:e.target.value})} /></label>
        <label className="grid gap-1 text-xs">Očekávaný prefix URL <input className="ui-field block w-full" value={o2.urlPrefix} onChange={e => configure({...o2, urlPrefix:e.target.value})} /></label>
      </fieldset>}
    </div>
  )
  return <Report key={JSON.stringify([props.tabId, props.url, props.hasQuery])} {...props} restored={initial}
    profile={profile} purpose={purpose} rules={enabled ? o2 : undefined} controls={controls}
    scope={scope} setScope={setScope} areas={areas} setAreas={setAreas} />
}

function Report({ restored, reportResult, background, port, page, url, hasQuery, tabId, analyze, controls, profile, purpose, rules, responsive: shared, scope, setScope, areas, setAreas }: Props & {
  controls: ReactNode; profile: Profile; purpose: Purpose; rules?: O2Rules
  scope: Scope; setScope: (scope: Scope) => void; areas: Set<Section>; setAreas: (areas: Set<Section>) => void
}) {
  const [source, chooseSource] = useState(restored?.source ?? 'snapshot')
  const [revision, pin] = useState(restored?.at)
  function setSource(next: string) { pin(undefined); chooseSource(next) }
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
  const at = live?.capturedAt ?? saved?.data?.collectedAt
  const outdated = revision !== undefined && at !== revision
  const data = outdated ? undefined : live?.data ?? saved?.data
  const sampleState = collectionState(data)
  const complete = sampleState === 'complete'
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
  const reference = revision !== undefined && source !== 'snapshot' ? restored?.evaluatedAt : undefined
  const timing = useOfferReport(data, report, complete, profile, reference)
  const requiredOrigins = missingOrigins(page.access, url && failure?.access && new URL(failure.access).origin !== new URL(url).origin ? [failure.access] : [])
  const newer = live && records.some(r => r.method === 'rendered-dom' && r.attempt.at > live.capturedAt)
  const stale = newer || saved?.current === false
  // #94 I11: the renders are shared with Page Inspector; they belong to the current live capture only.
  const responsive = allowed && !stale && nativeApp && tabId !== undefined && supports(page.connection,'responsive') && live?.imageCapture
    ? shared : idle
  const social = useSocial(allowed ? data : undefined,page,!!live && !stale)
  const findings = data && allowed ? checkPage(data, complete, profile, purpose, rules, indexedText(saved?.data, stored?.indexed), report, timing)
    .filter(f => f.title !== 'HTTP dostupnost odkazů').concat(timing.findings,renderFindings(responsive),social.findings) : []
  // #94 Preflight 02: a custom selection evaluates only its areas; the rest is not run.
  const limited = scope === 'custom' && areas.size < Object.keys(sections).length
  const selected = scope === 'all' ? findings : findings.filter(f => areas.has(f.section ?? 'Metadata'))
  // The Dashboard restores only this capture and its actual scope, including a partial check.
  const [choosing, setChoosing] = useState(false)
  const resultCard = !choosing && reportResult && allowed && address && data && at && !stale && !page.reading && (scope === 'all' || areas.size > 0)
    ? dashboardResult(selected, { url: address, at, source, profile, purpose, rules, partial: !complete, coverage: stateLabel[sampleState],
        ...(scope === 'all' || areas.has('offers') ? { evaluatedAt:timing.now, changeAt:timing.changeAt } : {}),
        areas: limited ? [...areas] : undefined }) : undefined
  useEffect(() => { if (resultCard) reportResult?.(resultCard) }, [reportResult, JSON.stringify(resultCard)])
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
  const all = Object.keys(sections) as Section[]
  const custom = scope === 'custom'
  const runCount = custom ? areas.size : all.length
  const run = () => { setChoosing(false); setSource('snapshot'); analyze() }
  const results = !choosing && allowed && !page.reading && (!custom || areas.size > 0) && !!data && at !== undefined
  const summary = results ? verdict(selected) : undefined
  const state = !allowed ? 'Nedostupné' : page.reading ? 'Probíhá kontrola' : !results ? (custom ? `Vlastní výběr · ${areas.size} z ${all.length}` : 'Před kontrolou')
    : summary!.state === 'Chyba' ? 'Výsledky s chybou' : summary!.state === 'Varování' ? 'Výsledky s varováním' : summary!.state === 'Neověřeno' ? 'Výsledky k ověření' : 'Úspěšná kontrola'
  const runLabel = page.reading ? 'Probíhá kontrola…' : results ? 'Zkontrolovat znovu' : custom ? `Spustit výběr (${areas.size})` : 'Spustit kontrolu'
  const settingsLine = (custom ? `Vlastní výběr · ${areas.size} z ${all.length}` : 'Kompletní rozsah') + ' · ' + (profile === 'Live Web' ? 'Živý web' : 'CMS náhled')
    + (rules ? ' · O₂ pravidla' : '')
  const sourceLabel = live ? 'Aktuální stránka' : source === 'served-html' ? 'Uložené HTML ze serveru' : 'Uložený snímek DOM'
  const toggle = (section: Section) => { const next = new Set(areas); if (next.has(section)) next.delete(section); else next.add(section); setChoosing(true); setAreas(next) }
  // #94 Iris: the source is an advanced choice; the current page is the default.
  const sourceChoice = allowed && <span className="flex items-center gap-2 text-xs text-muted-foreground">Zdroj:
    <select className="ui-field ui-select" aria-label="Zdroj" value={source} disabled={responsive.busy} onChange={e => setSource(e.target.value)}>
      <option value="snapshot">Aktuální stránka</option>
      {source !== 'snapshot' && !saved && <option value={source}>Evidence nedostupná</option>}
      {records.map(r => <option key={r.method} value={r.method}>{r.method === 'served-html' ? 'Uložené HTML ze serveru' : 'Uložený snímek DOM'}</option>)}</select></span>
  // #94 Preflight 01/02: scope, environment, expected indexing, O₂ rules and source in one bar.
  const setup = <div className="preflight-setup">
    <span className="flex items-center gap-3"><b className="font-semibold">Rozsah kontroly</b>
      <span role="group" aria-label="Rozsah kontroly" className="segmented">
        <button type="button" aria-pressed={!custom} onClick={() => setScope('all')}>Kompletní kontrola</button>
        <button type="button" aria-pressed={custom} onClick={() => { setScope('custom'); setChoosing(true) }}>Vlastní výběr</button></span></span>
    {controls}
    {sourceChoice && <details className="w-full text-xs" data-advanced="" open={source !== 'snapshot' || undefined}>
      <summary className="cursor-pointer text-muted-foreground">Pokročilé nastavení · zdroj {source === 'snapshot' ? 'aktuální stránka' : sourceLabel.toLocaleLowerCase('cs')}</summary>
      <div className="pt-2">{sourceChoice}</div></details>}
  </div>
  const areaPicker = <>
      {/* #94 Preflight 01/02: the areas of the check; in a custom selection they are chosen here. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {custom && <span className="text-xs">Vybráno {areas.size} z {all.length} oblastí</span>}
        {custom && <button type="button" className="ui-button ui-button-sm" onClick={() => { setChoosing(true); setAreas(new Set(areas.size === all.length ? [] : all)) }}>{areas.size === all.length ? 'Zrušit výběr' : 'Vybrat vše'}</button>}
      </div>
      <div className="area-grid" role={custom ? 'group' : undefined} aria-label={custom ? 'Oblasti kontroly' : undefined}>
        {all.map(section => { const Icon = areaIcons[section], on = areas.has(section)
          const body = <><span className="flex items-start justify-between gap-2"><span className="area-icon"><Icon className="size-4" aria-hidden /></span>
            {custom ? <span className={'area-check' + (on ? ' area-check-on' : '')} aria-hidden>{on && <Check className="size-3.5" />}</span>
              : <span className="text-xs text-muted-foreground">{section === 'responsive' ? 'Samostatně' : 'Připraveno'}</span>}</span>
            <span className="block font-semibold">{sections[section]}</span><span className="block text-xs text-muted-foreground">{areaNotes[section]}</span></>
          return custom ? <button key={section} type="button" className="area-card" aria-pressed={on} onClick={() => toggle(section)}>{body}</button>
            : <div key={section} className="area-card">{body}</div> })}
      </div>
  </>
  // #94 Iris: no technical line under the title; the verdict and the result's own context say what it belongs to.
  return <Screen title="Preflight" data-preflight-state={state}
    actions={<>
      <button className="ui-button ui-button-primary" disabled={!address || !page.access.managed || page.connection.label !== 'Connected' || page.reading || responsive.busy || (custom && !areas.size)}
        onClick={run}>{results || page.reading ? <RotateCw className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}{runLabel}</button>
      <a className="ui-button underline-offset-2 hover:underline" href={'#/inspector' + (tabId === undefined ? '' : '?tab=' + tabId)}>Page Inspector</a>
    </>}>
    <div className="layout-single"><div className="panel preflight-panel space-y-4 text-sm [overflow-wrap:anywhere]">
    {(page.connection.label !== 'Connected' || !page.access.managed) ? <p role="status">Vyžaduje AXO Data Bridge s přístupem na vyžádání · {page.connection.label}</p>
      : <AccessNotice key={JSON.stringify([tabId,url,failure?.access])} onGranted={analyze} access={page.access} origins={requiredOrigins}>Přesměrování vede na další web</AccessNotice>}
    {failure && <p role="alert">{failure.error}</p>}
    {storageError && <p role="alert">Uloženou evidenci nelze načíst.</p>}
    {page.reading ? <section aria-label="Průběh kontroly" className="space-y-3" data-progress="">
      <p className="flex items-center justify-between gap-3"><b className="font-semibold">Kontroluji stránku ({settingsLine})</b>
        <span className="font-mono text-xs text-muted-foreground">Sběr stránky</span></p>
      <div className="progress-track" role="progressbar" aria-label="Průběh kontroly" aria-busy="true"><span className="progress-indeterminate" /></div>
      <ul className="divide-y divide-border">{all.filter(a => !custom || areas.has(a)).map(section => { const Icon = areaIcons[section]
        return <li key={section} className="flex items-center gap-3 py-3"><Icon className="size-4" aria-hidden /><span className="font-medium">{sections[section]}</span>
          <span className="ms-auto"><OutcomeChip value={section === 'responsive' ? 'Samostatně' : 'Probíhá'} /></span></li> })}</ul>
      <p className="text-xs text-muted-foreground">Oblasti se vyhodnotí najednou z jednoho sběru stránky. Responzivní náhledy se snímají samostatně po kontrole.</p>
    </section> : !results ? <>
      {/* #94 Iris 18. 12.: one clear start: what the check answers, how long it takes, and the action. */}
      <section className="start-hero" aria-label="Spuštění kontroly">
        <span className="verdict-icon" aria-hidden><ShieldCheck className="size-6" /></span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="verdict-title">Zkontrolujte stránku před publikací</h2>
          <p>{custom ? `Dílčí kontrola vyhodnotí jen vybrané oblasti (${areas.size} z ${all.length}). Nevybrané se nespouštějí.`
            : `Preflight projde ${all.length} oblastí ${rules ? 's aktivními O₂ pravidly ' : ''}a řekne, zda můžete publikovat, čím začít a co opravit. Trvá to několik sekund.`}</p>
          {allowed && <p role="status" className="text-xs text-muted-foreground">{outdated ? 'Původní výsledek není dostupný. Spusťte kontrolu znovu.' : !data || at === undefined ? 'Pro tento zdroj chybí snímek. Spusťte kontrolu nebo vyberte uloženou evidenci.' : ''}</p>}
        </div>
        <button type="button" className="ui-button ui-button-primary" disabled={!address || !page.access.managed || page.connection.label !== 'Connected' || responsive.busy || (custom && !areas.size)} onClick={run}><Play className="size-4" aria-hidden />{runLabel}</button>
      </section>
      {setup}
      {areaPicker}
    </> : <>
      {stale && <p role="status" className="text-xs font-medium">Zastaralá evidence, po snímku proběhl další pokus o sběr.</p>}
      {!complete && <p role="status" className="text-xs">{stateLabel[sampleState]} · rozsah je uveden u dotčených kontrol.</p>}
      <ProfileGrid key={JSON.stringify([source,at,live?.imageCapture])} findings={selected} source={source} tabId={tabId} at={at!} context={context}
        meta={<>{(!live || stale || data!.url !== address) && data!.url + ' · '}{sourceLabel} · {new Date(at!).toLocaleString('cs')} · {profile === 'Live Web' ? 'Živý web' : 'CMS náhled'}{rules ? ' · O₂ pravidla' : ''} · {stateLabel[sampleState].toLocaleLowerCase('cs')}
          {reference !== undefined && (!limited || areas.has('offers')) && <> · ceny k {new Date(reference).toLocaleString('cs')}<PeriodNotice at={timing.changeAt} /></>}</>}
        selectedAreas={limited ? areas : undefined}
        scopeNote={limited ? `Dílčí kontrola · ${areas.size} z ${all.length} oblastí` : undefined}
        settings={<details className="settings-panel open:w-full"><summary className="cursor-pointer py-1.5 text-xs text-muted-foreground">Upravit nastavení kontroly</summary>
          <div className="space-y-3 pt-3">{setup}{custom && areaPicker}</div></details>}
        onRun={run}>
        {{
          offers: <Offers data={data!} timing={timing} affected />,
          Metadata: <Metadata data={data!} evidence={live?.data.metaEvidence} />,
          Social: social.content,
          'Structured Data': <Structured blocks={data!.structured} report={report} />,
          Headings: <Outline headings={data!.headings} live={locate(live?.data.headingLocator)}
            complete={covered(data!.diagnostics,'headings')} />,
          Images: saved?.data?.method === 'served-html' ? <p>Uložené HTML obsahuje jen výběr ALT textů. Jednotlivé obrázky získáte analýzou DOM.</p> :
            <Images images={live?.data.images ?? storedImages(stored,saved)} live={!!live && !stale} access={page.access} />,
          Links: <Actions data={data!} live={locate(live?.data.linkLocator)} />,
          responsive: custom && !areas.has('responsive') ? null : <Responsive diagnostics={data!.diagnostics} state={responsive} />,
        }}
      </ProfileGrid>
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
