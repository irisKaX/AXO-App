/** Scope is the public evidence supported by a source. Missing legacy evidence proves nothing. */
const labels = {
  title: 'Title', metaTitle: 'Meta Title', description: 'Description', canonical: 'Canonical', robots: 'Meta robots',
  headings: 'Nadpisy', structured: 'JSON-LD', markup: 'Mikrodata', links: 'Odkazy', images: 'IMG',
  elements: 'Průchod prvky', backgrounds: 'CSS pozadí', components: 'Komponenty', offers: 'Nabídky',
  social: 'Open Graph', lang: 'Jazyk', viewport: 'Viewport', controls: 'Ovládací prvky', metaEvidence: 'Ukázky HTML',
}
const offerLabels = { features: 'Parametry', prices: 'Ceny', priceNotes: 'Poznámky', lines: 'Řádky karty' }
const reasons = {
  limit: 'dosažen limit', scan: 'průchod prvky nebyl dokončen', length: 'zkrácená hodnota',
  protected: 'chráněná hodnota', detail: 'neúplná karta', unavailable: 'nedostupná hodnota',
  unsupported: 'zdroj nepodporuje', notRun: 'neprovedeno', legacy: 'rozsah nedoložen',
}
export type Area = keyof typeof labels
type Reason = keyof typeof reasons
export type Coverage =
  | { state: 'complete'; processed: number; total: number }
  | ({ state: 'partial'; processed: number; reason: Reason; limit?: number } &
      ({ total: number; atLeast?: never } | { atLeast: number; total?: never }))
  | { state: 'unverified' | 'unavailable'; reason: Reason }
export type Areas = Partial<Record<Area, Coverage>>
export type OfferCoverage = Record<keyof typeof offerLabels, Coverage>
type Diagnostics = { coverage?: Areas }
type Sample = { diagnostics?: Diagnostics; truncated?: boolean; reliability?: string }

export const unsupported: Coverage = { state:'unavailable', reason:'unsupported' }
export const notRun: Coverage = { state:'unverified', reason:'notRun' }
const legacy: Coverage = { state:'unverified', reason:'legacy' }

export function measured(found: number, limit = Infinity, reason?: Reason, processed = Math.min(found, limit), exact = true): Coverage {
  if (found <= limit && !reason && exact && processed === found) return { state:'complete', processed, total:found }
  return { state:'partial', processed, ...(exact ? { total:found } : { atLeast:found }),
    reason: reason ?? (found > limit ? 'limit' : 'unavailable'), ...(found > limit && { limit }) }
}

export function finish(d: { coverage: Areas; incomplete: Area[] }) {
  for (const area of Object.keys(d.coverage) as Area[]) {
    if (d.coverage[area]?.state === 'partial') d.incomplete.push(area)
  }
  return d.incomplete.length > 0
}

export function covered(d: Diagnostics | undefined, area: Area) {
  const value = d?.coverage?.[area]
  return value?.state === 'complete' && Number.isSafeInteger(value.total) && value.processed === value.total && value.total >= 0
}

export function collectionState(data?: Sample) {
  if (!data) return 'unavailable'
  const coverage = data.diagnostics?.coverage
  if (data.truncated || data.reliability === 'partial' || Object.values(coverage ?? {}).some(c => c.state === 'partial')) return 'partial'
  if (!coverage || (Object.keys(labels) as Area[]).some(area => {
    const value = coverage[area]
    return !value || (value.state === 'complete' && !covered(data.diagnostics,area))
  })) return 'unverified'
  return 'complete'
}

export const stateLabel = {
  complete: 'Úplná data', partial: 'Částečná data', unverified: 'Rozsah neověřen', unavailable: 'Data nedostupná',
}

function describe(name: string, value: Coverage) {
  if (!('processed' in value)) return name + ' · ' + reasons[value.reason]
  const count = value.total === undefined
    ? 'zpracováno ' + value.processed + ' · celkem neznámo' + (value.atLeast ? ' (nejméně ' + value.atLeast + ')' : '') + ' · další nelze vyloučit'
    : value.processed + ' z ' + value.total
  return name + ' · ' + count + (value.state === 'partial'
    ? ' · ' + reasons[value.reason] + (value.limit ? (value.reason === 'limit' ? ' ' : ' · limit ') + value.limit : '') : '')
}

export function scopeRows(d?: Diagnostics) {
  return (Object.keys(labels) as Area[]).map(area => {
    const value = d?.coverage?.[area] ?? legacy
    return { area, label:labels[area], state: value.state, text: describe(labels[area], value) }
  })
}

export function offerLimits(coverage?: OfferCoverage) {
  if (!coverage) return ['Rozsah karty neověřen']
  return (Object.keys(offerLabels) as (keyof OfferCoverage)[])
    .filter(key => coverage[key]?.state === 'partial')
    .map(key => describe(offerLabels[key], coverage[key]))
}

/** Same presence checks in Inspector, history and Preflight. Positive counts survive a partial sample. */
export function pageChecks(data: Sample & { title: string; description: string; headings: { level: number; global?: boolean; text: string; textUnavailable?: boolean }[] }) {
  const d = data.diagnostics
  const titles = data.headings.filter(h => !h.global && h.level === 1)
  const h1 = titles.length
  const blank = titles.some(h => !h.text.trim() && !h.textUnavailable) && !!d?.coverage
  return {
    titleStatus: !covered(d,'title') ? 'Neověřeno' : data.title.trim() ? 'V pořádku' : 'Chyba',
    descriptionStatus: !covered(d,'description') ? 'Neověřeno' : data.description.trim() ? 'V pořádku' : 'Varování',
    h1, missingH1: covered(d,'headings') && !h1,
    h1Status: h1 > 1 || blank ? 'Varování' : !covered(d,'headings') || titles[0]?.textUnavailable ? 'Neověřeno' :
      !h1 ? 'Chyba' : 'V pořádku',
  } as const
}

export function analysisNotes(data: Parameters<typeof pageChecks>[0]) {
  const { titleStatus, descriptionStatus, missingH1, h1 } = pageChecks(data)
  const state = collectionState(data)
  const notes: string[] = []
  if (state !== 'complete') notes.push(stateLabel[state])
  if (titleStatus === 'Chyba') notes.push('Chybí titulek')
  if (descriptionStatus === 'Varování') notes.push('Chybí popis')
  if (missingH1) notes.push('Chybí H1')
  if (h1 > 1) notes.push(h1 + '× H1')
  return notes
}
