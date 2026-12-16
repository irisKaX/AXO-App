import { jump } from './ProfileCard'
import { Scroll } from './Check'
import { safe, scalar, type Schema } from './schema'

// Offers and their prices are compared in Ceny a platnost nabídek; here only their count, never the comparison again.
const priced = new Set(['Offer', 'AggregateOffer', 'UnitPriceSpecification', 'PriceSpecification'])
const fields = ['name','description','url','price','priceCurrency','validFrom','validThrough','availability','position','item']

/** #86: an overview by @type with readable values; the masked JSON-LD excerpt on request. */
export function Structured({ blocks, report }: { blocks: string[]; report: Schema }) {
  const { counts, rows } = report
  const types = [...counts.keys()]
  return <>
    <p>Čitelné bloky JSON-LD · {blocks.length - report.invalid}{report.invalid > 0 && ' · neplatné ' + report.invalid}</p>
    {types.length ? <Scroll label="Strukturovaná data podle typu">
      <ul className="divide-y divide-border px-2">
        {types.map(type => {
          const items = rows.filter(r => r.types[0] === type)
          return <li key={type} className="py-2">
            <details>
              <summary className="cursor-pointer"><b>{type}</b> · {counts.get(type)}</summary>
              {priced.has(type) ? <p className="text-xs">Hodnoty nabídek porovnává sekce Ceny a platnost nabídek.</p>
                : <ul className="space-y-2 pt-2">{items.slice(0,20).map((row,i) => <li key={i} className="rounded bg-muted p-2 text-xs">
                  <dl>{fields.map(key => {
                    const value = safe(scalar(row.entity[key])).replace(/<[^>]*>/g,' ').trim()
                    return value && <div key={key}><dt className="inline font-medium">{key}</dt> <dd className="inline">· {value.slice(0,160)}</dd></div>
                  })}</dl>
                  <details><summary className="cursor-pointer">Zdrojový JSON-LD · blok {row.block + 1} · zkráceno a maskováno</summary>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{row.evidence}</pre></details>
                </li>)}
                {items.length > 20 && <li className="text-xs">Dalších {items.length - 20} položek najdete v Page Inspectoru.</li>}</ul>}
            </details>
          </li>
        })}
      </ul>
    </Scroll> : <p>Ve snímku nejsou doložené typy JSON-LD.</p>}
    <p className="text-xs text-muted-foreground">Platná syntaxe nezaručuje správnost obsahu ani rozšířený výsledek ve vyhledávání.</p>
    {counts.has('Offer') && <button className="block underline" onClick={() => jump('offers')}>Přejít na porovnání cen</button>}
  </>
}
