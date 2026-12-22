import { Screen } from '../../components/shell/Screen'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { BridgePort, BridgeStatus } from '../../core/bridge/bridge'
import { supports } from '../../core/bridge/capabilities'
import { missingOrigins, type SiteAccess } from '../../core/bridge/siteAccess'
import { AccessNotice } from '../../components/AccessNotice'
import { o2 } from '../../core/domains/o2'
import { cancelSiteFetch, FetchError, requestSitePage } from '../../core/bridge/sitePages'
import { collectServed, recordFailure } from '../../core/collector/collector'
import { actionLabels, attemptText, blocked as blockedUrl, eligible, indexCounts, pageFreshness, type CollectAction } from '../../core/collector/freshness'
import {
  clearPages, eligibleUrl, loadPages, loadState, readSitemaps, resultsCsv, saveState,
  savePages, scopeLabels, search, type Hit, type Scope, type SearchIndex, type SearchOptions, type SearchReport, type SearchState, type StoredPage,
} from './siteSearch'

const action = 'ui-button'
const field = 'ui-field min-w-0'
const box = 'widget min-w-0 space-y-3'
const pageSize = 50
const defaultOptions: SearchOptions = {
  query: '', wholeWord: false, caseSensitive: false, diacritics: false, urlPart: '', scopes: ['text'],
}

const o2Site = `https://${o2.hosts[0]}/`

function bridgeSupports(connection: BridgeStatus) {
  return supports(connection, 'site-fetch')
}

function formatTime(value?: number) {
  return value ? new Date(value).toLocaleString('cs-CZ') : '–'
}

function Snippets({ hits }: { hits: Hit[] }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {hits.map((hit, index) => (
        <li key={index}>
          <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{hit.location}</span>
          <span className="[overflow-wrap:anywhere]">{hit.before}<mark className="rounded-sm bg-primary px-0.5 text-primary-foreground">{hit.match}</mark>{hit.after}</span>
        </li>
      ))}
    </ul>
  )
}

type Progress = { label: string; done: number; total: number; ok: number; failed: number }

export function Search({ hidden, port, connection, access, dashboardSearch, onIndexChange }: {
  hidden: boolean
  port?: BridgePort
  connection: BridgeStatus
  access: SiteAccess
  dashboardSearch?: { query: string }
  onIndexChange: (index: SearchIndex) => void
}) {
  const [pages, setPages] = useState<StoredPage[]>([])
  const [state, setState] = useState<SearchState>({})
  const [indexStatus, setIndexStatus] = useState<SearchIndex['status']>('loading')
  const loaded = indexStatus !== 'loading'
  const [progress, setProgress] = useState<Progress>()
  const [omitted, setOmitted] = useState(0)
  const [notice, setNotice] = useState('')
  const [custom, setCustom] = useState('')
  const [options, setOptions] = useState(defaultOptions)
  const appliedSearch = useRef<typeof dashboardSearch>(undefined)
  const [report, setReport] = useState<{ options: SearchOptions; result: SearchReport }>()
  const [shown, setShown] = useState(pageSize)
  const [copied, setCopied] = useState('')
  const controller = useRef<AbortController | undefined>(undefined)
  const accessStop = useRef<(message: string) => void>(() => {})
  const pagesRef = useRef(pages)
  pagesRef.current = pages

  useEffect(() => {
    void Promise.all([loadPages(setOmitted), loadState()]).then(([stored, saved]) => {
      setPages(stored.sort((left, right) => left.url.localeCompare(right.url)))
      setState(saved)
      setIndexStatus('available')
    }, () => {
      setNotice('Lokální úložiště IndexedDB není dostupné.')
      setIndexStatus('unavailable')
    })
  }, [])

  // Data Bridge reads www.o2.cz itself, so collecting needs access to the site.
  const blocked = missingOrigins(access, [o2Site])
  const ready = Boolean(port) && bridgeSupports(connection) && blocked.length === 0
  const running = Boolean(progress)
  // Access removed during a collection stops it; Data Bridge does not deliver pages read after that.
  const lostAccess = blocked.length > 0
  useEffect(() => {
    if (!lostAccess || !running || !controller.current || controller.current.signal.aborted) return
    accessStop.current('Sběr zastaven: AXO už nemá přístup k webu www.o2.cz.')
    controller.current.abort()
  }, [lostAccess, running])
  // P0.3: each URL once, by the state of its data (src/core/collector/freshness.ts).
  const counts = indexCounts(pages)
  const usable = counts.current + counts.stale
  // Only what can be collected now: without access (or bridge) no action offers any URL.
  const offered = (action: CollectAction) => ready ? pages.filter(page => eligible(page, action)).length : 0
  const fetchedTimes = pages.map(({ fetchedAt }) => fetchedAt).filter((value): value is number => Boolean(value))

  useEffect(() => {
    onIndexChange(indexStatus === 'available' ? { status: indexStatus, indexed: usable, total: pages.length } : { status: indexStatus })
  }, [indexStatus, usable, pages.length, onIndexChange])

  useEffect(() => {
    if (!loaded || !dashboardSearch || dashboardSearch === appliedSearch.current) return
    appliedSearch.current = dashboardSearch
    const nextOptions = { ...defaultOptions, query: dashboardSearch.query }
    setOptions(nextOptions)
    setShown(pageSize)
    setReport({ options: nextOptions, result: search(pages, nextOptions) })
  }, [dashboardSearch, loaded, pages])

  // The shown result and its CSV always describe the stored data: after a collection (or any other change of the
  // index) the last submitted query is evaluated again, so states, attempts and hits never stay from before.
  useEffect(() => {
    setReport(current => current && { options: current.options, result: search(pages, current.options) })
  }, [pages])

  function merge(urls: string[], origin: StoredPage['origin']) {
    const known = new Map(pagesRef.current.map((page) => [page.url, page]))
    const added: StoredPage[] = []
    for (const url of urls) {
      if (!known.has(url)) {
        const page: StoredPage = { url, status: 'pending', origin }
        known.set(url, page)
        added.push(page)
      }
    }
    setPages(Array.from(known.values()).sort((left, right) => left.url.localeCompare(right.url)))
    return added
  }

  async function loadSitemaps() {
    if (!port || running) return
    const signal = (controller.current = new AbortController()).signal
    setNotice('')
    setProgress({ label: 'Čtu robots.txt a sitemapy', done: 0, total: 0, ok: 0, failed: 0 })
    try {
      const result = await readSitemaps(port, signal, (read) => setProgress({ label: 'Čtu sitemapy', done: read, total: 0, ok: 0, failed: 0 }))
      const added = merge(result.urls, 'sitemap')
      await savePages(added)
      const next = { ...state, sitemapsReadAt: Date.now(), sitemaps: result.sitemaps }
      await saveState(next)
      setState(next)
      setNotice(`Sitemapy: ${result.sitemaps.length} souborů, ${result.urls.length} URL, ${added.length} nových.` +
        (result.failed.length ? ` Nepodařilo se načíst: ${result.failed.join(', ')}.` : ''))
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Sitemapy se nepodařilo načíst.')
    } finally {
      setProgress(undefined)
    }
  }

  async function addCustom(event: FormEvent) {
    event.preventDefault()
    const values = custom.split(/[\s,]+/).filter(Boolean)
    const eligible = Array.from(new Set(values.map(eligibleUrl).filter((value): value is string => Boolean(value))))
    const added = merge(eligible, 'custom')
    await savePages(added)
    setCustom('')
    setNotice(`Přidáno ${added.length} URL.` + (eligible.length > added.length ? ` ${eligible.length - added.length} už v seznamu bylo.` : '') + (values.length > eligible.length
      ? ` ${values.length - eligible.length} adres bylo vynecháno (jen veřejné stránky https://www.o2.cz, z parametrů pouze číselné stránkování page).` : ''))
  }

  async function collect(mode: CollectAction) {
    if (!port || running) return
    // D2: each action takes only its eligible URLs; blocked URLs are respected. Own URL lists come first.
    const queue = pagesRef.current.filter((page) => eligible(page, mode))
      .sort((left, right) => Number(left.origin === 'sitemap') - Number(right.origin === 'sitemap')).map(({ url }) => url)
    if (!queue.length) return
    const signal = (controller.current = new AbortController()).signal
    const current = { label: actionLabels[mode], done: 0, total: queue.length, ok: 0, failed: 0 }
    setNotice('')
    setProgress({ ...current })
    let batch: StoredPage[] = []
    let stopMessage = ''
    accessStop.current = (message) => { stopMessage = message }

    // Pages are stored one by one by the AXO Collector; the list on screen is updated in batches.
    const flush = async () => {
      if (!batch.length) return
      const updates = new Map(batch.map((page) => [page.url, page]))
      batch = []
      setPages((all) => all.map((page) => updates.get(page.url) ?? page))
    }

    const worker = async () => {
      while (queue.length && !signal.aborted) {
        const url = queue.shift()!
        const previous = pagesRef.current.find((page) => page.url === url)
        const origin = previous?.origin ?? 'custom'
        let outcome: Parameters<typeof collectServed>[2]
        try {
          outcome = { page: await requestSitePage(port, url, signal) }
        } catch (error) {
          if (error instanceof FetchError && error.kind === 'stopped') {
            // Stopped because access was lost: the page was not read again, so its evidence is not current.
            // A manual stop is no failed read and records nothing.
            const row = stopMessage ? await recordFailure(url, 'served-html', stopMessage).catch(() => undefined) : undefined
            if (row) batch.push(row)
            return
          }
          const message = error instanceof Error ? error.message : 'Stránku se nepodařilo načíst.'
          if (message.startsWith('robots.txt') || error instanceof FetchError && error.kind === 'access') {
            stopMessage = message
            controller.current?.abort()
            // Content read before stays, but its evidence is no longer current; a page never read gets no record.
            const row = await recordFailure(url, 'served-html', message).catch(() => undefined)
            if (row) batch.push(row)
            return
          }
          outcome = { error: message, status: error instanceof FetchError && error.kind === 'blocked' ? 'blocked' : 'error',
            httpStatus: error instanceof FetchError ? error.status : undefined }
        }
        const page = await collectServed(url, origin, outcome)
        current.done++
        // A failed fetch keeps earlier content in the index (older data), so success is read from the outcome.
        if ('page' in outcome && /html/.test(outcome.page.contentType)) current.ok++
        else current.failed++
        batch.push(page)
        if (batch.length >= 10) await flush()
        setProgress({ ...current })
      }
    }

    try {
      await Promise.all([worker(), worker()])
    } finally {
      await flush()
      const next = { ...state, updatedAt: Date.now() }
      await saveState(next)
      setState(next)
      setProgress(undefined)
      setNotice(stopMessage || (signal.aborted
        ? `Sběr zastaven po ${current.done} z ${current.total} stránek.`
        : `Hotovo: ${current.ok} načteno, ${current.failed} nedostupných.`))
    }
  }

  function stop() {
    controller.current?.abort()
    cancelSiteFetch(port)
  }

  async function clear() {
    if (running || !window.confirm('Smazat všechna uložená URL a obsah z tohoto prohlížeče?')) return
    await clearPages()
    setOmitted(0)
    setPages([])
    setState({})
    setReport(undefined)
    setNotice('Uložená data byla smazána.')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setShown(pageSize)
    setReport({ options, result: search(pages, options) })
  }

  function exportCsv() {
    if (!report) return
    const url = URL.createObjectURL(new Blob([resultsCsv(report.result, report.options)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `axo-hledani-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function copy(url: string) {
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(url)
      window.setTimeout(() => setCopied((value) => value === url ? '' : value), 1500)
    })
  }

  const setOption = <K extends keyof SearchOptions>(key: K, value: SearchOptions[K]) => setOptions((current) => ({ ...current, [key]: value }))
  const toggleScope = (scope: Scope) => setOption('scopes', options.scopes.includes(scope)
    ? options.scopes.filter((item) => item !== scope) : [...options.scopes, scope])
  const result = report?.result
  const incomplete = result && (result.skipped > 0 || !state.sitemapsReadAt)

  return (
    <Screen hidden={hidden} title="Hledání" description="Vyhledávání slov a frází v uložených stránkách webu">
      <div className="panel space-y-4 astra-search">
      <div className={box}>
        <h2>Index stránek</h2>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p role="status" className="astra-bridge">AXO Data Bridge <b>{connection.label === 'Connected' ? 'Připojeno' : connection.label}</b> {'version' in connection && `v${connection.version}`}
            {connection.label === 'Connected' && !bridgeSupports(connection) && ' · sběr vyžaduje verzi 0.5.0 nebo novější'}</p>
          <p className="text-sm text-muted-foreground">Poslední aktualizace dat: {formatTime(state.updatedAt)}
            {fetchedTimes.length > 0 && ` · nejstarší stránka ${formatTime(Math.min(...fetchedTimes))}`}</p>
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Stav uložených dat">
          <div><dt className="inline text-muted-foreground">URL celkem </dt><dd className="inline font-semibold" data-pages="total">{pages.length}</dd></div>
          <div><dt className="inline text-muted-foreground">Načteno </dt><dd className="inline font-semibold" data-pages="ok">{usable}</dd></div>
          <div><dt className="inline text-muted-foreground">z toho starší data </dt><dd className="inline font-semibold" data-pages="stale">{counts.stale}</dd></div>
          <div><dt className="inline text-muted-foreground">částečná data </dt><dd className="inline font-semibold" data-pages="partial">{counts.partial}</dd></div>
          <div><dt className="inline text-muted-foreground">Nedostupné </dt><dd className="inline font-semibold" data-pages="error">{counts.none}</dd></div>
          <div><dt className="inline text-muted-foreground">Zakázané nebo mimo web </dt><dd className="inline font-semibold" data-pages="blocked">{counts.blocked}</dd></div>
          <div><dt className="inline text-muted-foreground">Neprohledané </dt><dd className="inline font-semibold" data-pages="pending">{counts.pending}</dd></div>
        </dl>
        <AccessNotice access={access} origins={blocked}>Sběr stránek potřebuje přístup k webu</AccessNotice>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={action} disabled={!ready || running} onClick={() => void loadSitemaps()}>Načíst URL ze sitemap</button>
          {(['pending', 'stale', 'failed', 'all'] as const).map(mode => {
            const n = offered(mode)
            return <button key={mode} type="button" className={action} disabled={!ready || running || !n} onClick={() => void collect(mode)}
              data-collect={mode}>{actionLabels[mode]} ({n})</button>
          })}
          <button type="button" className={action} disabled={!running} onClick={stop}>Zastavit</button>
          <button type="button" className={`${action} ml-auto`} disabled={running || !pages.length} onClick={() => void clear()}>Smazat data</button>
        </div>
        {progress && (
          <div role="status" className="space-y-1 text-sm">
            <p>{progress.label}{progress.total ? ` · ${progress.done} / ${progress.total} · ${progress.ok} načteno · ${progress.failed} nedostupných` : ` · ${progress.done}`}</p>
            {progress.total > 0 && (
              <div className="h-1.5 overflow-hidden rounded bg-accent">
                <div className="h-full bg-primary" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        )}
        {omitted > 0 && <p role="status" className="text-sm">
          Kvůli nepovolené adrese zůstalo mimo hledání a přenos {omitted} záznamů. V profilu zůstávají uložené.
        </p>}
        {pages.some(blockedUrl) && <p className="text-xs text-muted-foreground" data-pages-blocked="">
          Blokované URL ({pages.filter(blockedUrl).length}) se nesbírají; respektuje se robots.txt a veřejný rozsah webu.</p>}
        {pages.some(page => page.needsRefresh) && <p role="status" className="text-sm">
          Starší texty jsou kvůli ochraně dat vyřazené z hledání. Pokrytí obnovíte volbou „Sbírat neprohledané“.
        </p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        <details className="text-sm">
          <summary className="cursor-pointer">Vlastní seznam URL</summary>
          <form className="mt-2 space-y-2" onSubmit={(event) => void addCustom(event)}>
            <textarea className={`${field} block h-24 w-full font-mono text-xs`} value={custom} onChange={(event) => setCustom(event.target.value)}
              placeholder="https://www.o2.cz/osobni/oneplay" aria-label="Vlastní seznam URL" />
            <button type="submit" className={action} disabled={!custom.trim()}>Přidat URL</button>
          </form>
        </details>
        <p className="text-xs text-muted-foreground">
          Obsah se čte ze zdrojového HTML anonymně, bez otevírání karet: nejvýše 2 souběžné požadavky, s odstupem a podle robots.txt.
          Přihlášené, objednávkové a neveřejné části se neprocházejí. HTML může obsahovat i obsah skrytý stylem (menu, záložky, okna)
          a neobsahuje obsah doplněný až skriptem.
        </p>
      </div>

      <form className={box} onSubmit={submit} role="search">
        <h2>Hledat v obsahu</h2>
        <div className="flex flex-wrap gap-2">
          <input className={`${field} min-w-48 flex-1 text-base`} type="search" value={options.query} aria-label="Hledaná fráze"
            placeholder="Hledaná fráze nebo slovo" onChange={(event) => setOption('query', event.target.value)} />
          <input className={`${field} w-56`} value={options.urlPart} aria-label="Část URL" placeholder="Část URL, např. /podpora/"
            onChange={(event) => setOption('urlPart', event.target.value)} />
          <button type="submit" className="ui-button ui-button-primary" disabled={!loaded || !options.query.trim() || !options.scopes.length}>Hledat</button>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={options.wholeWord} onChange={(event) => setOption('wholeWord', event.target.checked)} />Celá slova</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={options.caseSensitive} onChange={(event) => setOption('caseSensitive', event.target.checked)} />Rozlišovat velká a malá písmena</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={options.diacritics} onChange={(event) => setOption('diacritics', event.target.checked)} />Rozlišovat diakritiku</label>
        </div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <legend className="mb-1 text-xs text-muted-foreground">Rozsah hledání</legend>
          {(Object.keys(scopeLabels) as Scope[]).map((scope) => (
            <label key={scope} className="flex items-center gap-1.5">
              <input type="checkbox" checked={options.scopes.includes(scope)} onChange={() => toggleScope(scope)} />{scopeLabels[scope]}
            </label>
          ))}
        </fieldset>
      </form>

      {result && report && (
        <div className={box} aria-label="Výsledky hledání">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <p>Prohledáno URL <b data-result="searched">{result.searched}</b></p>
            <p>URL s výskytem <b data-result="pages">{result.matchedPages}</b></p>
            <p>Výskytů celkem <b data-result="occurrences">{result.occurrences}</b></p>
            <button type="button" className={`${action} ml-auto`} disabled={!result.results.length} onClick={exportCsv}>Export CSV</button>
          </div>
          {incomplete && (
            <p className="text-sm" role="note">
              Výsledky nejsou úplné: {result.skipped > 0 && `${result.skipped} URL v rozsahu není načteno (neprohledané nebo nedostupné). `}
              {!state.sitemapsReadAt && 'Seznam URL nepochází ze sitemap. '}
              Prohledávají se jen uložené stránky, ne celý web.
            </p>
          )}
          {(result.stale > 0 || result.partial > 0) && <p className="text-sm" role="note" data-result="scope">
            {result.stale > 0 && `${result.stale} prohledaných URL má jen starší data (poslední pokus o sběr selhal). `}
            {result.partial > 0 && `${result.partial} prohledaných URL má jen částečná data. `}
            {!result.results.length ? 'Nula výskytů proto platí jen pro prověřený obsah.' : 'Výsledky odpovídají době, kdy byla data načtena.'}
          </p>}
          {!result.results.length && <p className="text-sm text-muted-foreground">„{report.options.query}“ nebylo nalezeno.</p>}
          <ol className="divide-y divide-border">
            {result.results.slice(0, shown).map(({ page, count, hits }) => (
              <li key={page.url} className="space-y-2 py-3" data-result-url={page.url}>
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{page.title || 'Bez title'}</p>
                    <a className="text-sm text-muted-foreground underline [overflow-wrap:anywhere] hover:text-foreground" href={page.url}
                      target="_blank" rel="noopener noreferrer">{page.url}</a>
                  </div>
                  <span className="text-sm"><b>{count}</b> {count === 1 ? 'výskyt' : count < 5 ? 'výskyty' : 'výskytů'}</span>
                  <button type="button" className={`${action} px-2 py-1 text-xs`} onClick={() => copy(page.url)}>{copied === page.url ? 'Zkopírováno' : 'Kopírovat URL'}</button>
                </div>
                <Snippets hits={hits.slice(0, 5)} />
                {hits.length > 5 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-xs text-muted-foreground">Další úryvky ({hits.length - 5})</summary>
                    <div className="mt-1.5"><Snippets hits={hits.slice(5)} /></div>
                  </details>
                )}
                {count > hits.length && <p className="text-xs text-muted-foreground">Úryvky zobrazují prvních {hits.length} z {count} výskytů.</p>}
                <p className="text-xs text-muted-foreground" data-result-state={pageFreshness(page)}>Zdroj: HTML · data z {formatTime(page.fetchedAt)}
                  {page.completeness === 'partial' && ' · částečná data'}
                  {pageFreshness(page) === 'stale' && <> · <b>starší data</b> · {attemptText(page.attempt)}</>}</p>
              </li>
            ))}
          </ol>
          {result.results.length > shown && (
            <button type="button" className={action} onClick={() => setShown(shown + pageSize)}>
              Zobrazit další ({result.results.length - shown})</button>
          )}
        </div>
      )}

      {pages.some(({ status }) => status === 'error' || status === 'blocked') && (
        <details className={box}>
          <summary className="cursor-pointer text-sm">Nedostupné a vynechané stránky ({counts.none + counts.blocked})</summary>
          <ul className="max-h-80 space-y-1 overflow-auto text-xs">
            {pages.filter(({ status }) => status === 'error' || status === 'blocked').map((page) => (
              <li key={page.url} className="[overflow-wrap:anywhere]"><span className="text-muted-foreground">{page.error}</span> · {page.url}</li>
            ))}
          </ul>
        </details>
      )}
      </div>
    </Screen>
  )
}
