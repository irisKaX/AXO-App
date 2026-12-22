import { analysisNotes, scopeRows } from '../../core/collector/coverage'
import { useState, useEffect } from 'react'
import { ArrowUpRight, History, RotateCw, CornerUpLeft, FileSearch } from 'lucide-react'
import { liveQuery } from 'dexie'
import { database } from '../../core/data/database'
import { isCurrent, type Collection } from '../../core/collector/collector'
import { attemptText, when } from '../../core/collector/freshness'
import { covers } from '../../core/bridge/siteAccess'
import type { PageCaptureProps } from '../../components/PageCapture'

export type Visit = (address: string, at: number, repeat: boolean) => void
type Entry = { url: string; finalUrl?: string; title: string; at: number; notes: string[] }

function findings(d: Collection) {
  const notes = analysisNotes(d)
  if (!notes.length) notes.push('Nadpisy ' + d.headings.length, 'Odkazy ' + (d.links.length + (d.otherLinks?.length ?? 0)))
  return notes
}

/** A live projection of the Collector, never a second store. Only plain URLs can be
 * safely replayed. A new read supersedes its older version using Collector rules. */
export function AnalysisHistory({page, url, variant, visit, resume}: {
  page: PageCaptureProps; url: string; variant: boolean; visit: Visit; resume?: () => void
}) {
  // A query or fragment cannot be matched to the plain page. Only display
  // unrelated history if the user explicitly requests all pages.
  const [local, filter] = useState(variant)
  const [rows, setRows] = useState<Entry[]>()
  const [error, fail] = useState(false)
  const access = page.access
  const enabled = page.connection.label === 'Connected' && access.managed
  useEffect(() => {
    if (!enabled) return
    const sub = liveQuery(async () => {
      const entries: Entry[] = []
      const table = (await database()).collections
      await table.toCollection().each(r => {
        const d = r.data
        if (!d || r.method !== 'rendered-dom' || r.channel !== 'page' ||
            !covers(access,r.url) || (d.finalUrl && !covers(access,d.finalUrl))) return
        const notes = findings(d)
        if (!isCurrent(r)) {
          notes.unshift('Starší data')
          notes.push(attemptText(r.attempt))
          if (r.attempt.coverage) notes.push('Neúplné · ' + scopeRows(r.attempt).filter(c => c.state === 'partial').map(c => c.label).join(', '))
        }
        // D1: the newest complete read stays visible in history with its own time.
        if (r.lastComplete) notes.push('Poslední úplný sběr ' + when(r.lastComplete.collectedAt))
        entries.push({ url:r.url, finalUrl:d.finalUrl, title:d.title, at:d.collectedAt, notes })
      })
      return entries.sort((a,b) => b.at-a.at)
    }).subscribe({ next: items => { setRows(items); fail(false) }, error: () => fail(true) })
    return () => sub.unsubscribe()
  }, [enabled, access])
  const entries = enabled && !error ? rows?.filter(r => (!local || !url || (!variant && r.url === url)) &&
    covers(access,r.url) && (!r.finalUrl || covers(access,r.finalUrl))) : []
  return <section className="astra-history" aria-label="Historie analýz">
    <header>
      <h3><History size={19}/>Historie analýz</h3>
      <div className="astra-segment">
        <button aria-pressed={!url || !local} onClick={() => filter(false)}>Vše</button>
        <button disabled={!url} aria-pressed={!!url && local} onClick={() => filter(true)}>Tato stránka</button>
      </div>
      {resume && <button className="ui-button ui-button-sm" onClick={resume}><CornerUpLeft size={15}/>Zpět k výsledku</button>}
    </header>
    {entries?.length ? <ul tabIndex={0} aria-label="Uložené analýzy">{entries.map(row =>
      <li key={row.url}>
        <button className="astra-visit" onClick={() => visit(row.url,row.at,false)}>
          <div><strong>{row.title || 'Bez titulku'}</strong><span>{row.url}</span></div>
          <div className="astra-findings">{row.notes.map(note => <span key={note}>{note}</span>)}</div>
          <time dateTime={new Date(row.at).toISOString()}>{new Date(row.at).toLocaleString('cs',{day:'numeric', month:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'})}</time>
          <ArrowUpRight size={17} aria-label="Otevřít výsledek"/>
        </button>
        <button className="icon-button" data-tip="Analyzovat znovu" aria-label={'Analyzovat znovu · '+row.url} onClick={() => visit(row.url,row.at,true)}><RotateCw size={17}/></button>
      </li>)}</ul> : <p role="status"><FileSearch size={19}/>{!enabled ? 'Historie bude k dispozici po připojení k AXO.' :
        error ? 'Historii nelze načíst. Novou analýzu můžete spustit i bez ní.' : !rows ? 'Načítám historii…' :
        local && url && variant ? 'Historie nerozlišuje parametry ani fragmenty adresy. Pro tuto variantu spusťte novou analýzu.' :
        local && url ? 'Pro tuto stránku zatím nemáte uloženou analýzu.' : 'Zde najdete poslední analýzu každé dostupné stránky bez parametrů URL.'}</p>}
  </section>
}
