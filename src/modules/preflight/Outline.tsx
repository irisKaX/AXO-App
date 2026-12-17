import { characters } from '../inspector/metadataRules'
import { ScrollList } from './ProfileCard'
import type { PageMetadata } from '../../core/bridge/bridge'
import { headingStructure } from '../inspector/headingRules'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { headingTarget, type LiveSource } from '../xray/locate'

export function Outline({ headings, complete, live }: { headings: PageMetadata['headings']; complete: boolean; live?: LiveSource }) {
  const main = headings.filter(h => !h.global)
  const { rows } = headingStructure(main, headings, complete)
  const global = headings.filter(h => h.global)
  rows.push(...headingStructure(global,headings,complete).rows)
  const lead = headings.find(h => h.level === 1 && !h.global)
  return <>
    <p className="text-base font-medium">H1 · {lead ? lead.text || (lead.textUnavailable ? 'Nedostupný' : 'Prázdný') : complete ? 'V obsahu chybí' : 'Neověřeno'}</p>
    <dl className="grid grid-cols-6 gap-1 text-center">
      {[1,2,3,4,5,6].map(level => <div className="rounded bg-muted py-2" key={level}>
        <dt className="text-xs">H{level}</dt><dd className="font-semibold">{headings.filter(h => h.level === level).length}</dd>
      </div>)}
    </dl>
    <p>Obsah · {headings.filter(h => !h.global).length} · Globální · {headings.filter(h => h.global).length}{!complete && ' · částečná evidence'}</p>
    {headings.some(h => h.hidden || h.srOnly) && <p>Skryté · {headings.filter(h => h.hidden && !h.srOnly).length}
      {' · '}Jen pro čtečky · {headings.filter(h => h.srOnly).length}</p>}
    {/* #94 P5: only headings with a finding; the complete hierarchy is in Page Inspector. */}
    <p className="text-xs text-muted-foreground">Nadpisy s nálezem · {rows.filter(r => r.issues.length).length}. Úplná hierarchie je v Inspectoru.</p>
    {rows.some(r => r.issues.length) && <ScrollList label="Nadpisy s nálezem · posuvný seznam"><ol aria-label="Nadpisy s nálezem" className="divide-y divide-border">
      {rows.filter(r => r.issues.length).map(({ heading, issues },i) => {
        const target = live && headingTarget(headings, heading, live.locator)
        return <li className="space-y-1 py-2" key={i} style={{ paddingInlineStart: (heading.level - 1) * 10 }}>
          <p><b>H{heading.level}</b> {heading.text || (heading.textUnavailable ? 'Text nedostupný' : 'Prázdný nadpis')}</p>
          {/* #86: length, placement and visibility of each heading in its row. */}
          <p className="text-xs text-muted-foreground">{heading.textUnavailable ? 'Délka neověřena' : characters(heading.text) + ' znaků'}
            {' · '}{heading.global ? 'globální prvek' : 'obsah'}{' · '}{heading.srOnly ? 'jen pro čtečky' : heading.hidden ? 'skrytý' : 'viditelný'}</p>
          {!!issues.length && <p className="text-xs font-medium">{issues.join(' · ')}</p>}
          {live && target && <div className="flex flex-wrap gap-x-3 text-xs">
            <ShowOnPage live={live} target={target} label={'H' + heading.level + ' ' + heading.text} />
            <HtmlEvidence live={live} target={target} />
          </div>}
        </li>
      })}
    </ol></ScrollList>}
  </>
}
