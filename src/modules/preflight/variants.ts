import type { OfferCard } from '../../core/bridge/bridge'
import { scalar } from './schema'

export type Entity = Record<string,unknown>
export const normalized = (s: string) => s.normalize('NFKC').replace(/\s+/gu,' ').trim().toLowerCase()

// Retain speed, capacity, add-ons and numbers. This key is never sufficient for linking.
export function productKey(name: string) {
  return normalized(name).replace(/^(?:oneplay |o2 )?(?:tarif )?/,'').replace(/\s+(?:s|se|\+)\s+/g,' + ')
}

function classify(text: string) {
  const single = /samostatn[ěýáé]|bez (?:balíčku|o2\s*spolu)/.test(text)
  const bundle = /o2\s*spolu/.test(text.replace(/bez (?:balíčku )?o2\s*spolu/g,''))
  // The reference price explains the discount. Its plan may qualify the offer, its role cannot.
  const subject = text.replace(/(?:sleva |slev[ay] počítaná )?z (?:běžné|standardní|původní) ceny/g,'')
  const promo = /akční|zvýhodněn|prvních \d+|první měsíc|sleva\b|saleprice/.test(subject)
  // Real O2 data (#74): both "cena v rámci balíčku O2 Spolu" and "cena v balíčku O2 Spolu" name the regular bundle price.
  const regular = /běžná|standardní|následná|od \d+\. měsíce|regularprice|listprice/.test(subject) ||
    !promo && /cena v (?:rámci )?balíčku o2\s*spolu/.test(subject)
  return {
    role: promo === regular ? '' : promo ? 'Akční' : 'Běžná',
    plan: single === bundle ? '' : bundle ? 'O2 Spolu' : 'Samostatně',
    roleConflict: promo && regular, planConflict: bundle && single,
  }
}

function frequency(text: string) {
  // "na první měsíc" is the duration of a promotion, not a billing period.
  const units = [/měsíčně|za měsíc|(?<!první |prvních \d+ )na měsíc|\/\s*měs|\b(?:mon|p1m|month)\b/, /ročně|za rok|\/\s*rok|\b(?:ann|p1y|year)\b/,
    /týdně|za týden|\b(?:wee|p1w|week)\b/, /jednorázově/]
  const found = ['měsíčně','ročně','týdně','jednorázově'].filter((_,i) => units[i].test(text))
  return found.length > 1 ? '?' : found[0] ?? ''
}

export function declaredVariant(offer: Entity, spec?: Entity) {
  const name = normalized([spec?.priceType, spec?.name, ...(spec?.price != null && offer.price != null ? [] : [offer.priceType, offer.name])].map(scalar).join(' '))
  const notes = normalized([spec?.description, offer.description].map(scalar).join(' '))
  const primary = classify(name), fallback = classify(notes)
  const unit = [offer, spec].flatMap(o => [o?.unitCode,o?.unitText,o?.billingDuration]).map(scalar).join(' ')
  const conflict = primary.planConflict || fallback.planConflict || !!(primary.plan && fallback.plan && primary.plan !== fallback.plan)
  const unclear = primary.roleConflict || (!primary.role && fallback.roleConflict)
  return {
    role: unclear ? '' : primary.role || fallback.role,
    plan: conflict ? '' : primary.plan || fallback.plan,
    ambiguous: conflict || unclear,
    period: frequency(normalized([name, notes, unit].join(' '))),
    unqualified: !/balíč|spolu|samostatn|v kombinaci|v rámci|pro zákazníky/.test(name + ' ' + notes),
  }
}

function money(text: string) {
  const match = normalized(text).match(/^(\d+(?:[ .]\d{3})*(?:,\d{1,2}|,-)?|\d+\.\d{1,2})\s*(kč|czk|€|eur|usd|gbp)(?:\s*(?:měsíčně|ročně|za měsíc|za rok|\/\s*(?:měs\.?|měsíc|rok)))?$/)
  if (!match) return
  const currency = match[2] === 'kč' ? 'CZK' : match[2] === '€' ? 'EUR' : match[2].toUpperCase()
  const value = Number(match[1].replace(/[ .](?=\d{3})/g,'').replace(',-','').replace(',','.'))
  if (Number.isFinite(value)) return { value, currency }
}

export function domPrices(card: OfferCard) {
  return card.prices.flatMap(({ current, old, label, visible }, index) => {
    const variant = classify(normalized(label))
    const now = money(current), before = money(old)
    const discount = now && before && now.currency === before.currency && now.value < before.value
    const base = { index, ambiguous:variant.planConflict || variant.roleConflict, label, visible: card.visible && visible !== false, plan: variant.plan }
    const role = variant.role || (discount && !variant.roleConflict ? 'Akční' : '')
    return [
      { ...base, role, text: current, money: now, struck:false, period:frequency(normalized(label + ' ' + current)) },
      ...(old ? [{ ...base, role: discount && role === 'Akční' ? 'Běžná' : '', text: old, money: before,
        struck:true, period:frequency(normalized(label + ' ' + old)) }] : []),
    ]
  })
}
