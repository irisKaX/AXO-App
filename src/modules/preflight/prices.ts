import { covered } from '../../core/collector/coverage'
import type { OfferCard, PageMetadata } from '../../core/bridge/bridge'
import { visibleValidity } from '../../core/collector/profile'
import { list, scalar, safe, type Schema } from './schema'
import { declaredVariant, domPrices, normalized, productKey, type Entity } from './variants'

// A cut in a different area must not erase a proven price conflict. Old partial
// captures have no proof of coverage, so they cannot establish uniqueness.
export function priceCoverage(complete: boolean, d?: PageMetadata['diagnostics']) {
  const offers = d?.coverage?.offers
  // Local cuts (e.g. features) do not hide another card or make the product identity ambiguous.
  const identities = offers?.state === 'complete' || (offers?.state === 'partial' && offers.reason === 'detail')
  return identities && covered(d,'structured') && !d?.invalidJson && !d?.offers?.omitted &&
    !d?.incomplete?.includes('structured') && (offers?.state === 'partial' ||
      (d?.offerCardsComplete !== false && (complete || d?.offerCardsComplete === true)))
}

export function cardPricesComplete(card: OfferCard) {
  return !card.coverage || (card.coverage.prices.state === 'complete' && card.coverage.priceNotes.state !== 'partial' &&
    card.coverage.lines.state !== 'partial')
}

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

function identity(product: Entity, rows: Row[], card: OfferCard, prices: WebPrice[], uniqueName:boolean) {
  if (!card.visible) return
  const keys = (['sku','productID'] as const).filter(k => card[k] && product[k] != null)
  if (keys.length) return keys.every(k => scalar(product[k]) === card[k]) ? keys.join(' + ') : undefined
  if (card.id && scalar(product['@id']) === '#' + card.id) return '@id'
  if (product.sku != null || product.productID != null || card.sku || card.productID) return
  const key = productKey(card.title)
  if (!uniqueName || !key || key !== productKey(scalar(product.name))) return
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
  return 'jednoznačný název na stránce'
}

// Keep audience, commitment and duration qualifiers. Strip only price wording and the
// product's own name. The first-period promotion on the card does not apply to a struck price.
function qualifiers(text: string, product: string, struck = false) {
  const title = productKey(product)
  let rest = normalized(text)
  if (title && productKey(text).startsWith(title + ' ')) rest = productKey(text).slice(title.length)
  const addOn = title.split(' + ').at(-1)
  if (addOn && addOn !== title) rest = rest.replace(addOn + ' za ', 'za ').replace(/za \d+(?:[,.]\d+)? kč (?=na první měsíc)/g,'')
  if (struck) rest = rest.replace(/na první měsíc|(?:na )?prvních \d+ měsíců/g,'')
  return rest.replace(/sleva z (?:běžné|standardní) ceny(?: o2\s*spolu)?(?: \d+(?:[,.]\d+)? kč)?/g,'')
    .replace(/samostatně|bez (?:balíčku )?o2\s*spolu|(?:v (?:rámci )?balíčku |v |s )?o2\s*spolu/g,'')
    .replace(/běžná|akční|standardní|zvýhodněná|cena|měsíčně|ročně|za měsíc|za rok|na měsíc/g,'')
    .replace(/[\s.,;·–—():-]+/g,' ').trim()
}

function compatible(card: OfferCard, row: Row, p: WebPrice) {
  const v = row.variant
  if (p.ambiguous || !p.visible || !p.money || p.money.currency !== row.currency || p.period === '?' || v.period === '?' ||
      (p.period && v.period && p.period !== v.period)) return false
  if (sameTerms(card,row,p)) return true
  // #86: the card's price notes describe the current (promotional) price. A struck original keeps only its own label.
  const notes = p.struck ? '' : normalized(card.priceNotes.join(' '))
  const terms = visibleValidity(notes)?.text === notes ? '' : notes
  return qualifiers(p.label + ' ' + terms,row.product,p.struck) ===
    qualifiers([row.entity.name,row.entity.description].map(scalar).join(' '),row.product)
}

// #86: why a missing plan could not be completed from the card, per DOM price with the same amount.
// Equal amounts alone never decide the plan; each blocking condition is named with both sides.
function unplanned(card: OfferCard, row: Row, prices: WebPrice[]) {
  const v = row.variant
  const head = 'Balíček (samostatně / O2 Spolu) není v JSON-LD uveden'
  if (!v.unqualified) return head + ' a název nabídky obsahuje další podmínky, které karta nedokládá.'
  const same = prices.filter(p => p.money?.value === row.value && p.money?.currency === row.currency)
  if (!same.length) return head + ' a na kartě není cena ' + row.price + ' ' + row.currency + '.'
  const name = qualifiers([row.entity.name,row.entity.description].map(scalar).join(' '),row.product)
  const notes = normalized(card.priceNotes.join(' '))
  const reasons = same.map(p => {
    const where = 'karta ' + [p.plan || 'balíček neuveden', p.struck ? 'přeškrtnutá' : '', p.text].filter(Boolean).join(' ')
    if (!p.visible) return where + ': cena není viditelná'
    if (p.ambiguous) return where + ': popisek ceny určuje více balíčků nebo rolí'
    if (!p.plan) return where + ': u ceny není uveden balíček'
    if (p.period === '?' || v.period === '?' || (p.period && v.period && p.period !== v.period))
      return where + ': jiné období účtování (karta ' + (p.period || 'neuvedeno') + ', JSON-LD ' + (v.period || 'neuvedeno') + ')'
    const own = p.struck ? '' : visibleValidity(notes)?.text === notes ? '' : notes
    const web = qualifiers(p.label + ' ' + own,row.product,p.struck)
    if (!sameTerms(card,row,p) && web !== name) return where + ': jiné podmínky (karta „' + (web || 'bez podmínek') + '“, JSON-LD „' + (name || 'bez podmínek') + '“)'
    if (p.struck && !p.role) return where + ': u přeškrtnuté ceny není doložena role (aktuální cena není nižší)'
    if (p.role && p.role !== v.role) return where + ': jiná role ceny (karta ' + p.role + ', JSON-LD ' + v.role + ')'
    return ''
  })
  const plans = new Set(same.filter((_,i) => !reasons[i]).map(p => p.plan))
  if (plans.size > 1) return head + ' a stejná částka je na kartě u více balíčků.'
  return head + '. Stejná částka na kartě nestačí: ' + reasons.filter(Boolean).join('; ') + '.'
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
  const names = report.rows.filter(r => r.types.some(t => productTypes.has(t)) || r.types.includes('ProductGroup') && !list(r.entity.hasVariant).length)
    .map(r => productKey(scalar(r.entity.name)))
  for (const [product,family] of families) {
    const key = productKey(scalar(product.name))
    const uniqueName = !!key && names.filter(n => n === key).length === 1 &&
      web.filter(w => w.card.visible && productKey(w.card.title) === key).length === 1
    const candidates = web.flatMap(({ card,prices }) => {
      const proof = identity(product,family,card,prices,uniqueName)
      return proof ? [{ card,proof,prices }] : []
    })
    for (const { card } of candidates) {
      if (used.has(card)) ambiguous.add(card)
      used.add(card)
    }
    if (candidates.length === 1) links.set(product,candidates[0])
  }
  // Resolve the missing plan before testing uniqueness. Otherwise an inferred and an
  // explicit declaration could both claim the same variant.
  const resolved = rows.map(row => {
    const link = row.owner && links.get(row.owner)
    const { card, proof, prices = [] } = link && !ambiguous.has(link.card) ? link : {}
    const v = row.variant
    // #86: a card with protected parts (a script, style, template or form inside it) is still comparable: the Collector
    // reads each price, label and note on its own and withholds any that are protected, so only public text is used.
    const shown = card && simpleOffer(row) && !v.ambiguous && row.value !== undefined
      ? prices.filter(p => compatible(card,row,p)) : []
    const same = shown.filter(p => p.money?.value === row.value && (p.role === v.role || (!p.role && !p.struck)))
    const plans = new Set(same.map(p => p.plan))
    const plan = v.plan || (v.role && v.unqualified && plans.size === 1 ? same[0].plan : '')
    const variant = { ...v, plan, ...(plan !== v.plan && { inferred:{ plan:true } }) }
    return { ...row, variant, card, proof, shown }
  })
  // #86: the first condition that kept an offer from a verified comparison, named for the editor.
  function unmatched(row: typeof resolved[number], cell: WebPrice[], peers = 0) {
    const link = row.owner && links.get(row.owner)
    const v = row.variant
    if (!row.owner) return 'Nabídka v JSON-LD nepatří jednoznačně k jednomu produktu.'
    if (!link) return 'Produkt z JSON-LD nelze bezpečně přiřadit ke kartě na stránce (název nebo identifikátor není jedinečný).'
    if (ambiguous.has(link.card)) return 'Ke stejné kartě se hlásí více produktů z JSON-LD.'
    if (row.value === undefined) return 'Částka v JSON-LD není číslo.'
    if (!simpleOffer(row)) return 'Nabídka v JSON-LD má další podmínky (' + Object.keys(row.entity).filter(k => !offerFields.has(k)).slice(0,4).join(', ') + ').'
    if (v.ambiguous || !v.role) return 'Název nabídky v JSON-LD neurčuje, zda jde o běžnou, nebo akční cenu.'
    if (!v.plan) return unplanned(link.card, row, link.prices)
    if (!cell.length) return 'Na kartě chybí čitelná cena pro variantu ' + v.plan + ' · ' + v.role + ' se shodnými podmínkami.'
    if (cell.length > 1) return 'Na kartě je více cen pro variantu ' + v.plan + ' · ' + v.role + '.'
    if (peers !== 1) return 'Cenu na kartě lze přiřadit více nabídkám z JSON-LD.'
    if (!complete || report.invalid || !cardPricesComplete(link.card)) return 'Sběr stránky nebo JSON-LD není úplný.'
    const entry = cell[0]
    if (entry.struck) return 'Přeškrtnutá cena na kartě má jinou částku než nabídka v JSON-LD; přeškrtnutí samo nedokládá rozpor.'
    return 'Cenu na kartě nelze jednoznačně porovnat.'
  }
  return resolved.map(({ shown, ...row }) => {
    const { card, variant:v } = row
    const cell = v.plan && v.role ? shown.filter(p => p.plan === v.plan &&
      (p.role === v.role || !p.role && !p.struck)) : []
    const entry = cell.length === 1 ? cell[0] : undefined
    const peers = entry && resolved.filter(r => r.owner === row.owner && r.variant.plan === v.plan &&
      r.shown.includes(entry) && r.variant.role && (!entry.role || entry.role === r.variant.role))
    // A concealed alternative for the same variant leaves the pair ambiguous.
    const hiddenPeer = entry && card && card.prices.some(p => p.visible === false) && domPrices(card).some(p => !p.visible &&
      p.plan === v.plan && (!p.role || p.role === v.role) && compatible(card,row,{ ...p, visible:true }))
    const unique = peers?.length === 1 && !hiddenPeer
    // #74: one ordinary current price for an explicitly named plan can be
    // compared to its sole regular declaration even if the amount changed.
    const regular = entry && !entry.role && !entry.struck && v.role === 'Běžná' &&
      !card?.prices[entry.index].old && resolved.filter(r => r.owner === row.owner && r.variant.plan === v.plan).length === 1
    const compared = complete && !report.invalid && card && cardPricesComplete(card) && entry?.money && unique &&
      (entry.money.value === row.value || ((entry.role === v.role || regular) && !v.inferred))
      ? { same:entry.money.value === row.value, web:entry.text, terms:entry.label, index:entry.index, struck:entry.struck,
          basis:(v.inferred ? 'částka' : 'podmínky') as 'částka' | 'podmínky' } : undefined
    return { ...row, compared, ...(compared ? {} : { why:hiddenPeer ? 'Karta obsahuje další skrytou cenu stejné varianty.' : unmatched({ ...row, shown }, cell, peers?.length) }) }
  })
}
export type PriceRow = ReturnType<typeof priceRows>[number]

// Carry the link to the exact DOM price. An equal amount in a different period is not evidence.
export function cardPrices(card: OfferCard, rows: PriceRow[]) {
  return domPrices(card).map(p => {
    if (p.role || !p.visible || p.struck || !p.money || p.ambiguous) return p
    const same = rows.filter(r => r.card === card && r.compared && !r.compared.struck && r.compared.index === p.index)
    if (same.length !== 1) return p
    return { ...p, role:same[0].variant.role, inferred:{ role:true, byAmount:same[0].compared?.same } }
  })
}
