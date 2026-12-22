import { priceRows, productTypes, cardPrices, cardPricesComplete, type PriceRow } from '../../modules/preflight/prices'
import { productKey } from '../../modules/preflight/variants'
import { schema } from '../../modules/preflight/schema'
import type { OfferCard } from '../../core/bridge/bridge'
import { defaultZone } from '../../core/collector/profile'
import { periods, periodText, type Period } from '../../modules/preflight/periods'

type Timing = ReturnType<typeof periods>

/** match: values agree · mismatch: confirmed error · warning: advisory · review: inconclusive difference · unknown: not available or not comparable */
export type Status = 'match' | 'mismatch' | 'warning' | 'review' | 'unknown'
export type Check = { expired?: boolean; label: string; status: Status; web?: string; data?: string; note?: string }
type Entity = Record<string, unknown>

export type OfferView = {
  name: string
  price: string
  currency: string
  tags: string[]
  validThrough: string
  availability: string
  url: string
  entity: Entity
  checks: Check[]
}

export type PropertyView = { name: string; value: string; checks: Check[] }

export type ProductView = {
  key: string
  type: string
  name: string
  description: string
  group: string
  card?: OfferCard
  offers: OfferView[]
  properties: PropertyView[]
  checks: Check[]
  source: string
}

export type GroupView = { name: string; description: string; type: string; properties: PropertyView[]; variants: number; source: string }
export type OtherEntity = { type: string; name: string; entity: Entity; source: string }

export type Report = {
  products: ProductView[]
  groups: GroupView[]
  others: OtherEntity[]
  unmatchedCards: OfferCard[]
  blocks: string[]
  cardsAvailable: boolean
  counts: Record<Status, number>
}

const rank: Record<Status, number> = { unknown: 0, match: 1, review: 2, warning: 3, mismatch: 4 }

export function worst(checks: Check[]): Status {
  return checks.reduce<Status>((result, { status }) => rank[status] > rank[result] ? status : result,
    checks.length ? 'match' : 'unknown')
}

function isEntity(value: unknown): value is Entity {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function list(value: unknown): unknown[] {
  return value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]
}

function types(entity: Entity) {
  return list(entity['@type']).filter((type): type is string => typeof type === 'string')
    .map((type) => type.replace(/^https?:\/\/schema\.org\//i, ''))
}

export function plain(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (isEntity(value)) return plain(value.name ?? value['@value'] ?? value.value ?? value['@id'] ?? '')
  if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(', ')
  return ''
}

/** Text without markup, entities or repeated white space. */
export function cleanText(value: string) {
  if (!/[<&]/.test(value)) return value.replace(/\s+/g, ' ').trim()
  const document = new DOMParser().parseFromString(value, 'text/html')
  return (document.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function normalize(value: string) {
  return cleanText(value).toLowerCase().replace(/₂/g, '2').replace(/[  ]/g, ' ')
}

function formatPrice(value: number, currency = 'CZK') {
  return value.toLocaleString('cs-CZ') + (currency === 'CZK' ? ' Kč' : '')
}

function pageAddress(value: string) {
  try {
    const url = new URL(value)
    return `${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return ''
  }
}

// --- Facts: unambiguous numbers with a unit, found in text ------------------------------------------------

type Fact = { key: string; value: number }
const factLabels: Record<string, string> = {
  channels: 'Počet TV kanálů', sportChannels: 'Počet sportovních kanálů', devices: 'Počet zařízení',
  days: 'Počet dní', data: 'Objem dat (GB)', download: 'Rychlost stahování (Mb/s)', upload: 'Rychlost nahrávání (Mb/s)',
  speed: 'Rychlost (Mb/s)', minutes: 'Počet minut', sms: 'Počet SMS',
}

export function facts(value: string): Fact[] {
  const text = normalize(value).replace(/(\d)[ .](?=\d{3}\b)/g, '$1')
  const found: Fact[] = []
  const add = (key: string, number: string, scale = 1) => {
    const parsed = Number(number.replace(',', '.')) * scale
    if (Number.isFinite(parsed)) found.push({ key, value: parsed })
  }
  for (const match of text.matchAll(/(\d+)\s*\+?\s+sportovní\p{L}*\s+(?:tv\s+)?kanál/gu)) add('sportChannels', match[1])
  for (const match of text.matchAll(/(\d+)\s*\+?\s+(?:televizních\s+|tv\s+)?kanál/gu)) add('channels', match[1])
  for (const match of text.matchAll(/(\d+)\s+(?:zařízení|zařízeních)\b/gu)) add('devices', match[1])
  for (const match of text.matchAll(/(\d+)\s+(?:dní|dnů|dny|den)\b/gu)) add('days', match[1])
  for (const match of text.matchAll(/(\d+(?:,\d+)?)\s*gb\b(?!\/s)/gu)) add('data', match[1])
  for (const match of text.matchAll(/(\d+)\s+minut/gu)) add('minutes', match[1])
  for (const match of text.matchAll(/(\d+)\s+sms\b/gu)) add('sms', match[1])
  for (const match of text.matchAll(/(stahování|nahrávání)?[^\d]{0,12}?(\d+(?:,\d+)?)\s*(mb|gb)\/s/gu)) {
    const scale = match[3] === 'gb' ? 1000 : 1
    add('speed', match[2], scale)
    if (match[1]) add(match[1] === 'stahování' ? 'download' : 'upload', match[2], scale)
  }
  return found
}

function cardFacts(card: OfferCard) {
  const sources = [card.title, card.subtitle, ...card.features.filter(({ value }) => value).map(({ value, label }) => `${value} ${label}`),
    // Feature counters are read above; their rendered lines may still hold an animated intermediate value.
    ...card.lines.filter((line) => !/kč/i.test(line) && !card.features.some(({ label }) => label && line.includes(label)))]
  const result = new Map<string, Set<number>>()
  for (const { key, value } of sources.flatMap(facts)) {
    if (!result.has(key)) result.set(key, new Set())
    result.get(key)!.add(value)
  }
  return result
}

function compareFacts(text: string, web: Map<string, Set<number>> | undefined, prefix = ''): Check[] {
  const seen = new Set<string>()
  return facts(text).flatMap(({ key, value }): Check[] => {
    if (seen.has(`${key}:${value}`)) return []
    seen.add(`${key}:${value}`)
    const label = prefix + factLabels[key]
    const values = web?.get(key)
    const data = String(value)
    if (!web) return [{ label, status: 'unknown', data, note: 'Odpovídající karta na webu nebyla nalezena.' }]
    if (!values?.size) return [{ label, status: 'unknown', data, note: 'Na kartě tarifu tento údaj není uveden.' }]
    const visible = Array.from(values).join(', ')
    if (values.has(value)) return [{ label, status: 'match', web: visible, data }]
    if (key === 'speed') return [{ label, status: 'warning', web: visible, data, note: 'Hodnota se na kartě nevyskytuje.' }]
    return [{
      label, status: values.size === 1 ? 'mismatch' : 'warning', web: visible, data,
      note: values.size === 1 ? undefined : 'Karta uvádí více hodnot, porovnání není jednoznačné.',
    }]
  })
}

// --- Offers -----------------------------------------------------------------------------------------------

const availabilityValues = new Set(['InStock', 'OnlineOnly', 'InStoreOnly', 'LimitedAvailability', 'PreOrder', 'PreSale',
  'BackOrder', 'MadeToOrder', 'OutOfStock', 'SoldOut', 'Discontinued', 'Reserved'])

/**
 * #74: validity from documented bounds, evaluated in Europe/Prague (a date without time covers the whole day).
 * The shared evaluation supplies the severity, including future offers in a CMS preview.
 */
function checkValidity(label: string, fromValue: unknown, toValue: unknown, period: Period | undefined, timing: Timing): Check | undefined {
  const from = plain(fromValue), to = plain(toValue)
  if (!period) return undefined
  const { validity } = period
  const status = period.status === 'Varování' ? 'warning' : period.status === 'V pořádku' ? 'match' : 'unknown'
  const shown = (at: number) => new Date(at).toLocaleDateString('cs-CZ', { timeZone: defaultZone })
  const { starts, ends } = validity
  const data = [from && `od ${starts ? shown(starts.at) : from}`,
    to && `do ${ends ? shown(ends.dateOnly ? ends.at - 1 : ends.at) : to}`].filter(Boolean).join(' ')
  if (validity.problems.some(p => p.startsWith('invalid'))) return { label, status, data, note: 'Datum není ve formátu ISO 8601.' }
  if (validity.problems.includes('order')) return { label, status, data, note: 'Konec platnosti není po jejím začátku.' }
  const now = `vyhodnoceno k ${shown(timing.now)} (${defaultZone})`
  if (validity.state === 'ended') return { expired:true, label, status, data, note: `Platnost skončila, ${now}.` }
  if (validity.state === 'unknown') return { label, status: 'unknown', data: period.evidence, note: 'Platnost nelze ověřit.' }
  if (validity.state === 'future') return { label, status, data,
    note: `Nabídka začne platit ${shown(starts!.at)}. V CMS náhledu může být budoucí nabídka očekávaná.` }
  if (validity.state === 'active') return { label, status: 'match', data, note: validity.daysLeft === undefined
    ? 'Nabídka byla v době vyhodnocení platná.' : validity.daysLeft === 0 ? 'Nabídka je platná, končí dnes.' : `Nabídka je platná, končí za ${validity.daysLeft} d.` }
  return undefined
}

function analyzeOffers(rows: PriceRow[], card: OfferCard | undefined, pageUrl: string, timing: Timing) {
  const unavailable = !!card && (!cardPricesComplete(card) || !card.visible || card.prices.some(p => p.visible === false))
  if (unavailable) card = undefined
  const prices = card ? cardPrices(card,rows).filter(p => p.visible && p.money) : []
  const notes = card ? [...card.priceNotes, ...card.prices.map(({ label }) => label)].map(normalize) : []

  const views = rows.map((row): OfferView => {
    const { entity:offer, spec:specification, value:price, currency, variant } = row
    const name = cleanText(plain(specification?.name ?? offer.name) || plain(offer.description))
    const checks: Check[] = []

    if (price === undefined && !row.aggregate) {
      checks.push({ label: 'Cena', status: 'mismatch', data: plain(offer.price) || 'chybí', note: 'Offer musí obsahovat číselnou cenu.' })
    }
    if (!currency && !row.aggregate) checks.push({ label: 'Měna', status: 'mismatch', data: 'chybí', note: 'Chybí povinný údaj priceCurrency.' })
    const comparison = row.compared
    const decision = timing.priceStatus(row)
    const review = timing.reviews.get(row)
    const entry = comparison && prices.find(p => p.index === comparison.index && p.struck === comparison.struck)
    if (currency && entry?.money) {
      checks.push({ label:'Měna', status:currency === entry.money.currency ? 'match' : 'mismatch',
        web:entry.money.currency, data:currency })
    }

    const referenced = normalize(name).match(/sleva z (?:běžné )?ceny(?: o2 spolu)? ([\d\s]+)\s*kč/)?.[1]
    if (referenced) {
      const amount = Number(referenced.replace(/\s/g, ''))
      const referencePlan = variant.role === 'Běžná' && variant.plan === 'O2 Spolu' ? 'Samostatně' : variant.plan
      const related = rows.some(r => r !== row && r.variant.plan === referencePlan && referencePlan &&
        r.variant.role === 'Běžná' && r.currency === 'CZK' && r.value === amount && r.variant.period === variant.period)
      checks.push({ label:'Cena uvedená v názvu nabídky', status:related ? 'match' : 'warning', data:formatPrice(amount),
        note:related ? 'Odpovídá doložené běžné ceně produktu.' : 'Běžná cena stejné varianty není doložena.' })
    }

    const months = normalize(name).match(/prvních\s+(\d+)\s+měs/)?.[1]
    if (months && card) {
      const visible = notes.map((note) => note.match(/prvních\s+(\d+)\s+měs/)?.[1]).find(Boolean)
      checks.push(visible === undefined
        ? { label: 'Doba zvýhodnění', status: 'unknown', data: `${months} měsíců`, note: 'Karta dobu zvýhodnění neuvádí.' }
        : { label: 'Doba zvýhodnění', status: visible === months ? 'match' : 'mismatch', web: `${visible} měsíců`, data: `${months} měsíců` })
    }

    const period = checkValidity('Platnost nabídky (validFrom/validThrough)', offer.validFrom, offer.validThrough, timing.results.get(row), timing)
    const priceUntil = checkValidity('Platnost ceny (priceValidUntil)', specification?.validFrom,
      specification?.priceValidUntil ?? specification?.validThrough ?? offer.priceValidUntil, timing.pricePeriods.get(row), timing)
    for (const check of [period, priceUntil]) if (check) checks.push(check)

    const missingTerm = timing.missingTerms.get(row)
    if (missingTerm) checks.push({ label:'Termín akce', status:'unknown', note:missingTerm })
    const conflict = timing.conflicts.get(row)
    if (conflict) checks.push({ label:'Rozpor termínů', status:'warning', note:conflict })
    const availability = plain(offer.availability).replace(/^https?:\/\/schema\.org\//i, '')
    if (availability) {
      if (!availabilityValues.has(availability)) {
        checks.push({ label: 'Dostupnost', status: 'warning', data: availability, note: 'Hodnota není ze schema.org ItemAvailability.' })
      } else if (card?.visible) {
        const unavailable = ['OutOfStock', 'SoldOut', 'Discontinued'].includes(availability)
        checks.push({ label: 'Dostupnost', status: unavailable ? 'warning' : 'match', web: 'Karta je na webu zobrazena', data: availability,
          note: unavailable ? 'Strukturovaná data uvádí nedostupnost, karta je přitom zobrazena.' : undefined })
      }
    }

    const url = plain(offer.url)
    if (url) {
      checks.push(pageAddress(url) === pageAddress(pageUrl)
        ? { label: 'URL nabídky', status: 'match', web: pageUrl, data: url }
        : { label: 'URL nabídky', status: 'warning', web: pageUrl, data: url, note: 'Nabídka odkazuje na jinou stránku.' })
    }

    const label = 'Cena (' + (variant.plan === 'Samostatně' ? 'samostatně' : variant.plan || 'neurčený balíček') + ')'
    const range = [offer.lowPrice,offer.highPrice].map(plain).filter(Boolean).join(' – ')
    const data = price === undefined ? row.price || range : formatPrice(price,currency)
    // Report the observed numbers separately from a verified comparison of contract terms.
    checks.unshift(comparison
      ? { label, status:decision === 'Chyba' ? 'mismatch' : decision === 'Varování' ? 'warning' : comparison.same ? 'match' : 'review',
          web:comparison.web + (comparison.struck ? ' · přeškrtnutá' : ' · aktuální'), data,
          note:[review, row.card && !comparison.struck && timing.results.get(row.card)?.evidence,
            comparison.basis === 'částka' ? 'Balíček odvozen podle shodné částky na kartě.' :
            entry && 'inferred' in entry ? (entry.inferred.byAmount ? 'Role ceny odvozena podle částky v JSON-LD.' : 'Jediná běžná cena této varianty v JSON-LD.') : 'Platnost se posuzuje samostatně.'].filter(Boolean).join(' · ') }
      : { label, status:'unknown', data, note:unavailable ? 'Karta obsahuje chráněná nebo skrytá data.' :
          row.why || 'Není doložena jediná odpovídající cena se stejnou měnou, variantou a periodicitou.' })
    const tags = [variant.role ? variant.role + ' cena' : 'Role neověřena', variant.plan || 'Balíček neověřen',
      variant.period === '?' ? 'Nejasná periodicita' : variant.period].filter(Boolean)
    return {
      name, price:data, currency, tags,
      validThrough: plain(offer.validThrough ?? offer.priceValidUntil), availability, url, entity: offer, checks,
    }
  })

  const missing: Check[] = prices.filter(p => p.role && p.plan && !rows.some(r =>
    r.variant.plan === p.plan && r.variant.role === p.role)).map(p => ({
    label:'Viditelná cena (' + p.plan + ')', status:'warning', web:p.text, data:'chybí',
    note:'Odpovídající cenovou variantu se nepodařilo doložit.',
  }))
  return { views, missing }
}

// --- Report -----------------------------------------------------------------------------------------------

type Candidate = { entity: Entity; group?: Entity; source: string }

export function analyze(blocks: string[], cards: OfferCard[] | undefined, pageUrl: string, today = new Date(), complete = true): Report {
  const graph = schema(blocks)
  return analyzeGraph(blocks, cards, pageUrl, graph,
    periods(cards, priceRows(cards, graph, complete), pageUrl, 'Live Web', today.getTime()))
}

// The inspector owns the graph and its object-keyed price evidence for this capture.
export function analyzeGraph(blocks: string[], cards: OfferCard[] | undefined, pageUrl: string,
  graph: ReturnType<typeof schema>, timing: Timing): Report {
  const parsed = blocks.map((_,index) => graph.roots[index])
  const resolve = (value: unknown) => graph.resolve(value) ?? value
  const tariffs = new Map<Entity,PriceRow[]>()
  for (const row of timing.amounts) if (row.owner) {
    if (!tariffs.has(row.owner)) tariffs.set(row.owner,[])
    tariffs.get(row.owner)!.push(row)
  }

  const candidates: Candidate[] = []
  const groups: GroupView[] = []
  const others: OtherEntity[] = []
  const visited = new Set<Entity>()

  const properties = (entity: Entity) => list(entity.additionalProperty).map(resolve).filter(isEntity)
    .map((property) => ({ name: cleanText(plain(property.name)), value: cleanText(plain(property.value ?? property.description)) }))

  const walk = (value: unknown, source: string, top: boolean, group?: Entity): void => {
    if (Array.isArray(value)) return value.forEach((item) => walk(item, source, top, group))
    const entity = resolve(value)
    if (!isEntity(entity) || visited.has(entity)) return
    visited.add(entity)
    const entityTypes = types(entity)
    if (entityTypes.includes('ProductGroup')) {
      const variants = list(entity.hasVariant)
      groups.push({ name: cleanText(plain(entity.name)), description: cleanText(plain(entity.description)), type: 'ProductGroup',
        properties: properties(entity).map((property) => ({ ...property, checks: [] })), variants: variants.length, source })
      variants.forEach((variant) => walk(variant, source, false, entity))
      if (!variants.length && entity.offers) candidates.push({ entity, source })
      return
    }
    if (entityTypes.some((type) => productTypes.has(type))) {
      candidates.push({ entity, group, source })
      return
    }
    if (entity['@graph']) return walk(entity['@graph'], source, true)
    if (top && entityTypes.length) others.push({ type: entityTypes.join(', '), name: cleanText(plain(entity.name ?? entity.headline)), entity, source })
    for (const [key, child] of Object.entries(entity)) {
      if (key !== '@context') walk(child, source, false)
    }
  }
  parsed.forEach((value, index) => walk(value, JSON.stringify(value, null, 2) ?? blocks[index], true))

  const available = cards ?? []
  const usedCards = new Set<OfferCard>()
  const products = candidates.map(({ entity, group, source }, index): ProductView => {
    const rows = tariffs.get(entity) ?? []
    const card = rows[0]?.card
    if (card) usedCards.add(card)
    const web = card ? cardFacts(card) : undefined
    const name = cleanText(plain(entity.name))
    const description = cleanText(plain(entity.description))
    const checks: Check[] = []
    // The card's own validity belongs to the product, once, not to each declaration.
    const cardPeriod = card && timing.results.get(card)
    if (cardPeriod && cardPeriod.status !== 'V pořádku') {
      checks.push({ label:'Platnost karty', web:periodText(cardPeriod),
        expired:cardPeriod.validity.state === 'ended', status:cardPeriod.status === 'Varování' ? 'warning' : 'unknown' })
    }
    const cardName = card ? [card.title, card.subtitle].filter(Boolean).join(' · ') : undefined

    if (!name) checks.push({ label: 'Název produktu', status: 'mismatch', data: 'chybí', note: 'Produkt musí mít name.' })
    else if (!card) {
      checks.push({ label: 'Karta na webu', status: cards ? 'warning' : 'unknown', data: name,
        note: cards ? 'Pro produkt nebyla na stránce nalezena odpovídající karta.' : 'Viditelný obsah karet není k dispozici.' })
    } else {
      const exact = productKey(name) === productKey(card.title)
      checks.push({ label: 'Název produktu', status: exact ? 'match' : 'warning', web: cardName, data: name,
        note: exact ? undefined : 'Názvy se shodují jen částečně.' })
      if (!card.visible) checks.push({ label: 'Viditelnost karty', status: 'warning', web: 'Karta je skrytá', note: 'Spárovaná karta není na stránce viditelná.' })
      for (const feature of card.features.filter(({ source }) => source === 'unavailable')) {
        checks.push({ label: feature.label || 'Údaj na kartě', status: 'unknown', note: 'Animovanou hodnotu se nepodařilo přečíst ze zdrojového HTML.' })
      }
    }
    if (description) checks.push(...compareFacts(description, web, 'Popis: '))
    const url = plain(entity.url)
    if (url) {
      checks.push(pageAddress(url) === pageAddress(pageUrl)
        ? { label: 'URL produktu', status: 'match', web: pageUrl, data: url }
        : { label: 'URL produktu', status: 'warning', web: pageUrl, data: url, note: 'Produkt odkazuje na jinou stránku.' })
    }

    const { views: offers, missing } = analyzeOffers(rows, card, pageUrl, timing)
    if (!offers.length) checks.push({ label: 'Nabídky (offers)', status: 'warning', data: 'chybí', note: 'Produkt nemá žádnou nabídku s cenou.' })
    checks.push(...missing)

    return {
      key: `${index}:${name}`, type: types(entity).join(', '), name, description, group: cleanText(plain(group?.name)), card, offers,
      properties: properties(entity).map((property) => ({ ...property, checks: compareFacts(property.value, web) })),
      checks, source,
    }
  })

  const all = products.flatMap((product) => [...product.checks, ...product.offers.flatMap(({ checks }) => checks),
    ...product.properties.flatMap(({ checks }) => checks)])
  const counts: Record<Status, number> = { match: 0, mismatch: 0, warning: 0, review: 0, unknown: 0 }
  for (const { status } of all) counts[status]++
  const unmatchedCards = available.filter(card => !usedCards.has(card) && card.visible && card.prices.length > 0)
  counts.warning += unmatchedCards.length

  return {
    products, groups, others, blocks: parsed.map((value, index) => value === undefined ? blocks[index] : JSON.stringify(value, null, 2)),
    unmatchedCards,
    cardsAvailable: Boolean(cards), counts,
  }
}
