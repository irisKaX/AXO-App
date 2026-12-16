import { jump, ScrollList } from './ProfileCard'

import type { Schema } from './schema'

/**
 * #86: structured data by type. Each item shows its readable values; the masked JSON-LD excerpt stays one click away.
 * Price comparison lives only in the price section.
 */
export function Structured({ blocks, report }: { blocks: string[]; report: Schema }) {
  const { counts, rows, missing } = report
  const types = [...counts.keys()]
  const untyped = rows.filter(r => !r.types.length)
  // #94 P5: only types with a finding; every entity and its JSON-LD stays in Page Inspector.
  const groups = [...types.map(type => [type, rows.filter(r => r.types[0] === type)] as const), ['Bez @type', untyped] as const]
    .filter(([,items]) => items.some(r => missing.includes(r)))
  return <>
    <p>Čitelné bloky JSON-LD · {blocks.length - report.invalid}{report.invalid > 0 && ' · neplatné ' + report.invalid}</p>
    {rows.length > 0 && <p>Typy · {types.map(t => t + ' ' + counts.get(t)).join(' · ')}</p>}
    {!rows.length ? <p>Snímek neobsahuje žádnou typovanou entitu JSON-LD.</p> : !groups.length ? <p>Typované entity bez chybějících vlastností.</p> : <ScrollList label="Entity JSON-LD s nálezem">
      <ul className="divide-y divide-border">
        {groups.map(([type, items]) => {
          const incomplete = items.filter(r => missing.includes(r)).length
          return <li key={type} className="py-2">
            <details>
              <summary className="cursor-pointer"><b>{type}</b> · {items.length}
                {' · '}{incomplete ? 'chybí vlastnosti u ' + incomplete : 'bez nálezu'}</summary>
              <ul className="mt-2 space-y-2">
                {items.map(({ block, label, evidence }, i) => {
                  const fields = Object.entries(JSON.parse(evidence) as Record<string, unknown>).filter(([key]) => key !== '@type')
                  return <li key={i} className="space-y-1 rounded bg-muted p-2">
                    <p className="font-medium">{label || type}</p>
                    {fields.length > 0 && <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-3 text-xs">
                      {fields.map(([key, value]) => <div key={key} className="contents"><dt>{key}</dt><dd>{String(value)}</dd></div>)}
                    </dl>}
                    <details>
                      <summary className="cursor-pointer text-xs">Zdrojový JSON-LD · blok {block + 1}</summary>
                      <p className="mt-1 text-xs">Výběr z JSON-LD · zkráceno a maskováno</p>
                      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-card p-2 text-xs">{evidence}</pre>
                    </details>
                  </li>
                })}
              </ul>
            </details>
          </li>
        })}
      </ul>
    </ScrollList>}
    <p className="text-xs text-muted-foreground">Platná syntaxe nezaručuje správnost obsahu ani rozšířený výsledek ve vyhledávání.</p>
    {counts.has('Offer') && <button className="block underline" onClick={() => jump('offers')}>Porovnání cen s kartami je v sekci Ceny</button>}
  </>
}
