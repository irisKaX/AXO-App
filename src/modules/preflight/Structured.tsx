import { useMemo, useState } from 'react'
import { jump } from './ProfileCard'

// Project only the fields used in the tree. Never insert script markup or expose an entire
// arbitrary payload. Keep block order and nesting, including references without their own @type.
function tree(blocks: string[]) {
  const counts = new Map<string, number>()
  const rows: { label: string; block: number; depth: number; evidence: string }[] = []
  blocks.forEach((source, block) => {
    let root: unknown
    try { root = JSON.parse(source) } catch { return }
    const stack = [{ node: root, depth: 0, relation: '' }]
    while (stack.length) {
      const { node, depth, relation } = stack.pop()!
      if (!node || typeof node !== 'object') continue
      const entity = node as Record<string,unknown>
      const types = [entity['@type']].flat().filter((t): t is string => typeof t === 'string' && !!t.trim())
        .map(t => t.replace(/^https?:\/\/schema\.org\//i,'').slice(0,100))
      const reference = typeof entity['@id'] === 'string'
      const show = !!types.length || reference
      if (show) {
        for (const type of new Set(types)) counts.set(type,(counts.get(type) ?? 0) + 1)
        const fields: Record<string,string | number> = {}
        for (const key of ['@id','name','price','lowPrice','highPrice','priceCurrency','validFrom','validThrough','priceValidUntil']) {
          const value = entity[key]
          if (typeof value === 'string') fields[key] = value.replace(/[?#].*$/s, '…').replace(/(https?:\/\/)[^/]*@/gi,'$1').slice(0,300)
          if (typeof value === 'number') fields[key] = value
        }
        const label = [relation, types.join(', ') || '@id', fields.name ?? fields['@id'], fields.price, fields.priceCurrency]
          .filter(v => v !== undefined && v !== '').join(' · ')
        rows.push({ block, depth, label, evidence: JSON.stringify({ ...(types.length && { '@type': types }), ...fields },null,2) })
      }
      for (const [key, child] of Object.entries(entity).reverse()) {
        if (key === '@context' || typeof child !== 'object' || !child) continue
        stack.push({ node: child, depth: depth + Number(show), relation: Array.isArray(node) ? relation :
          /^(offers|hasVariant|isVariantOf|priceSpecification|itemOffered|mainEntity|itemListElement)$/.test(key) ? key : '' })
      }
    }
  })
  return { counts, rows }
}

export function Structured({ blocks }: { blocks: string[] }) {
  const { counts, rows } = useMemo(() => tree(blocks), [blocks])
  const [all, expand] = useState(false)
  return <>
    <p>Čitelné bloky JSON-LD · {blocks.length}</p>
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
