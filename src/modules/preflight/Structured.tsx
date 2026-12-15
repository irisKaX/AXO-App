import { useState } from 'react'
import { jump } from './ProfileCard'

import type { Schema } from './schema'

export function Structured({ blocks, report }: { blocks: string[]; report: Schema }) {
  const { counts, rows } = report
  const [all, expand] = useState(false)
  return <>
    <p>Čitelné bloky JSON-LD · {blocks.length - report.invalid}</p>
    <ul className="flex flex-wrap gap-1">{[...counts].map(([type,count]) =>
      <li className="rounded bg-muted px-2 py-1 text-xs" key={type}>{type} · {count}</li>)}</ul>
    <ol className="divide-y divide-border">
      {rows.slice(0, all ? rows.length : 6).map(({ depth, block, label, evidence },i) =>
        <li className="py-2" key={i} style={{ paddingInlineStart: Math.min(depth,5) * 10 }}>
          <details>
            <summary className="cursor-pointer">{label}</summary>
            <p className="mt-2 text-xs">Výběr z JSON-LD · blok {block + 1} · zkráceno a maskováno</p>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence}</pre>
          </details>
        </li>)}
    </ol>
    {rows.length > 6 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Zobrazit všechny položky · ' + rows.length}</button>}
    <p className="text-xs text-muted-foreground">Platná syntaxe nezaručuje správnost obsahu ani rozšířený výsledek ve vyhledávání.</p>
    {counts.has('Offer') && <button className="block underline" onClick={() => jump('offers')}>Přejít na porovnání cen</button>}
  </>
}
