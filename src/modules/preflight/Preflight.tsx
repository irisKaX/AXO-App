import { useEffect, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { AccessNotice } from '../../components/AccessNotice'
import type { PageCaptureProps } from '../../components/PageCapture'
import { covers, missingOrigins } from '../../core/bridge/siteAccess'
import { readPage, type PageEvidence } from '../../core/collector/collector'
import { database, type StoredPage } from '../../core/data/database'
import { pageAddress } from '../../core/data/identity'
import { checkPage, indexedText, statuses, type Profile, type Purpose, type O2Rules } from './rules'

type Props = { page: PageCaptureProps; url: string; hasQuery?: boolean; tabId?: number; analyze: () => void }

export function Preflight(props: Props) {
  const [profile, setProfile] = useState<Profile>('CMS Preview')
  const [purpose, setPurpose] = useState<Purpose>('unknown')
  const [enabled, enable] = useState(false)
  const [o2, configure] = useState({ avoid: '', required: '', urlPrefix: '' })
  const controls = (
    <div className="widget flex flex-wrap items-center gap-4">
      <label>Profil <select value={profile} onChange={e => setProfile(e.target.value as Profile)}><option>CMS Preview</option><option>Live Web</option></select></label>
      {profile === 'Live Web' && <label>Účel stránky <select value={purpose} onChange={e => setPurpose(e.target.value as Purpose)}>
        <option value="unknown">Neurčený</option><option value="indexed">Má být indexována</option><option value="private">Nemá být indexována</option></select></label>}
      <label><input type="checkbox" checked={enabled} onChange={e => enable(e.target.checked)} /> O2 Rules</label>
      {enabled && <fieldset className="grid w-full gap-2"><legend>Vlastní pravidla pro tuto kontrolu</legend>
        <p>Texty se hledají v title, description a nadpisech. U uloženého HTML se zahrne také indexovaný text ze stejného sběru. Každý výraz zadejte na samostatný řádek.</p>
        <label>Nevhodné výrazy <textarea className="border" value={o2.avoid} onChange={e => configure({...o2, avoid:e.target.value})} /></label>
        <label>Povinné texty <textarea className="border" value={o2.required} onChange={e => configure({...o2, required:e.target.value})} /></label>
        <label>Očekávaný prefix URL <input className="border" value={o2.urlPrefix} onChange={e => configure({...o2, urlPrefix:e.target.value})} /></label>
      </fieldset>}
    </div>
  )
  return <Report key={JSON.stringify([props.tabId, props.url, props.hasQuery])} {...props}
    profile={profile} purpose={purpose} rules={enabled ? o2 : undefined} controls={controls} />
}

function Report({ page, url, hasQuery, tabId, analyze, controls, profile, purpose, rules }: Props & {
  controls: ReactNode; profile: Profile; purpose: Purpose; rules?: O2Rules
}) {
  const [filter, setFilter] = useState('Vše')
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
  const findings = data && allowed ? checkPage(data, complete, profile, purpose, rules, indexedText(saved?.data, stored?.indexed)) : []
  const requiredOrigins = missingOrigins(page.access, failure?.access ? [url, failure.access] : [url])
  const newer = live && records.some(r => r.method === 'rendered-dom' && r.attempt.at > live.capturedAt)
  return <section aria-label="Preflight" className="space-y-4">
    <header className="flex items-center gap-4"><h1 className="text-xl font-semibold">Preflight</h1>
      <button className="nav-item border disabled:opacity-50" disabled={!allowed || page.reading}
        onClick={() => { setSource('snapshot'); analyze() }}>{page.reading ? 'Probíhá kontrola…' : data ? 'Zkontrolovat znovu' : 'Spustit kontrolu'}</button></header>
    {address ? <p>{address}{hasQuery && ' · varianta URL'}{tabId !== undefined && ' · karta ' + tabId}</p> : <p>Vyberte webovou kartu nebo adresu v horní URL liště.</p>}
    {page.connection.label !== 'Connected' || !page.access.managed ? <p role="status">Vyžaduje AXO Data Bridge s přístupem na vyžádání · {page.connection.label}</p>
      : <AccessNotice access={page.access} origins={requiredOrigins}>Pro kontrolu povolte přístup k webu</AccessNotice>}
    {failure && <p role="alert">{failure.error}</p>}
    {controls}
    {allowed && <>
      <label>Zdroj <select value={source} onChange={e => setSource(e.target.value)}>
        <option value="snapshot">Snímek z vybrané stránky · DOM</option>
        {records.map(r => <option key={r.method} value={r.method}>Uložená evidence · {r.method === 'served-html' ? 'HTML' : 'DOM'}</option>)}</select></label>
      {storageError && <p role="alert">Uloženou evidenci nelze načíst.</p>}
      {(!data || at === undefined) ? <p role="status">Pro tento zdroj chybí snímek. Spusťte kontrolu nebo vyberte uloženou evidenci.</p>
        : <><p className="break-all">{data.url} · {new Date(at).toLocaleString()} · {complete ? 'úplný sběr' : 'částečný sběr'}
        {(newer || saved?.current === false) && ' · po snímku proběhl další pokus o sběr'}</p>
        <div className="flex flex-wrap gap-4" aria-label="Souhrn kontrol">{statuses.map(s => <span key={s}>{s} · {findings.filter(f => f.status === s).length}</span>)}</div>
        <label>Výsledek <select value={filter} onChange={e => setFilter(e.target.value)}>{['Vše', ...statuses].map(s => <option key={s}>{s}</option>)}</select></label>
        {filter !== 'Vše' && !findings.some(f => f.status === filter) && <p>Žádná kontrola s tímto výsledkem.</p>}
        {[...new Set(findings.map(f => f.category))].map(group => {
          const rows = findings.filter(f => f.category === group && (filter === 'Vše' || filter === f.status))
          return rows.length > 0 && <details className="widget" key={group}><summary className="cursor-pointer font-semibold">{group} · {rows.length}</summary>
            <ul className="space-y-3">{rows.map((f,i) => <li className="break-words" key={i}><strong>{f.title} · {f.status}</strong>
              <p>{f.evidence}</p><p>{f.reason}</p><p>{f.advice}</p>
              {f.section && <a className="underline" href={'#/inspector?' + new URLSearchParams({
                ...(tabId === undefined ? {} : {tab:String(tabId)}), detail:f.section, ...(saved ? {source:saved.method} : {}),
              })}>Page Inspector · {f.section}</a>}</li>)}</ul></details>
        })}</>}
    </>}
  </section>
}
