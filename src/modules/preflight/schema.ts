type Entity = Record<string,unknown>
const object = (v: unknown): v is Entity => !!v && typeof v === 'object' && !Array.isArray(v)
export const scalar = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
export const list = (v: unknown) => Array.isArray(v) ? v : v == null ? [] : [v]
export const safe = (v: string) => v.replace(/[?#].*$/s, '…').replace(/(https?:\/\/)[^/]*@/gi,'$1').slice(0,300)
type Row = { label: string; block: number; depth: number; evidence: string; types: string[]; entity: Entity }

// Keep each occurrence, including bare @id references. Use local labels to show relationships
// without exposing URL parameters or fragments. Invalid blocks have no displayable source.
export function schema(blocks: string[]) {
  const counts = new Map<string, number>()
  const roots: unknown[] = []
  const rows: Row[] = []
  const labels = new Map<string,string>()
  const definitions = new Map<string,Entity[]>()
  let invalid = 0, untyped = 0
  blocks.forEach((source, block) => {
    let root: unknown
    try { root = JSON.parse(source) } catch { invalid++; return }
    roots[block] = root
    const stack = [{ node: root, depth: 0, relation: '' }]
    while (stack.length) {
      const { node, depth, relation } = stack.pop()!
      if (Array.isArray(node)) {
        for (let i=node.length-1;i>=0;i--) stack.push({ node: node[i], depth, relation })
        continue
      }
      if (!object(node)) { if (!depth) untyped++; continue }
      const types = [...new Set(list(node['@type']).filter((t): t is string => typeof t === 'string' && !!t.trim())
        .map(t => safe(t.replace(/^https?:\/\/schema\.org\//i,''))))]
      const id = typeof node['@id'] === 'string' ? node['@id'] : ''
      if (!types.length && !node['@graph'] && !id && !depth) untyped++
      const show = !!types.length || !!id
      if (show) {
        for (const type of types) counts.set(type,(counts.get(type) ?? 0) + 1)
        const fields: Record<string,string | number> = {}
        if (id) {
          if (!labels.has(id)) labels.set(id,'@id ' + (labels.size + 1))
          fields['@id'] = labels.get(id)!
          if (types.length) {
            if (!definitions.has(id)) definitions.set(id,[])
            definitions.get(id)!.push(node)
          }
        }
        for (const key of ['name','price','lowPrice','highPrice','priceCurrency','validFrom','validThrough','priceValidUntil','unitCode','billingDuration']) {
          const value = node[key]
          if (typeof value === 'string') fields[key] = safe(value)
          if (typeof value === 'number') fields[key] = value
        }
        const label = [relation, types.join(', '), fields['@id'], fields.name, fields.price, fields.priceCurrency]
          .filter(v => v !== undefined && v !== '').join(' · ')
        rows.push({ block, depth, label, entity: node, types, evidence: JSON.stringify({ ...(types.length && { '@type': types }), ...fields },null,2) })
      }
      for (const [key, child] of Object.entries(node).reverse()) {
        if (key === '@context' || typeof child !== 'object' || !child) continue
        stack.push({ node: child, depth: depth + Number(show), relation:
          /^(offers|hasVariant|isVariantOf|priceSpecification|itemOffered|mainEntity|itemListElement)$/.test(key) ? key : '' })
      }
    }
  })
  const repeated = [...definitions].filter(([,values]) => values.length > 1)
  const conflicts = repeated.filter(([,values]) => ['name','price','priceCurrency'].some(key =>
    new Set(values.map(v => scalar(v[key])).filter(Boolean)).size > 1))
  const resolve = (v: unknown) => {
    if (!object(v)) return
    const refs = definitions.get(scalar(v['@id']))
    if (refs && refs.length !== 1) return
    return Object.keys(v).length === 1 && v['@id'] ? refs?.[0] : v
  }
  const missing = rows.filter(({ types, entity }) => {
    if (types.includes('Product') || types.includes('ProductGroup')) return !scalar(entity.name)
    if (types.includes('FAQPage')) return !list(entity.mainEntity).length
    if (types.includes('BreadcrumbList')) return !list(entity.itemListElement).length
    if (types.includes('Offer')) {
      const spec = list(entity.priceSpecification).map(resolve)
      return ![entity, ...spec].some(item => item && scalar(item.price) && scalar(item.priceCurrency ?? entity.priceCurrency))
    }
    return false
  })
  return { roots, counts, rows, invalid, untyped, missing, resolve,
    repeated: repeated.map(([id]) => labels.get(id)), conflicts: conflicts.map(([id]) => labels.get(id)) }
}
export type Schema = ReturnType<typeof schema>
