import type { OfferCard } from '../../core/bridge/bridge'
import { defaultZone, offerValidity, parseBound, visibleValidity, zoneDate, type Validity } from '../../core/collector/profile'
import { isO2 } from '../inspector/metadataRules'
import type { priceRows } from './prices'
import type { Finding, Profile } from './rules'
import { scalar, safe } from './schema'

type Offer = ReturnType<typeof priceRows>[number]
export type Period = { evidence: string; validity: Validity; status: Finding['status'] }
// A supplied but unreadable value is never an open boundary.
const bound = (value: unknown) => value === undefined ? '' : scalar(value) || 'neplatný údaj'
const states = { future:'Budoucí', active:'Aktivní', ended:'Ukončená', unknown:'Neověřeno' }

export function periodText(period: Period) {
  const { validity, evidence } = period
  return evidence + ' · ' + states[validity.state] + (validity.daysLeft === undefined ? '' :
    validity.daysLeft ? ' · dní do konce ' + validity.daysLeft : ' · končí dnes')
}

export function periods(cards: OfferCard[] = [], offers: Offer[], url: string, profile: Profile, now: number) {
  const results = new Map<Offer | OfferCard,Period>()
  const pricePeriods = new Map<Offer,Period>()
  const findings: Finding[] = []
  const missingTerms = new Map<Offer,string>()
  const conflicts = new Map<Offer,string>()
  const reviews = new Map<Offer, string>()
  const futureWarnings = new Set<Offer>()
  function priceStatus(row: Offer): Finding['status'] {
    if (futureWarnings.has(row)) return 'Varování'
    if (!row.compared || reviews.has(row)) return 'Neověřeno'
    return row.compared.same ? 'V pořádku' : 'Chyba'
  }
  const local = isO2(url)
  let next = Infinity
  // #94 re-review P3: a validity finding opens its own product and variant in Page Inspector.
  const itemOf = (key?: Offer | OfferCard) => !key ? undefined : 'variant' in key
    ? 'offer:' + key.variant.plan + '/' + key.variant.role + '/' + (key.product || 'Nabídka bez doloženého produktu')
    : 'offer://' + (key.title || 'Karta bez názvu')
  const add = (title: string, status: Finding['status'], evidence: string, reason: string, advice: string, key?: Offer | OfferCard) =>
    findings.push({ section:'offers', category:'Nabídky', title,status,evidence,reason,advice, subject:'offers:validity', ...(key ? { item: itemOf(key) } : {}) })
  function record(key: Offer | OfferCard | undefined, title: string, from: string, to: string, raw?: string, uncertain = false, owner = key) {
    if (!raw && !from && !to) return
    const zoned = [from,to].some(bound => bound && !/(?:Z|[+-]\d\d:?\d\d)$/i.test(bound))
    const validity: Validity = uncertain || (zoned && !local) ? { state:'unknown',problems:[] } : offerValidity(from,to,now)
    const evidence = (raw || [from && 'od ' + safe(from),to && 'do ' + safe(to)].filter(Boolean).join(' · ')) +
      (zoned ? ' · ' + (local ? defaultZone : 'zóna nedoložena') : '')
    if (validity.nextChange) next = Math.min(next,validity.nextChange)
    const status = validity.problems.length ? 'Varování' : validity.state === 'unknown' ? 'Neověřeno' :
      validity.state === 'ended' || (validity.state === 'future' && profile === 'Live Web') ? 'Varování' : 'V pořádku'
    const period: Period = { validity, evidence, status }
    if (key) results.set(key,period)
    add(title,status,periodText(period),
      validity.problems.length ? 'Termín nebo pořadí hranic nelze použít.' : 'Stav vychází z doložených časových hranic.',
      'Ověřte období kampaně a zónu v CMS.', owner)
    return period
  }
  for (const card of cards) {
    const text = [...new Set([...card.priceNotes,...card.lines])].join(' ')
    const visible = visibleValidity(text)
    if (!card.visible) continue
    if (!visible) {
      // Keep a date-like malformed or unsupported limit out of the undated rule.
      const hint = text.match(/\b(?:od|do)\s+\d{1,4}[./-]\s*\d{1,2}[./-]\s*\d{1,4}\b/i)
      if (hint) record(card,'Platnost karty · ' + card.title,'','',hint[0],true)
      continue
    }
    const { from,to } = visible
    const repeated = (text.match(/\d{1,2}\.\s*(?:\d{1,2}\.|\p{L}+)\s*\d{4}/gu)?.length ?? 0) > Number(!!from) + Number(!!to)
    record(card,'Platnost karty · ' + card.title,from?.date ?? '',to?.date ?? '',visible.text,
      repeated || !!(from && !from.date || to && !to.date) || /\d{1,2}:\d{2}/.test(text))
  }
  for (const row of offers) {
    const { entity, spec, card, product, block } = row
    const from = bound(entity.validFrom), to = bound(entity.validThrough)
    const priceStart = bound(spec?.validFrom)
    const priceEnd = bound(spec?.priceValidUntil ?? spec?.validThrough ?? entity.priceValidUntil)
    const title = (product || 'Nabídka') + ' · JSON-LD ' + (block + 1)
    record(row,'Platnost nabídky · ' + title,from,to)
    const price = record(undefined,'Platnost ceny · ' + title,priceStart,priceEnd,undefined,false,row)
    if (price) pricePeriods.set(row,price)
    // The promotion on the card does not date the struck reference amount.
    const dom = !row.compared?.struck && card ? results.get(card) : undefined
    const offer = results.get(row)
    const ambiguous = dom && card?.prices.length !== 1
    const terms = [dom, offer, price].filter((p): p is Period => !!p)
    const differs = (a?: Period, b?: Period) => (['starts','ends'] as const).some(k => {
      const first = a?.validity[k], second = b?.validity[k]
      return first && second && first.at !== second.at
    })
    const internal = differs(offer, price) || !!(offer && price &&
      Math.max(offer.validity.starts?.at ?? -Infinity,price.validity.starts?.at ?? -Infinity) >=
      Math.min(offer.validity.ends?.at ?? Infinity,price.validity.ends?.at ?? Infinity))
    const unreadable = terms.some(t => t.validity.problems.length || t.validity.state === 'unknown')
    // Half-open intervals. A date-only end has already been advanced to local midnight.
    const start = Math.max(...terms.map(t => t.validity.starts?.at ?? -Infinity))
    const end = Math.min(...terms.map(t => t.validity.ends?.at ?? Infinity))
    const separate = start >= end
    const ended = end <= now
    if (internal || (row.compared && !ambiguous && !unreadable && !separate && !ended &&
        (differs(dom,offer) || differs(dom,price)))) {
      const reason = internal ? 'Rozporné termíny nabídky a ceny v JSON-LD.' : 'Karta a JSON-LD uvádějí odlišné hranice platnosti.'
      conflicts.set(row, reason)
      add('Rozpor termínů · ' + title,'Varování',terms.map(t => t.evidence).join(' / '),
        reason, 'Ověřte období na stránce a v JSON-LD.', row)
    }
    const missing = !dom || (!offer && !price)
    if (missing && row.variant?.role === 'Akční' && (row.compared || (!offer && !price))) {
      const reason = 'Termín akce chybí ' + (!terms.length && card ? 'u obou cen' : !offer && !price ? 'v JSON-LD' : 'na kartě') + '.'
      missingTerms.set(row, reason)
      add('Akční nabídka bez termínu · ' + title, 'Neověřeno', reason,
        'Samotná absence termínu nevylučuje porovnání částek.', 'Ověřte časové omezení akce.', row)
    }
    if (!row.compared || row.compared.same) continue
    if (ambiguous) reviews.set(row, 'Termín celé karty nelze přiřadit konkrétní ceně.')
    else if (unreadable) reviews.set(row, 'Platnost nelze spolehlivě určit.')
    else if (separate) reviews.set(row, 'Období se nepřekrývají.')
    else if (ended) reviews.set(row, 'Alespoň jedno období již skončilo.')
    else if (start > now && (missing || profile === 'Live Web')) {
      if (profile === 'CMS Preview') futureWarnings.add(row)
      reviews.set(row, missing ? 'U budoucí akce není znám termín druhé ceny.' : 'Souběžná platnost dosud nezačala.')
    }
  }
  const changeAt = Number.isFinite(next) ? next : undefined
  if (changeAt) next = Math.min(next,parseBound(zoneDate(now),'end')?.at ?? Infinity)
  return { now, profile, results, pricePeriods, findings, next, changeAt, amounts:offers, priceStatus, conflicts, reviews, missingTerms }
}
