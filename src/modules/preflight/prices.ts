import type { OfferCard } from '../../core/bridge/bridge'
import { visibleValidity } from '../../core/collector/profile'
import { list, scalar, safe, type Schema } from './schema'
import { declaredVariant, domPrices, normalized, productKey, type Entity } from './variants'

export const productTypes = new Set(['Product', 'ProductModel', 'IndividualProduct', 'Service', 'SomeProducts'])

// Follow only explicit graph edges. A shared offer or conflicting reverse reference has no unique owner.
function ownership(report: Schema) {
  const owners = new Map<Entity, Set<Entity>>()
  const products = report.rows.filter(r => r.types.some(t => productTypes.has(t)) ||
    (r.types.includes('ProductGroup') && !list(r.entity.hasVariant).length))
  const valid = new Set(products.map(r => r.entity).filter(p => report.resolve(p) === p))
  for (const product of valid) {
    const stack = list(product.offers).slice()
    while (stack.length) {
      const offer = report.resolve(stack.pop())
      if (!offer || owners.get(offer)?.has(product)) continue
      if (!owners.has(offer)) owners.set(offer,new Set())
      owners.get(offer)!.add(product)
      for (const child of list(offer.offers)) stack.push(child)
    }
  }
  return (offer: Entity) => {
    if (report.resolve(offer) !== offer) return
    const parents = new Set(owners.get(offer))
    for (const ref of list(offer.itemOffered)) {
      const product = report.resolve(ref)
      if (!product || !valid.has(product)) return
      parents.add(product)
    }
    if (parents.size === 1) return [...parents][0]
  }
}

function declarations(report: Schema) {
  const ownerFor = ownership(report)
  return report.rows.filter(r => r.types.includes('Offer') || r.types.includes('AggregateOffer'))
    .flatMap(({ entity, types, block, evidence }) => {
      const owner = ownerFor(entity)
      const specs = list(entity.priceSpecification).map(report.resolve)
      const aggregate = types.includes('AggregateOffer')
      const sources = specs.filter(spec => spec?.price != null)
      if (!sources.length) sources.push(specs.length === 1 ? specs[0] : undefined)
      else if (entity.price != null) sources.unshift(undefined)
      return sources.map(spec => {
        const price = scalar(spec?.price ?? entity.price)
        const currency = scalar(spec?.priceCurrency ?? entity.priceCurrency)
        const value = /^\d+(?:\.\d{1,2})?$/.test(price) && Number.isFinite(Number(price)) ? Number(price) : undefined
        return { owner, entity, block, evidence, price:safe(price), currency:safe(currency), spec, aggregate,
          product:safe(scalar(owner?.name)), variant:declaredVariant(entity,spec), value,
          direct:types.includes('Offer') && !specs.length }
      })
    })
}
type Row = ReturnType<typeof declarations>[number]
type WebPrice = ReturnType<typeof domPrices>[number]

// Unknown conditions cannot be treated as unconditional offers.
const offerFields = new Set(['@id','@type','@context','name','description','url','availability','price','priceCurrency',
  'validFrom','validThrough','priceValidUntil'])
export const simpleOffer = (row: Row) => row.direct && Object.keys(row.entity).every(k => offerFields.has(k))

function sameTerms(card: OfferCard, row: Row, entry: WebPrice) {
  const { owner, entity, variant } = row
  if (!owner || !simpleOffer(row) || !variant.plan || !variant.role || variant.ambiguous ||
      !entry.visible || entry.struck || !entry.period || entry.period === '?' || entry.period !== variant.period ||
      entry.plan !== variant.plan || entry.role !== variant.role || normalized(entry.label) !== normalized(scalar(entity.name))) return false
  if (normalized(card.subtitle) !== normalized(scalar(owner.description))) return false
  const notes = normalized(card.priceNotes.join(' '))
  const period = visibleValidity(notes)
  if ((period && period.text === notes ? '' : notes) !== normalized(scalar(entity.description))) return false
  return !['mpn','model','color','size'].some(k => owner[k] != null)
}

// Only known price labels may corroborate a link when the names differ.
// Unrecognised qualifiers (audience, commitment, duration…) require exact terms.
export function basicLabels(card: OfferCard, row: Row, entry: WebPrice) {
  function plainLabel(value: string) {
    const key = productKey(scalar(row.owner?.name))
    const label = normalized(value).startsWith('o2 spolu') ? normalized(value) : productKey(value)
    const rest = key && label.startsWith(key + ' ') ? label.slice(key.length) : label
    return !rest.replace(/sleva z (?:běžné|standardní) ceny(?: o2\s*spolu)?(?: \d+(?:[,.]\d+)? Kč)?/gi,'')
      .replace(/samostatně|bez (?:balíčku )?o2\s*spolu|(?:v rámci balíčku |v |s )?o2\s*spolu/g,'')
      .replace(/běžná|akční|standardní|zvýhodněná|cena|měsíčně|ročně|za měsíc|za rok/g,'')
      .replace(/[\s.·–—():-]/g,'')
  }
  return simpleOffer(row) && !card.priceNotes.length && [entry.label,scalar(row.entity.name),scalar(row.entity.description)].every(plainLabel)
}

function identity(product: Entity, rows: Row[], card: OfferCard, prices: WebPrice[]) {
  if (!card.visible) return
  const keys = (['sku','productID'] as const).filter(k => card[k] && product[k] != null)
  if (keys.length) return keys.every(k => scalar(product[k]) === card[k]) ? keys.join(' + ') : undefined
  if (card.id && scalar(product['@id']) === '#' + card.id) return '@id'
  if (product.sku != null || product.productID != null || card.sku || card.productID) return
  const key = productKey(card.title)
  if (!key || key !== productKey(scalar(product.name))) return
  for (const row of rows) {
    const v = row.variant
    if (!simpleOffer(row) || v.ambiguous || !v.role || row.value === undefined) continue
    for (const p of prices) {
      if (!p.visible || !p.money || row.currency !== p.money.currency) continue
      if (sameTerms(card,row,p)) return 'název a podmínky'
      if (!basicLabels(card,row,p) || !p.plan || (v.plan ? p.plan !== v.plan : !v.unqualified || p.plan !== 'Samostatně') ||
          (p.role && p.role !== v.role) || (p.struck && !p.role) || p.period !== v.period || p.period === '?') continue
      if (p.money.value === row.value) return 'název, částka, měna a varianta'
    }
  }
}

// Link products independently from verifying a price. Never break ties by DOM or graph order.
export function priceRows(cards: OfferCard[] = [], report: Schema, complete: boolean) {
  const rows = declarations(report)
  const families = new Map<Entity,Row[]>()
  for (const row of rows) if (row.owner) {
    if (!families.has(row.owner)) families.set(row.owner,[])
    families.get(row.owner)!.push(row)
  }
  const web = cards.map(card => ({ card, prices:domPrices(card) }))
  const links = new Map<Entity,{ card:OfferCard; proof:string; prices:WebPrice[] }>()
  const used = new Set<OfferCard>()
  const ambiguous = new Set<OfferCard>()
  for (const [product,family] of families) {
    const candidates = web.flatMap(({ card,prices }) => {
      const proof = identity(product,family,card,prices)
      return proof ? [{ card,proof,prices }] : []
    })
    for (const { card } of candidates) {
      if (used.has(card)) ambiguous.add(card)
      used.add(card)
    }
    if (candidates.length === 1) links.set(product,candidates[0])
  }
  // #74 (real O2 data): product identity is independent of any price. Without identifiers, a visible card and a
  // product link only when their names agree after removing the brand prefix and exactly one of each has that name.
  const anonymous = (o: { sku?: unknown; productID?: unknown }) => o.sku == null && o.productID == null
  const named = (key: string) => key ? {
    products:[...families.keys()].filter(p => productKey(scalar(p.name)) === key),
    cards:web.filter(w => w.card.visible && productKey(w.card.title) === key),
  } : undefined
  for (const product of families.keys()) {
    if (links.has(product) || !anonymous(product)) continue
    const match = named(productKey(scalar(product.name)))
    const only = match?.cards[0]
    if (match?.products.length !== 1 || match.cards.length !== 1 || !only || used.has(only.card) || !anonymous(only.card)) continue
    used.add(only.card)
    links.set(product,{ ...only, proof:'jednoznačný název na stránce' })
  }
  return rows.map(row => {
    const family = row.owner && families.get(row.owner)
    const link = row.owner && links.get(row.owner)
    const { card, proof, prices = [] } = link && !ambiguous.has(link.card) ? link : {}
    const v = row.variant
    const period = (a: string, b: string) => a !== '?' && b !== '?' && (a === b || !a || !b)
    const shown = card && !card.partial ? prices.filter(p => p.visible && p.money && p.money.currency === row.currency) : []
    // A plan the declaration leaves open is completed only from the same visible card, when every visible price
    // with the declared amount agrees on it. Qualified or conditional declarations are never completed.
    const same = simpleOffer(row) && !v.ambiguous && row.value !== undefined ? shown.filter(p => p.money!.value === row.value &&
      (!p.role || !v.role || p.role === v.role) && (!p.plan || !v.plan || p.plan === v.plan) && period(p.period,v.period)) : []
    const only = (values: string[]) => new Set(values).size === 1 && values[0] ? values[0] : ''
    // Only the plan is completed, and only for a declaration with its own price role.
    const plan = v.plan || (v.role && v.unqualified && same.length && same.every(p => p.plan) ? only(same.map(p => p.plan)) : '')
    const role = v.role
    const variant = { ...v, plan, ...(plan !== v.plan && { inferred:{ plan:true } }) }
    // The price shown for the same variant: the only visible price of that plan whose role agrees or is not stated.
    const cell = plan && role ? shown.filter(p => p.plan === plan && (p.role === role || !p.role && !p.struck) && period(p.period,v.period)) : []
    // Audience or commitment terms ("pro nové zákazníky", "se závazkem") must be the same on both sides.
    const terms = (text: string) => [...new Set(normalized(text).match(/\bpro (?:nov|stávaj|student|senior|firm|rodin)\p{L}*(?: \p{L}+)?|\b(?:se závazkem|bez závazku)/gu) ?? [])].sort().join()
    const entry = cell.length === 1 && terms(cell[0].label + ' ' + card!.priceNotes.join(' ')) ===
      terms([row.entity.name, row.entity.description, row.spec?.name].map(scalar).join(' ')) ? cell[0] : undefined
    const unique = family?.filter(r => r !== row && r.variant.plan === v.plan && r.variant.role === v.role &&
      r.value !== undefined && simpleOffer(r)).length === 0
    const compared = complete && !report.invalid && card && entry?.money && row.value !== undefined && !v.ambiguous && unique && simpleOffer(row) &&
      // A struck reference price corroborates an equal declaration; it cannot prove a different one wrong.
      (!entry.struck || entry.money.value === row.value)
      ? { same:entry.money.value === row.value, web:entry.text, terms:entry.label,
          basis:(variant.inferred ? 'částka' : 'podmínky') as 'částka' | 'podmínky' } : undefined
    return { ...row, variant, card, proof, compared }
  })
}
export type PriceRow = ReturnType<typeof priceRows>[number]

// #74: the visible prices of a linked card, with a role or plan the card leaves open completed from the one linked
// declaration that has the same plan or role, amount and currency. Present them instead of bare domPrices(card).
export function cardPrices(card: OfferCard, rows: PriceRow[]) {
  return domPrices(card).map(p => {
    if ((p.role && p.plan) || !p.money || p.struck) return p
    const same = rows.filter(r => r.card === card && r.compared?.same && r.value === p.money!.value && r.currency === p.money!.currency &&
      (!p.plan || r.variant.plan === p.plan) && (!p.role || r.variant.role === p.role))
    const role = new Set(same.map(r => r.variant.role)), plan = new Set(same.map(r => r.variant.plan))
    if (role.size !== 1 || plan.size !== 1) return p
    return { ...p, role:[...role][0], plan:[...plan][0], inferred:{ ...(!p.role && { role:true }), ...(!p.plan && { plan:true }) } }
  })
}
