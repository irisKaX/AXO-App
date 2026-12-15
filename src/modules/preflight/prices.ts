import type { OfferCard } from '../../core/bridge/bridge'
import { visibleValidity } from '../../core/collector/profile'
import { parsePrice } from '../../tools/seo/structuredDataAnalysis'
import { list, scalar, safe, type Schema } from './schema'

type Entity = Record<string,unknown>
const normalized = (s: string) => s.normalize('NFC').replace(/\s+/gu,' ').trim().toLowerCase()
const periodicity = (s: string) => s.match(/měsíčně|ročně|týdně|jednorázově|za měsíc|za rok|za týden/gu) ?? []
const kind = (s: string) => s.match(/akční|běžná|standardní|následná|zvýhodněná/gu) ?? []

// A name/price similarity score is useful when exploring Inspector, but cannot prove a
// violation. Require an unambiguous product, identical explicit terms, period and role.
function sameTerms(card: OfferCard, product: Entity, offer: Entity, label: string) {
  const conditions = normalized(label)
  if (!conditions || conditions !== normalized(scalar(offer.name)) ||
      periodicity(conditions).length !== 1 || kind(conditions).length !== 1) return false
  if (normalized(card.subtitle) !== normalized(scalar(product.description))) return false
  const notes = normalized(card.priceNotes.join(' '))
  const period = visibleValidity(notes)
  const terms = period && period.text === notes ? '' : notes
  if (terms !== normalized(scalar(offer.description))) return false
  if (['sku','productID','mpn','model','color','size'].some(k => product[k] != null && scalar(product[k]) !== card.id)) return false
  if (['eligibleQuantity','eligibleDuration','eligibleRegion','eligibleCustomerType','itemOffered','priceType','billingDuration','unitCode']
    .some(k => offer[k] != null)) return false
  return true
}

export function priceRows(cards: OfferCard[] | undefined, report: Schema, complete: boolean) {
  const products = report.rows.filter(r => r.types.includes('Product') || r.types.includes('Service') ||
    (r.types.includes('ProductGroup') && !list(r.entity.hasVariant).length))
  const declared = report.rows.filter(r => r.types.includes('Offer') || r.types.includes('AggregateOffer'))
  const names = new Map<string,number>()
  const terms = new Map<Entity,Map<string,number>>()
  const byName = new Map<string,OfferCard | null>()
  for (const card of cards ?? []) {
    const key = normalized(card.title)
    byName.set(key,byName.has(key) ? null : card)
  }
  const owners = new Map<Entity,Entity[]>()
  for (const { entity } of products) {
    const name = normalized(scalar(entity.name))
    names.set(name,(names.get(name) ?? 0) + 1)
    const conditions = new Map<string,number>()
    terms.set(entity,conditions)
    for (const ref of list(entity.offers)) {
      const offer = report.resolve(ref)
      if (!offer) continue
      const term = normalized(scalar(offer.name))
      conditions.set(term,(conditions.get(term) ?? 0) + 1)
      if (!owners.has(offer)) owners.set(offer,[])
      owners.get(offer)!.push(entity)
    }
  }
  return declared.map(({ entity, types, block, evidence }) => {
    const parents = owners.get(entity)
    const product = parents?.length === 1 ? parents[0] : undefined
    const name = normalized(scalar(product?.name))
    const card = name && names.get(name) === 1 ? byName.get(name) ?? undefined : undefined
    const specs = list(entity.priceSpecification).map(report.resolve)
    const spec = specs.length === 1 ? specs[0] : undefined
    const price = scalar(entity.price ?? spec?.price)
    const currency = scalar(entity.priceCurrency ?? spec?.priceCurrency)
    const row = { card, owner: product, entity, block, evidence, price: safe(price), currency: safe(currency), spec, product: safe(scalar(product?.name)) }
    const matches = card?.prices.filter(p => normalized(p.label) === normalized(scalar(entity.name)))
    const entry = matches?.length === 1 ? matches[0] : undefined
    const amount = entry?.current.trim().match(/^(\d+(?:[ .\u00a0]\d{3})*(?:[,.]\d{1,2}|,-)?)\s*(Kč|CZK|€|EUR|USD|GBP)$/i)
    const unit = amount?.[2].toUpperCase()
    const iso = unit === 'KČ' ? 'CZK' : unit === '€' ? 'EUR' : unit
    if (!complete || report.invalid || !types.includes('Offer') || !product || !card?.visible || card.partial || !entry?.visible || !sameTerms(card,product,entity,entry.label) ||
        report.resolve(entity) !== entity || report.resolve(product) !== product ||
        names.get(name) !== 1 || terms.get(product)?.get(normalized(entry.label)) !== 1 ||
        specs.length > 0 || !/^\d+(?:\.\d{1,2})?$/.test(price) || !amount || currency !== iso) {
      return { ...row, compared: undefined }
    }
    const value = parsePrice(amount[1])
    return { ...row, compared: value === undefined ? undefined : { same: value === Number(price), web: entry.current, terms: entry.label } }
  })
}
