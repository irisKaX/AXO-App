import type { PageMetadata } from '../../core/bridge/bridge'
import { headingStructure } from '../inspector/headingRules'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { headingTarget, type LiveSource } from '../xray/locate'
import { checks, Scroll } from './Check'
import type { Finding } from './rules'

export function Outline({ headings, complete, live, findings = [] }: {
  headings: PageMetadata['headings']; complete: boolean; live?: LiveSource; findings?: Finding[]
}) {
  const main = headings.filter(h => !h.global)
  const { rows } = headingStructure(main, headings, complete)
  const global = headings.filter(h => h.global)
  rows.push(...headingStructure(global,headings,complete).rows)
  const lead = headings.find(h => h.level === 1 && !h.global)
  return <>
    <div><p className="text-base font-medium">H1 · {lead ? lead.text || (lead.textUnavailable ? 'Nedostupný' : 'Prázdný') : complete ? 'V obsahu chybí' : 'Neověřeno'}</p>
      {checks(findings,'h1')}</div>
    <dl className="grid grid-cols-6 gap-1 text-center">
      {[1,2,3,4,5,6].map(level => <div className="rounded bg-muted py-2" key={level}>
        <dt className="text-xs">H{level}</dt><dd className="font-semibold">{headings.filter(h => h.level === level).length}</dd>
      </div>)}
    </dl>
    <p>Obsah · {main.length} · Globální · {global.length}{!complete && ' · částečná evidence'}</p>
    <Scroll label="Hierarchie nadpisů">
      <ol className="divide-y divide-border px-2">
        {rows.map(({ heading, issues },i) => {
          const target = live && headingTarget(headings, heading, live.locator)
          const length = heading.text.trim().length
          return <li className="space-y-1 py-2" key={i} style={{ paddingInlineStart: (heading.level - 1) * 10 }}>
            <p><b>H{heading.level}</b> {heading.text || (heading.textUnavailable ? 'Text nedostupný' : 'Prázdný nadpis')}</p>
            <p className="text-xs text-muted-foreground">{heading.textUnavailable ? 'Délka neověřena' : length + ' znaků'}
              {' · '}{heading.global ? 'globální prvek' : 'obsah'}
              {' · '}{heading.srOnly ? 'jen pro čtečky' : heading.hidden ? 'skrytý' : 'viditelný'}</p>
            {!!issues.length && <p className="text-xs font-medium">{issues.join(' · ')}</p>}
            {live && target && <div className="flex flex-wrap gap-x-3 text-xs">
              <ShowOnPage live={live} target={target} label={'H' + heading.level + ' ' + heading.text} />
              <HtmlEvidence live={live} target={target} />
            </div>}
          </li>
        })}
      </ol>
    </Scroll>
  </>
}
