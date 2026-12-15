import type { OfferCard } from '../../core/bridge/bridge'
import { defaultZone, offerValidity } from '../../core/collector/profile'

/** match: values agree · mismatch: confirmed error · warning: needs review · unknown: not available or not comparable */
export type Status = 'match' | 'mismatch' | 'warning' | 'unknown'
export type Check = { label: string; status: Status; web?: string; data?: string; note?: string }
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

const productTypes = new Set(['Product', 'ProductGroup', 'ProductModel', 'IndividualProduct', 'Service', 'SomeProducts'])
const rank: Record<Status, number> = { unknown: 0, match: 1, warning: 2, mismatch: 3 }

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

/** Parses 399, "1 399", "1 399,00 Kč" or "1,399.00". */
export function parsePrice(value: unknown): number | undefined {
  let raw = normalize(plain(value)).replace(/kč|czk|,-|\s/g, '')
  if (!/^\d[\d.,]*$/.test(raw)) return undefined
  const decimals = raw.match(/[.,](\d{1,2})$/)
  if (decimals) raw = raw.slice(0, -decimals[0].length)
  const number = Number(raw.replace(/[.,]/g, '') + (decimals ? `.${decimals[1]}` : ''))
  return Number.isFinite(number) ? number : undefined
}

function formatPrice(value: number) {
  return `${value.toLocaleString('cs-CZ')} Kč`
}

const stopwords = new Set(['s', 'se', 'a', 'v', 've', 'na', 'do', 'pro', 'k', 'tarif', 'tarify', 'tarifu', 'balíček', 'dat'])
function tokens(value: string) {
  return new Set(normalize(value).replace(/\+/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((token) => token && !stopwords.has(token)))
}

function containment(card: Set<string>, product: Set<string>) {
  if (!card.size || !product.size) return 0
  let shared = 0
  for (const token of card) if (product.has(token)) shared++
  return shared / card.size + shared / product.size / 10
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

type Context = 'standalone' | 'spolu'
const contextLabel: Record<Context, string> = { standalone: 'samostatně', spolu: 'O2 Spolu' }

function offerContext(value: string): Context {
  return /o2\s*spolu/.test(normalize(value)) ? 'spolu' : 'standalone'
}

/** A promotional or first-period price; the regular or later-period price is shown struck through on the card. */
function isPromo(name: string) {
  const text = normalize(name)
  if (/od\s+\d+\.\s*měs/.test(text)) return false
  return /akční|zvýhodněn|sleva|prvních\s+\d+|první\s+měsíc|zdarma|dárek/.test(text)
}

function offerTags(name: string, context: Context) {
  const text = normalize(name)
  const tags = [isPromo(name) ? (/akční/.test(text) ? 'Akční cena' : 'Zvýhodněná cena') : 'Běžná cena']
  if (context === 'spolu') tags.push('O2 Spolu')
  const period = text.match(/(na\s+)?prvních\s+\d+\s+měs\p{L}*|od\s+\d+\.\s*měs\p{L}*|na\s+první\s+měsíc|na\s+\d+\s+měs\p{L}*|na\s+měsíc/u)?.[0]
  if (period) tags.push(period)
  return tags
}

function flattenOffers(value: unknown, resolve: (value: unknown) => unknown): Entity[] {
  return list(value).map(resolve).filter(isEntity).flatMap((offer) =>
    types(offer).includes('AggregateOffer') && offer.offers ? flattenOffers(offer.offers, resolve) : [offer])
}

type VisiblePrice = { value: number; text: string; role: 'current' | 'old'; context: Context; label: string }

function visiblePrices(card: OfferCard) {
  if (!card.visible || card.partial) return []
  return card.prices.flatMap(({ current, old, label, visible }) => {
    if (visible === false) return []
    const context = offerContext(label)
    const result: VisiblePrice[] = []
    const now = parsePrice(current)
    const before = parsePrice(old)
    if (now !== undefined) result.push({ value: now, text: current, role: 'current', context, label })
    if (before !== undefined) result.push({ value: before, text: old, role: 'old', context, label })
    return result
  })
}

const availabilityValues = new Set(['InStock', 'OnlineOnly', 'InStoreOnly', 'LimitedAvailability', 'PreOrder', 'PreSale',
  'BackOrder', 'MadeToOrder', 'OutOfStock', 'SoldOut', 'Discontinued', 'Reserved'])

/**
 * #74: validity from documented bounds, evaluated in Europe/Prague (a date without time covers the whole day).
 * An ended offer is an error, a future one a notice (it may be expected in a CMS preview), unreadable bounds never pass.
 */
function checkValidity(label: string, fromValue: unknown, toValue: unknown, today: Date): Check | undefined {
  const from = plain(fromValue), to = plain(toValue)
  if (!from && !to) return undefined
  const validity = offerValidity(from || undefined, to || undefined, today.getTime())
  const shown = (at: number) => new Date(at).toLocaleDateString('cs-CZ', { timeZone: defaultZone })
  const { starts, ends } = validity
  const data = [from && `od ${starts ? shown(starts.at) : from}`,
    to && `do ${ends ? shown(ends.dateOnly ? ends.at - 1 : ends.at) : to}`].filter(Boolean).join(' ')
  if (validity.problems.some(p => p.startsWith('invalid'))) return { label, status: 'mismatch', data, note: 'Datum není ve formátu ISO 8601.' }
  if (validity.problems.includes('order')) return { label, status: 'mismatch', data, note: 'Konec platnosti není po jejím začátku.' }
  const now = `dnes je ${shown(today.getTime())} (${defaultZone})`
  if (validity.state === 'ended') return { label, status: 'mismatch', data, note: `Platnost skončila, ${now}.` }
  if (validity.state === 'future') return { label, status: 'warning', data,
    note: `Nabídka začne platit ${shown(starts!.at)}. V CMS náhledu může být budoucí nabídka očekávaná.` }
  if (validity.state === 'active') return { label, status: 'match', data, note: validity.daysLeft === undefined
    ? 'Nabídka je k dnešnímu dni platná.' : validity.daysLeft === 0 ? 'Nabídka je platná, končí dnes.' : `Nabídka je platná, končí za ${validity.daysLeft} d.` }
  return undefined
}

function analyzeOffers(offers: Entity[], card: OfferCard | undefined, pageUrl: string, today: Date) {
  const unavailable = !!card && (card.partial || !card.visible || card.prices.some(p => p.visible === false))
  // Incomplete or concealed DOM evidence cannot establish a price discrepancy or match.
  if (unavailable) card = undefined
  const prices = card ? visiblePrices(card) : []
  const cardContexts = new Set(card?.prices.map(({ label }) => offerContext(label)))
  const allPrices = offers.map((offer) => parsePrice(offer.price ?? (isEntity(offer.priceSpecification) ? offer.priceSpecification.price : undefined)))
  const notes = card ? [...card.priceNotes, ...card.prices.map(({ label }) => label)].map(normalize) : []

  const views = offers.map((offer, index): OfferView => {
    const specification = list(offer.priceSpecification).find(isEntity)
    const name = cleanText(plain(offer.name) || plain(offer.description))
    const context = offerContext(`${name} ${plain(specification?.name)}`)
    const price = allPrices[index]
    const currency = plain(offer.priceCurrency ?? specification?.priceCurrency)
    const checks: Check[] = []

    if (price === undefined) {
      checks.push({ label: 'Cena', status: 'mismatch', data: plain(offer.price) || 'chybí', note: 'Offer musí obsahovat číselnou cenu.' })
    }
    if (!currency) checks.push({ label: 'Měna', status: 'mismatch', data: 'chybí', note: 'Chybí povinný údaj priceCurrency.' })
    else if (card && prices.length) {
      checks.push(currency.toUpperCase() === 'CZK'
        ? { label: 'Měna', status: 'match', web: 'Kč', data: currency }
        : { label: 'Měna', status: 'mismatch', web: 'Kč', data: currency })
    }

    const referenced = normalize(name).match(/sleva z (?:běžné )?ceny(?: o2 spolu)? ([\d\s]+)\s*kč/)?.[1]
    if (referenced) {
      const amount = Number(referenced.replace(/\s/g, ''))
      checks.push(allPrices.includes(amount)
        ? { label: 'Cena uvedená v názvu nabídky', status: 'match', data: formatPrice(amount), note: 'Odpovídá jiné nabídce produktu.' }
        : { label: 'Cena uvedená v názvu nabídky', status: 'warning', data: formatPrice(amount),
          note: `Název odkazuje na cenu, kterou žádná nabídka produktu nemá (${allPrices.filter((value) => value !== undefined).map((value) => formatPrice(value!)).join(', ')}).` })
    }

    const months = normalize(name).match(/prvních\s+(\d+)\s+měs/)?.[1]
    if (months && card) {
      const visible = notes.map((note) => note.match(/prvních\s+(\d+)\s+měs/)?.[1]).find(Boolean)
      checks.push(visible === undefined
        ? { label: 'Doba zvýhodnění', status: 'unknown', data: `${months} měsíců`, note: 'Karta dobu zvýhodnění neuvádí.' }
        : { label: 'Doba zvýhodnění', status: visible === months ? 'match' : 'mismatch', web: `${visible} měsíců`, data: `${months} měsíců` })
    }

    const period = checkValidity('Platnost nabídky (validFrom/validThrough)', offer.validFrom ?? specification?.validFrom,
      offer.validThrough ?? specification?.validThrough, today)
    const priceUntil = checkValidity('Platnost ceny (priceValidUntil)', undefined, offer.priceValidUntil, today)
    for (const check of [period, priceUntil]) if (check) checks.push(check)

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

    const unit = normalize([specification?.unitCode, specification?.unitText, specification?.billingDuration,
      isEntity(specification?.referenceQuantity) ? specification.referenceQuantity.unitCode : ''].map(plain).join(' '))
    if (unit.trim()) {
      const period = /mon|měs|month|p1m/.test(unit) ? 'month' : /ann|year|rok|p1y/.test(unit) ? 'year' : ''
      const visible = notes.some((note) => /měsíčně|\/\s*měs|za měsíc/.test(note)) ? 'month' : ''
      checks.push(!period || !visible
        ? { label: 'Periodicita platby', status: 'unknown', data: unit.trim(), note: 'Periodicitu nelze na kartě spolehlivě určit.' }
        : { label: 'Periodicita platby', status: period === visible ? 'match' : 'mismatch', web: 'měsíčně', data: unit.trim() })
    }

    return {
      name, price: price === undefined ? plain(offer.price) : formatPrice(price), currency, tags: offerTags(name, context),
      validThrough: plain(offer.validThrough ?? offer.priceValidUntil), availability, url, entity: offer, checks,
    }
  })

  // Prices are compared within the same context only: standalone prices never against O2 Spolu prices.
  const missing: Check[] = []
  for (const context of ['standalone', 'spolu'] as const) {
    const indexes = views.map((_, index) => index).filter((index) => views[index].tags.includes('O2 Spolu') === (context === 'spolu'))
    const visible = prices.filter((price) => price.context === context)
    const label = `Cena (${contextLabel[context]})`
    const shown = (price: VisiblePrice) => `${price.text} · ${price.role === 'old' ? 'přeškrtnutá' : 'aktuální'}`
    if (!card) {
      for (const index of indexes) views[index].checks.unshift({ label, status: 'unknown', data: views[index].price, note: unavailable ? 'Karta obsahuje chráněná nebo skrytá data.' : 'Odpovídající karta na webu nebyla nalezena.' })
      continue
    }
    const free = visible.filter(({ value }) => !indexes.some((index) => allPrices[index] === value))
    for (const index of indexes) {
      const found = visible.find(({ value }) => value === allPrices[index])
      if (found) {
        views[index].checks.unshift({ label, status: 'match', web: shown(found), data: views[index].price })
        continue
      }
      if (!visible.length) {
        const offered = cardContexts.has(context)
        views[index].checks.unshift({ label, status: offered || !card.prices.length ? 'unknown' : 'warning', data: views[index].price,
          note: offered ? 'Karta v tomto kontextu neuvádí konkrétní cenu.'
            : card.prices.length ? 'Karta tuto cenovou variantu nezobrazuje.' : 'Karta neobsahuje rozpoznatelnou cenu.' })
        continue
      }
      const role = isPromo(views[index].name) ? 'current' : visible.some(({ role }) => role === 'old') ? 'old' : 'current'
      const target = free.find((price) => price.role === role)
      if (target && allPrices[index] !== undefined) {
        free.splice(free.indexOf(target), 1)
        views[index].checks.unshift({ label, status: 'mismatch', web: shown(target), data: views[index].price })
      } else {
        views[index].checks.unshift({ label, status: 'warning', web: visible.map(shown).join(', '), data: views[index].price,
          note: 'Tato cena se na kartě nezobrazuje a nelze ji jednoznačně přiřadit.' })
      }
    }
    for (const price of free) {
      missing.push({ label: `Viditelná cena (${contextLabel[context]})`, status: 'warning', web: shown(price), data: 'chybí',
        note: 'Cena zobrazená na kartě nemá odpovídající nabídku ve strukturovaných datech.' })
    }
  }
  return { views, missing }
}

// --- Report -----------------------------------------------------------------------------------------------

type Candidate = { entity: Entity; group?: Entity; source: string }

export function analyze(blocks: string[], cards: OfferCard[] | undefined, pageUrl: string, today = new Date()): Report {
  const parsed = blocks.map((block) => { try { return JSON.parse(block) as unknown } catch { return undefined } })
  const byId = new Map<string, Entity>()
  const remember = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(remember)
    else if (isEntity(value)) {
      if (typeof value['@id'] === 'string' && Object.keys(value).length > 1) byId.set(value['@id'], value)
      Object.values(value).forEach(remember)
    }
  }
  parsed.forEach(remember)
  const resolve = (value: unknown) => isEntity(value) && typeof value['@id'] === 'string' && Object.keys(value).length === 1
    ? byId.get(value['@id']) ?? value : value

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

  // Pair cards with products by name tokens, preferring visible cards and shared prices.
  const available = cards ?? []
  const pairs: { card: number; product: number; score: number }[] = []
  candidates.forEach(({ entity }, product) => {
    const name = tokens(plain(entity.name))
    const prices = new Set(flattenOffers(entity.offers, resolve).map((offer) => parsePrice(offer.price)))
    available.forEach((card, index) => {
      const score = Math.max(containment(tokens(card.title), name), containment(tokens(card.subtitle), name),
        containment(tokens(`${card.title} ${card.subtitle}`), name))
      if (score < 0.75) return
      const shared = visiblePrices(card).filter(({ value }) => prices.has(value)).length
      pairs.push({ card: index, product, score: score + shared / 100 + (card.visible ? 0.005 : 0) })
    })
  })
  pairs.sort((left, right) => right.score - left.score)
  const cardFor = new Map<number, number>()
  const usedCards = new Set<number>()
  for (const { card, product } of pairs) {
    if (cardFor.has(product) || usedCards.has(card)) continue
    cardFor.set(product, card)
    usedCards.add(card)
  }

  const products = candidates.map(({ entity, group, source }, index): ProductView => {
    const card = cardFor.has(index) ? available[cardFor.get(index)!] : undefined
    const web = card ? cardFacts(card) : undefined
    const name = cleanText(plain(entity.name))
    const description = cleanText(plain(entity.description))
    const checks: Check[] = []
    const cardName = card ? [card.title, card.subtitle].filter(Boolean).join(' · ') : undefined

    if (!name) checks.push({ label: 'Název produktu', status: 'mismatch', data: 'chybí', note: 'Produkt musí mít name.' })
    else if (!card) {
      checks.push({ label: 'Karta na webu', status: cards ? 'warning' : 'unknown', data: name,
        note: cards ? 'Pro produkt nebyla na stránce nalezena odpovídající karta.' : 'Viditelný obsah karet není k dispozici.' })
    } else {
      const productTokens = tokens(name)
      const exact = [card.title, card.subtitle].some((value) => {
        const own = tokens(value)
        return own.size > 0 && Array.from(own).every((token) => productTokens.has(token))
      })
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

    const { views: offers, missing } = analyzeOffers(flattenOffers(entity.offers, resolve), card, pageUrl, today)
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
  const counts: Record<Status, number> = { match: 0, mismatch: 0, warning: 0, unknown: 0 }
  for (const { status } of all) counts[status]++
  const unmatchedCards = available.filter((card, index) => !usedCards.has(index) && card.visible && card.prices.length > 0)
  counts.warning += unmatchedCards.length

  return {
    products, groups, others, blocks: parsed.map((value, index) => value === undefined ? blocks[index] : JSON.stringify(value, null, 2)),
    unmatchedCards,
    cardsAvailable: Boolean(cards), counts,
  }
}
