import { analysisNotes, covered } from '../../core/collector/coverage'
import type { SiteAction } from '../../core/bridge/useSiteAction'
import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { Braces, FileText, Heading, Image, Link2, LoaderCircle, MonitorSmartphone, Tag, type LucideIcon } from 'lucide-react'
import type { useCurrentPage } from '../../core/page/useCurrentPage'
import { database, type CollectionRecord } from '../../core/data/database'
import { pageAddress } from '../../core/data/identity'
import { isCurrent } from '../../core/collector/collector'
import { attemptText, type ReadAttempt } from '../../core/collector/freshness'
import { contentImageUrlCount } from '../../core/data/imageWorkspace'
import { covers } from '../../core/bridge/siteAccess'

import { navigate } from '../../app/routes'
import type { DashboardTools } from '../../app/dashboardTools'
import type { SearchIndex } from '../../tools/search/siteSearch'
import { PeriodNotice } from '../preflight/ProfileCard'
import type { DashboardResult } from '../preflight/dashboardResult'
import { ImagesCard, PdfCard, QrCard, ScreenshotCard, short, when } from './Quick'
import { XrayCard } from './XrayCard'
import { Card } from './Card'
import type { Tile } from './layout'

export type DashboardProps = Pick<
  ReturnType<typeof useCurrentPage>,
  'page' | 'url' | 'hasQuery' | 'selectedTab' | 'selectPage'
> & {
  preflightRead: boolean
  site: SiteAction
  analyze: () => Promise<boolean>
  check: () => Promise<boolean>
  tools: DashboardTools
  searchIndex: SearchIndex
  onSearch: (query: string) => void
  results: DashboardResult[]
  setRestore: (result?: DashboardResult) => void
}
export type ContentProps = DashboardProps & { tile: Tile }

export function Contents(props: ContentProps) {
  switch (props.tile.id) {
    case 'inspector':
    case 'preflight':
      return <Analysis {...props} />
    case 'xray':
      return <XrayCard key={props.selectedTab?.id} {...props} />
    case 'converter':
    case 'editor':
      return <ImagesCard {...props} />
    case 'pdf':
      return <PdfCard {...props} />
    case 'screenshot':
      return <ScreenshotCard {...props} />
    case 'qr':
      return <QrCard key={props.url} {...props} />
  }
}

function Analysis({
  tile,
  url,
  page,
  hasQuery,
  selectedTab,
  selectPage,
  analyze,
  results,
  setRestore,
  check,
  preflightRead,
}: ContentProps) {
  const access = page.access
  const connected = page.connection.label === 'Connected'
  const address = pageAddress(url)?.href
  const pre = tile.id === 'preflight'
  const available = useRecent(page, address, pre, results)
  const allowed = !!address && connected && covers(access, url)
  const live =
    allowed &&
    page.capture &&
    'data' in page.capture &&
    covers(access, page.capture.data.url) &&
    (!selectedTab || pageAddress(page.capture.data.url)?.href === address)
      ? page.capture
      : undefined
  const reading = page.reading && pre === preflightRead
  const failure = pre === preflightRead && page.capture && 'error' in page.capture ? page.capture : undefined
  const saved = hasQuery === false ? available.find((r) => r.url === address) : undefined
  const { size } = tile
  const big = size === 'M' || size === 'L'
  const xs = size === 'XS'
  const route = pre ? '/preflight' : '/inspector'
  async function start() {
    if (pre) setRestore(undefined)
    if (url && connected && !reading && !await (pre ? check : analyze)()) return
    navigate(route)
  }
  const action = (title: string, fn = () => navigate(route)) => (
    <button className="db-primary" onClick={fn}>
      {title}
    </button>
  )
  // A missing site grant is asked for by the same click (#132), so the label says so.
  const gate = !!address && connected && access.managed && !allowed
  const launch = action((gate ? 'Povolit a spustit ' : 'Spustit ') + (pre ? 'kontrolu' : 'analýzu'), start)
  const time = (at: number) =>
    new Date(at).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' }) + ' · ' + when(at)
  const open = (r: Recent) => {
    if (r.url !== address || hasQuery !== false) selectPage({ kind: 'url', url: r.url })
    location.hash = '/inspector?source=' + r.method + '&at=' + r.at
  }
  const history = (r: Recent) => (
    <button className="db-line" key={r.method + r.url} onClick={() => open(r)}>
      <b>{short(r.url)}{!r.current && ' · Starší data'}{!pre && r.notes.length > 0 && ' · ' + r.notes.join(' · ')}</b>
      {size === 'L' && (
        <span>
          {r.headings} nadp. · {r.links} odk.
        </span>
      )}
      <span data-stale={r.current ? undefined : ''}>{time(r.at)}{!r.current && ' · ' + attemptText(r.attempt)}</span>
    </button>
  )
  if (reading && url)
    return (
      <Card tile={tile} action={action(pre ? 'Otevřít Preflight' : 'Otevřít Inspector')}>
        <p className="db-line">
          <LoaderCircle className="animate-spin" />
          {pre ? 'Probíhá kontrola…' : 'Probíhá analýza…'}
        </p>
        {!xs && <p>{short(url)}</p>}
      </Card>
    )
  if (url && allowed && failure && !failure.access)
    return (
      <Card tile={tile} action={action('Zkusit znovu', start)}>
        <p role="status">{failure.error}</p>
        {!xs && <p>{short(url)}</p>}
        {!pre && size === 'L' && saved && (
          <>
            <b>Poslední uložená analýza</b>
            {history(saved)}
          </>
        )}
      </Card>
    )
  if (pre) {
    const current = results.find(
      (r) =>
        r.url === address &&
        allowed &&
        (r.source === 'snapshot'
          ? live && r.at === live.capturedAt
          : hasQuery === false &&
            available.some((s) => s.url === address && s.method === r.source && s.at === r.at && s.current)),
    )
    const previous = results.filter((r) =>
      available.some(
        (s) => s.url === r.url && s.at === r.at && s.method === (r.source === 'snapshot' ? 'rendered-dom' : r.source),
      ),
    )
    if (current)
      return (
        <Card
          tile={tile}
          action={action('Otevřít výsledek', () => {
            setRestore(current)
            navigate(route)
          })}
        >
          <div className="db-line">
            <b>{current.source !== 'snapshot' && (current.source === 'served-html' ? 'Uložené HTML · ' : 'Uložený DOM · ')}{current.areas ? `Dílčí kontrola · ${current.areas.length}/8 · ${current.state}` : xs ? current.state : current.title}</b>
            {!xs && <span>{when(current.at)}</span>}
            <PeriodNotice at={current.changeAt} />
          </div>
          {big && (
            <>
              <div className="db-pair">
                {[
                  ['Chyby', current.errors],
                  ['Varování', current.warnings],
                  ['K ověření', current.pending],
                  ['V pořádku', current.ok],
                ].map(([label, n]) => (
                  <div className="db-line" key={label}>
                    {label}
                    <b>{n}</b>
                  </div>
                ))}
              </div>
              {size === 'L' && current.top.length > 0 && <p>{current.top.join(' · ')}</p>}
              <p>
                {current.partial ? current.coverage : current.rules ? 'Vlastní pravidla' : current.profile} · {short(url)}
              </p>
            </>
          )}
        </Card>
      )
    return (
      <Card tile={tile} action={launch}>
        {!xs && <p className={url && !previous.length ? 'db-line' : 'db-lead'} title={address}>{url ? short(url) : 'Kontrola stránky před publikací'}</p>}
        {!xs &&
          previous.slice(0, 1).map((r) => (
            <button
              key={r.at}
              title={'Otevřít uloženou kontrolu · ' + short(r.url)}
              className="db-line"
              onClick={() => {
                selectPage({ kind: 'url', url: r.url })
                setRestore({ ...r, source: r.source === 'snapshot' ? 'rendered-dom' : r.source })
                navigate('/preflight')
              }}
            >
              <b>Historie · {short(r.url)}</b>
              <span>{time(r.at)}</span>
            </button>
          ))}
        {big && (
          <Areas
            title="Co Preflight kontroluje"
            items={[['Metadata a indexace', FileText], ['Ceny a nabídky', Tag], ['Strukturovaná data', Braces],
              ['Obrázky', Image], ['Odkazy', Link2], ['Responzivita', MonitorSmartphone]]}
          />
        )}
        {xs && <p>Kontrola stránky</p>}
      </Card>
    )
  }
  if (live) {
    const data = live.data
    const notes = analysisNotes(data)
    const stats = [
      ['Headings', 'nadpisů', data.headings.length],
      ['Links', covered(data.diagnostics,'links') ? 'odkazů celkem' : 'zjištěných odkazů', data.links.length + (data.otherLinks?.length ?? 0)],
      ['Images', 'URL obrázků v obsahu', contentImageUrlCount(data)],
      ['Structured Data', 'bloků dat', data.structured?.length ?? 0],
    ]
    const inspect = (detail = 'Overview') => {
      location.hash = '/inspector?source=snapshot&at=' + live.capturedAt + '&detail=' + encodeURIComponent(detail)
    }
    return (
      <Card tile={tile} action={action('Otevřít Inspector', () => inspect())}>
        <div className="db-line">
          <b>{short(url)}</b>
          <span>{when(live.capturedAt)}</span>
        </div>
        {!xs && (
          <div className="db-actions db-stats">
            {stats.slice(0, size === 'L' ? 4 : 3).map(([section, label, n]) => (
              <button key={section} onClick={() => inspect(String(section))}>
                <b>{n}</b>
                {label}
              </button>
            ))}
          </div>
        )}
        {big && (
          <p className="astra-dashboard-source" title={data.title}>
            <strong>{notes.join(' · ') || 'Aktuální analýza'}</strong> {data.title}
          </p>
        )}
      </Card>
    )
  }
  if (saved)
    return (
      <Card tile={tile} action={action('Spustit novou analýzu', start)}>
        {!xs && <p>{saved.current ? 'Poslední uložená analýza' : 'Starší data'}</p>}
        {history(saved)}
      </Card>
    )
  return (
    <Card tile={tile} action={launch}>
      {url ? (
        big ? <>
          <div className="db-line db-inspector-target"><b>{short(url)}</b></div>
          <Areas
            title="Co Inspector analyzuje"
            items={[['Metadata a OG', FileText], ['Nadpisy a struktura', Heading], ['Odkazy a CTA', Link2],
              ['Obrázky a assety', Image], ['Ceny a nabídky', Tag], ['Strukturovaná data', Braces]]}
          />
          <p>Pro tuto stránku zatím nemáte analýzu.</p>
        </> : <b>{short(url)}</b>
      ) : !xs && available.length ? (
        <div className="db-history">{available.slice(0, big ? 3 : 1).map(history)}</div>
      ) : big ? (
        <div className="db-blank">
          <b>Zatím žádné analýzy</b>
          <p>Spusťte první analýzu a prozkoumejte obsah stránky.</p>
        </div>
      ) : (
        <p>Prozkoumejte stránku</p>
      )}
    </Card>
  )
}

/** #128: what the tool covers, read as a checklist (icon + name), never as fields or buttons; the action stays the one button. */
function Areas({ title, items }: { title: string; items: [string, LucideIcon][] }) {
  return (
    <div className="db-scope">
      <p>{title}</p>
      <ul className="db-areas">
        {items.map(([name, Icon]) => (
          <li key={name}>
            <Icon aria-hidden="true" />
            {name}
          </li>
        ))}
      </ul>
    </div>
  )
}

type Recent = Pick<CollectionRecord, 'url' | 'method'> & {
  at: number
  current: boolean
  /** D3: the newest attempt, shown apart from the time of the data when it did not deliver them. */
  attempt: ReadAttempt
  notes: string[]
  headings: number
  links: number
  finalUrl?: string
}

function useRecent(page: DashboardProps['page'], address: string | undefined, pre: boolean, results: DashboardResult[]) {
  const [records, update] = useState<Recent[]>([])
  const access = page.access
  const enabled = page.connection.label === 'Connected' && access.managed
  useEffect(() => {
    if (!enabled || (pre && !results.length)) {
      update([])
      return
    }
    const sub = liveQuery(async () => {
      const table = (await database()).collections
      const rows = pre
        ? table.where('url').anyOf(results.map((r) => r.url))
        : address
          ? table.where('url').equals(address)
          : table.toCollection()
      const recent: Recent[] = []
      await rows.each((r) => {
        const d = r.data
        if (!d || r.channel !== 'page' || !covers(access, r.url) || (d.finalUrl && !covers(access, d.finalUrl))) return
        recent.push({
          url: r.url,
          method: r.method,
          finalUrl: d.finalUrl,
          at: d.collectedAt,
          current: isCurrent(r),
          attempt: r.attempt,
          notes: analysisNotes(d),
          headings: d.headings.length,
          links: d.links.length + (d.otherLinks?.length ?? 0),
        })
        recent.sort((a, b) => b.at - a.at)
        if (!pre && recent.length > 3) recent.pop()
      })
      return recent
    }).subscribe({ next: update, error: () => update([]) })
    return () => sub.unsubscribe()
  }, [enabled, address, pre, results, access])
  return enabled ? records.filter((r) => covers(access, r.url) && (!r.finalUrl || covers(access, r.finalUrl))) : []
}
