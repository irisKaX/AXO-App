import type { OfferCard } from '../../core/bridge/bridge'
import { defaultZone, offerValidity, parseBound, visibleValidity, zoneDate, type Validity } from '../../core/collector/profile'
import { isO2 } from '../inspector/metadataRules'
import type { priceRows } from './prices'
import type { Finding, Profile } from './rules'
import { scalar, safe } from './schema'

type Offer = ReturnType<typeof priceRows>[number]
export type Period = { evidence: string; validity: Validity }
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
  const uncertain = new Set<Offer>()
  const reviews = new Map<Offer, string>()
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
    const period = { validity, evidence }
    if (key) results.set(key,period)
    if (validity.nextChange) next = Math.min(next,validity.nextChange)
    const status = validity.problems.length ? 'Varování' : validity.state === 'unknown' ? 'Neověřeno' :
      validity.state === 'ended' || (validity.state === 'future' && profile === 'Live Web') ? 'Varování' : 'V pořádku'
    add(title,status,periodText(period),
      validity.problems.length ? 'Termín nebo pořadí hranic nelze použít.' : 'Stav vychází z doložených časových hranic.',
      'Ověřte období kampaně a zónu v CMS.', owner)
    return period
  }
  for (const card of cards) {
    const text = [...new Set([...card.priceNotes,...card.lines])].join(' ')
    const visible = visibleValidity(text)
    if (!visible || !card.visible) continue
    const { from,to } = visible
    const repeated = (text.match(/\d{1,2}\.\s*(?:\d{1,2}\.|\p{L}+)\s*\d{4}/gu)?.length ?? 0) > Number(!!from) + Number(!!to)
    record(card,'Platnost karty · ' + card.title,from?.date ?? '',to?.date ?? '',visible.text,
      repeated || !!(from && !from.date || to && !to.date) || /\d{1,2}:\d{2}/.test(text))
  }
  for (const row of offers) {
    const { entity, spec, card, product, block } = row
    const from = scalar(entity.validFrom), to = scalar(entity.validThrough)
    const priceStart = scalar(spec?.validFrom)
    const priceEnd = scalar(spec?.priceValidUntil ?? spec?.validThrough ?? entity.priceValidUntil)
    const title = (product || 'Nabídka') + ' · JSON-LD ' + (block + 1)
    record(row,'Platnost nabídky · ' + title,from,to)
    const price = record(undefined,'Platnost ceny · ' + title,priceStart,priceEnd,undefined,false,row)
    if (price) pricePeriods.set(row,price)
    const dom = card && results.get(card), offer = results.get(row)
    const json = offer ?? price
    if (!row.compared || (!dom && !json)) continue
    // A card's promotion does not apply to the struck regular price.
    if (row.compared.struck && !json) continue
    if (offer && price && (price.validity.problems.length || price.validity.state === 'unknown' ||
        (priceStart && price.validity.starts?.at !== offer.validity.starts?.at) ||
        (priceEnd && price.validity.ends?.at !== offer.validity.ends?.at))) uncertain.add(row)
    if (!card || card.prices.length !== 1 || !dom || !json || dom.validity.state === 'unknown' ||
        json.validity.state === 'unknown' || dom.validity.problems.length || json.validity.problems.length) {
      uncertain.add(row)
      continue
    }
    const differs = (['starts','ends'] as const).some(k => {
      const a = dom.validity[k], b = json.validity[k]
      return a && b && a.at !== b.at
    })
    if (differs || !!dom.validity.starts !== !!json.validity.starts || !!dom.validity.ends !== !!json.validity.ends) uncertain.add(row)
    if (differs && !row.compared.same) reviews.set(row, 'Karta a JSON-LD uvádějí různá období.')
    else if (differs) add('Rozpor termínů · ' + title,'Varování',dom.evidence + ' / ' + json.evidence,
      'Karta a nabídka se stejnými podmínkami uvádějí odlišný termín.', 'Sjednoťte období na stránce a v JSON-LD.', row)
  }
  // #86: a regular price without a time limit needs no date. Only a promotion without any stated term is reported.
  const undated = offers.filter(o => o.variant?.role === 'Akční' && !results.has(o) && !pricePeriods.has(o) && !(o.card && results.has(o.card)))
  // Keep the observed pair, but only count a conflict when the amounts are comparable.
  const undatedSet = new Set(undated)
  for (const row of offers) {
    if (row.compared?.same !== false || reviews.has(row)) continue
    if (uncertain.has(row) || undatedSet.has(row)) {
      const dom = row.card && results.get(row.card)
      const json = results.get(row) ?? pricePeriods.get(row)
      reviews.set(row, !dom || !json
        ? 'Termín chybí ' + (!dom && !json ? 'u obou cen' : !dom ? 'na kartě' : 'v JSON-LD') + '.'
        : 'Stejnou platnost obou cen nelze doložit.')
    }
  }
  const missing = undated.filter(row => !reviews.has(row))
  if (missing.length) findings.push({ section:'offers', category:'Nabídky', title:'Akční nabídky bez termínu', status:'Neověřeno', basis:'manual',
    evidence:'Počet · ' + missing.length, reason:'Akční cena nemá na kartě ani v JSON-LD uvedený termín. Chybějící datum není chyba.',
    advice:'Ověřte, zda má akce časové omezení.', item:itemOf(missing[0]) })
  if (Number.isFinite(next)) next = Math.min(next,parseBound(zoneDate(now),'end')?.at ?? Infinity)
  const verified = offers.map(row => {
    if (!uncertain.has(row) || reviews.has(row)) return row
    const copy = { ...row, compared: undefined }
    const period = results.get(row)
    if (period) results.set(copy,period)
    const price = pricePeriods.get(row)
    if (price) pricePeriods.set(copy,price)
    return copy
  })
  // A reported difference in dates may rule out a contractual conclusion, while
  // the two observed amounts and their sources are still comparable in the UI.
  return { results, pricePeriods, findings, next, verified, amounts:offers, uncertain, reviews, undated:undatedSet }
}
