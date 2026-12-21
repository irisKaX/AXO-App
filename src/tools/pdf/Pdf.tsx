import pdfIcon from '../../assets/dock/pdf.png'
import type { PdfAction } from '../../app/dashboardTools'
import { useLayoutEffect, useRef, useState } from 'react'
import { Archive, Check, Download, ExternalLink, Info, LoaderCircle, RefreshCw, Search, X } from 'lucide-react'
import { originPattern } from '../../../extension/protocol.js'
import { PageCapture, type PageCaptureProps } from '../../components/PageCapture'
import { Screen } from '../../components/shell/Screen'
import { nativeApp } from '../../core/bridge/bridge'
import type { SiteAccess } from '../../core/bridge/siteAccess'
import { downloadImage, downloadZip } from '../../core/services/webp'
import { addressName, allowed, archiveLimit, normalizeTargets, pdfName, readPdf, sizeBytes, type PdfTarget } from './documents'

const description = 'Dokumenty PDF z vybrané stránky, připravené k výběru a stažení'

export function Pdf({ page, refresh, request, consume, address }: { address?: string; request?:PdfAction; consume?:()=>void; page: PageCaptureProps; refresh?: () => void }) {
  const capture = page.capture && 'data' in page.capture ? page.capture : undefined
  useLayoutEffect(()=>{ if(request) consume?.() },[request,consume])
  // #103 template A, #101: one panel; only the document list scrolls inside it.
  return <Screen title="PDF dokumenty" label="PDF" description={description}>
    <div className="layout-single">
      {nativeApp && capture ? <PdfList request={request?.capture===capture ? request : undefined} key={capture.data.url} source={capture.data.url} targets={normalizeTargets(capture.pdfs)}
        capturedAt={capture.capturedAt} access={page.access} reading={page.reading} refresh={refresh} /> :
        <div className="panel space-y-4">
          {!nativeApp ? <p>Stahování PDF je dostupné v nativním rozšíření AXO.</p> : <PageCapture {...page} address={address} retry={refresh}>{() => null}</PageCapture>}
        </div>}
    </div>
  </Screen>
}

type Batch = 'selected' | 'shown' | 'all' | 'single'
// `loaded`: read into memory only; `done`: handed to the browser as a file or inside the ZIP (#101 review).
type RowState = { state: 'queued' | 'loading' | 'loaded' | 'done' | 'error' | 'cancelled'; text?: string; percent?: number }

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const documents = (n: number) => n === 1 ? 'dokument' : n >= 2 && n <= 4 ? 'dokumenty' : 'dokumentů'
const unavailable = (n: number) => n === 1 ? 'nedostupný' : n >= 2 && n <= 4 ? 'nedostupné' : 'nedostupných'
const ofDocuments = (n: number) => n === 1 ? 'dokumentu' : 'dokumentů'
const batchLabel: Record<Batch, string> = { selected: 'vybraných dokumentů', shown: 'zobrazených dokumentů', all: 'všech dokumentů', single: 'dokumentu' }

function formatTotal(bytes: number) {
  return bytes < 10e6 ? Math.round(bytes / 1000).toLocaleString('cs-CZ') + ' kB'
    : (bytes / 1e6).toLocaleString('cs-CZ', { maximumFractionDigits: 1 }) + ' MB'
}

function sourceLabel(source: string) {
  const url = new URL(source)
  return url.host.replace(/^www\./, '') + url.pathname.replace(/\/$/, '')
}

function PdfIcon() {
  return <svg className="pdf-icon" viewBox="0 0 16 16" aria-hidden="true">
    <rect x="1.5" y="1" width="13" height="14" rx="2" fill="none" stroke="currentColor" />
    <text x="8" y="10.5" textAnchor="middle" fontSize="5" fontWeight="700" fill="currentColor">PDF</text>
  </svg>
}

export function PdfList({ request, source, targets, capturedAt, access, reading = false, refresh }: {
  request?: PdfAction; source: string; targets: PdfTarget[]; capturedAt?: number; access: SiteAccess; reading?: boolean; refresh?: () => void
}) {
  const [selected, select] = useState(new Set<string>())
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [progress, setProgress] = useState<{ batch: Batch; done: number; total: number; percent: number }>()
  const [status, say] = useState('')
  const active = useRef<AbortController | null>(null)
  // A refreshed list keeps the selection of documents still on the page, not the outcome of earlier downloads.
  const [read, setRead] = useState(capturedAt)
  if (read !== capturedAt && !active.current) {
    setRead(capturedAt)
    setRows({})
    say('')
  }
  const grants = access.grants.map(g => g.pattern).sort().join(' ')
  useLayoutEffect(() => () => active.current?.abort(), [grants, access.managed])

  const busy = !!progress
  const name = (target: PdfTarget) => target.title ?? addressName(target.url) ?? 'PDF bez názvu'
  const eligible = (target: PdfTarget) => allowed(access, source, target.url)
  const needle = fold(query.trim())
  const shown = needle ? targets.filter(target => fold(name(target)).includes(needle)) : targets
  const shownEligible = shown.filter(eligible)
  const chosen = targets.filter(target => eligible(target) && selected.has(target.url))
  const chosenShown = shownEligible.filter(target => selected.has(target.url))
  const outside = chosen.length - chosenShown.length
  const allShown = shownEligible.length > 0 && chosenShown.length === shownEligible.length
  const blocked = targets.length - targets.filter(eligible).length
  const known = chosen.flatMap(target => sizeBytes(target.size) ?? [])
  const unknownSizes = chosen.length - known.length
  const filtered = !!needle
  const statusColumn = busy || Object.keys(rows).length > 0 || blocked > 0

  // One explicit Dashboard gesture, scoped to this exact captured result.
  useLayoutEffect(() => {
    if (!request) return
    if (request.index === undefined) void download(shownEligible, 'all')
    else {
      const row = targets[request.index]
      if (row && eligible(row)) void download([row], 'single')
    }
  }, [request])

  function toggle(urls: string[], on: boolean) {
    const next = new Set(selected)
    for (const url of urls) {
      if (on) next.add(url)
      else next.delete(url)
    }
    select(next)
  }

  async function download(batch: PdfTarget[], kind: Batch) {
    if (active.current || !batch.length) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const update = (url: string, row: RowState) => setRows(current => ({ ...current, [url]: row }))
    const files: { name: string; blob: Blob; url: string }[] = []
    setRows(Object.fromEntries(batch.map(target => [target.url, { state: 'queued' }])))
    setProgress({ batch: kind, done: 0, total: batch.length, percent: 0 })
    say('')
    let remaining = archiveLimit
    try {
      for (const [position, target] of batch.entries()) {
        update(target.url, { state: 'loading' })
        const origins = [...new Set([source, target.url].map(originPattern))]
        const granted = await chrome.permissions.contains({ origins })
        signal.throwIfAborted()
        let shownPercent = -1
        const result = granted ? await readPdf(target.url, remaining, signal, (received, length) => {
          const fraction = length ? Math.min(received / length, 1) : 0
          const percent = Math.floor(fraction * 100)
          if (percent === shownPercent) return
          shownPercent = percent
          if (length) update(target.url, { state: 'loading', percent })
          setProgress({ batch: kind, done: position, total: batch.length, percent: Math.floor((position + fraction) / batch.length * 100) })
        }) : 'Chybí přístup'
        signal.throwIfAborted()
        if (typeof result === 'string') update(target.url, { state: 'error', text: result })
        else {
          files.push({ name: pdfName(target.url, target.title), blob: result, url: target.url })
          remaining -= result.size
          update(target.url, { state: 'loaded' })
        }
        setProgress({ batch: kind, done: position + 1, total: batch.length, percent: Math.floor((position + 1) / batch.length * 100) })
      }
      const origins = [...new Set([source, ...files.map(file => file.url)].map(originPattern))]
      if (files.length && !await chrome.permissions.contains({ origins })) throw new Error()
      signal.throwIfAborted()
      // "Stáhnout vše / zobrazené (ZIP)" always gives a ZIP; a row or a single selected document comes as the file.
      if (files.length === 1 && batch.length === 1 && (kind === 'single' || kind === 'selected')) downloadImage(files[0].blob, files[0].name)
      else if (files.length) await downloadZip(files, 'axo-pdf.zip', signal)
      setRows(current => Object.fromEntries(Object.entries(current).map(([url, row]) =>
        [url, row.state === 'loaded' ? { state: 'done' } : row])))
      say('Předáno ke stažení: ' + files.length + ' z ' + batch.length)
    } catch {
      setRows(current => Object.fromEntries(Object.entries(current).map(([url, row]) =>
        [url, row.state === 'queued' || row.state === 'loading' || (signal.aborted && row.state === 'loaded') ? { state: 'cancelled' } :
          row.state === 'loaded' ? { state: 'error', text: 'Nepředáno ke stažení' } : row])))
      say(signal.aborted ? 'Stahování zrušeno. Stažené soubory nebyly předány.' :
        'Stažení se nezdařilo. Zkontrolujte přístup a zkuste menší výběr.')
    } finally {
      active.current = null
      setProgress(undefined)
    }
  }

  const header = <div className="pdf-header">
    <div className="pdf-heading">
      <span className="pdf-count">{filtered ? `${shown.length} z ${targets.length} ${ofDocuments(targets.length)}`
        : `${targets.length} ${documents(targets.length)}`}</span>
      <span className="pdf-source" title={source}>{sourceLabel(source)}</span>
      {refresh && <button type="button" className="ui-button ui-button-sm pdf-icon-button" title="Obnovit seznam dokumentů"
        aria-label="Obnovit seznam dokumentů" disabled={busy || reading} onClick={refresh}>
        <RefreshCw className={reading ? 'size-3.5 animate-spin' : 'size-3.5'} aria-hidden /></button>}
    </div>
    {targets.length > 0 && <label className="pdf-search">
      <Search className="size-3.5" aria-hidden />
      <input type="search" className="ui-field" placeholder="Vyhledat dokument…" aria-label="Vyhledat dokument"
        value={query} onChange={event => setQuery(event.target.value)} />
      {query && <button type="button" className="pdf-search-clear" aria-label="Vymazat hledání" onClick={() => setQuery('')}>
        <X className="size-3.5" aria-hidden /></button>}
    </label>}
  </div>

  if (!targets.length) return <div className="panel pdf-panel">{header}
    <div className="astra-no-pdf"><img src={pdfIcon} width="76" height="76" alt=""/>
      <h2>Na stránce nebyly nalezeny žádné odkazy na PDF.</h2>
      <p>Pokud se dokumenty zobrazí až po rozbalení sekce, otevřete ji na stránce a obnovte seznam.</p>
      {refresh && <button className="ui-button" disabled={busy || reading} onClick={refresh}>Obnovit seznam</button>}
    </div></div>

  const toolbar = progress ? <div className="pdf-toolbar">
    <div className="pdf-progress">
      <div className="pdf-progress-label">
        <span>Probíhá stahování {batchLabel[progress.batch]} ({progress.done} / {progress.total} dokončeno)</span>
        <span className="pdf-mono">{progress.percent} %</span>
      </div>
      <div className="pdf-progress-track" role="progressbar" aria-label="Průběh stahování" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={progress.percent}><div style={{ inlineSize: progress.percent + '%' }} /></div>
    </div>
    <button type="button" className="ui-button pdf-cancel" onClick={() => active.current?.abort()}>
      <X className="size-3.5" aria-hidden />Zrušit stahování</button>
  </div> : <div className="pdf-toolbar">
    <div className="pdf-selection">
      <label className="pdf-check-all"><input type="checkbox" checked={allShown}
        ref={node => { if (node) node.indeterminate = chosenShown.length > 0 && !allShown }}
        disabled={!shownEligible.length} onChange={() => toggle(shownEligible.map(target => target.url), !allShown)} />
        {filtered ? 'Vybrat zobrazené' : 'Vybrat vše'}</label>
      <span className={chosen.length ? 'pdf-chip' : undefined}>
        {filtered ? `Vybráno ${chosenShown.length} z ${shown.length} zobrazených` : `Vybráno ${chosen.length} z ${targets.length}`}
        {filtered && outside > 0 && ` · ${outside} mimo filtr`}</span>
      {chosen.length > 0 ? <>
        <span className="pdf-mono">Celkem: {known.length ? formatTotal(known.reduce((sum, size) => sum + size, 0)) : '—'}
          {known.length > 0 && unknownSizes > 0 && ` + ${unknownSizes} bez velikosti`}</span>
        <button type="button" className="pdf-link-button" onClick={() => select(new Set())}>
          <X className="size-3.5" aria-hidden />Zrušit výběr</button>
      </> : <span className="pdf-note" title="Bez přihlášení a přesměrování. Limit 32 MiB na dokument a 96 MiB na jeden ZIP.">
        <Info className="size-3.5" aria-hidden />Limit 32 MiB/soubor{blocked > 0 && ` · ${blocked} ${unavailable(blocked)}`}</span>}
    </div>
    <div className="pdf-actions">
      <button type="button" className="ui-button" disabled={!shownEligible.length}
        onClick={() => download(shownEligible, filtered ? 'shown' : 'all')}>
        <Archive className="size-3.5" aria-hidden />{filtered ? 'Stáhnout zobrazené' : 'Stáhnout vše'}
        {' (ZIP)'}</button>
      <button type="button" className={chosen.length ? 'ui-button ui-button-primary' : 'ui-button'} disabled={!chosen.length}
        onClick={() => download(chosen, 'selected')}>
        <Download className="size-3.5" aria-hidden />Stáhnout vybrané{chosen.length > 0 && ` (${chosen.length})`}</button>
    </div>
  </div>

  return <div className="panel pdf-panel">
    {header}
    {toolbar}
    <p role="status" className={status ? 'pdf-status' : 'sr-only'}>{status}</p>
    <div className="pdf-scroll">
      <table className="pdf-table">
        <thead><tr>
          <th className="pdf-col-check"><span className="sr-only">Výběr</span></th>
          <th>Název dokumentu</th>
          {statusColumn && <th className="pdf-col-state">Stav</th>}
          <th className="pdf-col-size">Velikost</th>
          <th className="pdf-col-actions">Akce</th>
        </tr></thead>
        <tbody>
          {shown.map(target => {
            const enabled = eligible(target)
            const label = name(target)
            const row = rows[target.url]
            const id = 'pdf-' + targets.indexOf(target)
            return <tr key={target.url} data-selected={enabled && selected.has(target.url) || undefined}>
              <td className="pdf-col-check"><input id={id} type="checkbox" disabled={busy || !enabled}
                checked={enabled && selected.has(target.url)} onChange={event => toggle([target.url], event.target.checked)} /></td>
              <td><label htmlFor={id} className="pdf-name">
                <PdfIcon />
                <span className={target.title ? undefined : 'pdf-untitled'}
                  title={target.title ? undefined : 'Stránka neuvádí název dokumentu'}>{label}</span>
              </label></td>
              {statusColumn && <td className="pdf-col-state"><RowStatus row={row} enabled={enabled} /></td>}
              <td className="pdf-col-size pdf-mono">{target.size ?? '—'}</td>
              <td className="pdf-col-actions"><div>
                <a className="ui-button ui-button-sm pdf-icon-button" href={target.url} target="_blank" rel="noopener noreferrer"
                  title="Otevřít původní odkaz" aria-label={'Otevřít původní odkaz: ' + label}>
                  <ExternalLink className="size-3.5" aria-hidden /></a>
                <button type="button" className="ui-button ui-button-sm pdf-icon-button" disabled={busy || !enabled}
                  title={enabled ? 'Stáhnout dokument' : 'Chybí přístup nebo není povolen externí cíl'}
                  aria-label={'Stáhnout: ' + label} onClick={() => download([target], 'single')}>
                  <Download className="size-3.5" aria-hidden /></button>
              </div></td>
            </tr>
          })}
        </tbody>
      </table>
      {!shown.length && <p className="pdf-empty">Žádný dokument neodpovídá hledání.</p>}
    </div>
  </div>
}

function RowStatus({ row, enabled }: { row?: RowState; enabled: boolean }) {
  if (!enabled) return <span className="pdf-badge" data-tone="error" title="Chybí přístup nebo není povolen externí cíl">Nedostupný</span>
  if (!row) return <span className="pdf-muted">—</span>
  switch (row.state) {
    case 'queued': return <span className="pdf-badge">Ve frontě</span>
    case 'loading': return <span className="pdf-badge" data-tone="active">
      <LoaderCircle className="size-3 animate-spin" aria-hidden />Stahuje se…{row.percent !== undefined && ` ${row.percent} %`}</span>
    case 'loaded': return <span className="pdf-badge">Načteno</span>
    case 'done': return <span className="pdf-badge" data-tone="success"><Check className="size-3" aria-hidden />Staženo</span>
    case 'error': return <span className="pdf-badge" data-tone="error">{row.text}</span>
    case 'cancelled': return <span className="pdf-muted">Zrušeno, nepředáno</span>
  }
}
