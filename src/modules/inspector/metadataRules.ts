/**
 * Indicative metadata lengths and the o2.cz title rule for Page Inspector (#55).
 * The ranges are working guidance, not search-engine limits: results are cut by pixel width, not characters.
 */

export type LengthGuide = { min: number; max: number; scale: number }

/** Working proposal approved for Polish & Fixes 2: title 30–60, description 120–160 characters. */
export const guides = {
  title: { min: 30, max: 60, scale: 80 },
  description: { min: 120, max: 160, scale: 200 },
} as const satisfies Record<string, LengthGuide>

/** Characters as a reader counts them (code points, not UTF-16 units). */
export const characters = (value: string) => Array.from(value).length

export type LengthBand = 'missing' | 'short' | 'within' | 'long'

export function lengthBand(length: number, guide: LengthGuide): LengthBand {
  if (length === 0) return 'missing'
  if (length < guide.min) return 'short'
  return length > guide.max ? 'long' : 'within'
}

/** The o2.cz title rule applies to O2 sites only, never globally. */
export function isO2(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/\.$/, '')
    return host === 'o2.cz' || host.endsWith('.o2.cz')
  } catch { return false }
}

/** Both Collectors cut a text at this many UTF-16 units; a value this long may have lost its end. */
export const textLimit = 2048

export const mayBeCut = (value: string) => value.length >= textLimit

export type O2TitleResult = 'ok' | 'missing' | 'unverified' | 'missing-prefix' | 'suffix-only' | 'duplicate'

/**
 * `O2 |` at the start, and no second O2 label at the end. A label at the end is `O2` after any separator
 * (`|`, `-`, `•`, `·`, `/`, …), not a word such as `CO2` or a phrase ending in `síti O2`.
 */
export function o2Title(title: string): O2TitleResult {
  const value = title.trim()
  if (!value) return 'missing'
  const prefix = /^O2\s*\|/.test(value)
  // The end of a cut title is unknown, so its absence of a duplicate cannot be confirmed.
  if (mayBeCut(title)) return prefix ? 'unverified' : 'missing-prefix'
  // Combining marks (decomposed diacritics) belong to the preceding letter, not a separator.
  const suffix = /[^\p{L}\p{M}\p{N}\s]\s*O2$/u.test(value)
  if (prefix) return suffix ? 'duplicate' : 'ok'
  return suffix ? 'suffix-only' : 'missing-prefix'
}

/** Indicative result widths of a desktop search result; titles and descriptions are cut by width, not characters. */
export const pixelGuides = { title: { font: '20px Arial, sans-serif', max: 580 }, description: { font: '14px Arial, sans-serif', max: 920 } } as const

let measureContext: CanvasRenderingContext2D | null | undefined
/** Approximate rendered width in px; undefined where no canvas is available. */
export function textWidth(value: string, font: string) {
  if (measureContext === undefined) {
    try { measureContext = document.createElement('canvas').getContext('2d') } catch { measureContext = null }
  }
  if (!measureContext) return undefined
  measureContext.font = font
  return Math.round(measureContext.measureText(value).width)
}

export type CheckStatus = 'bad' | 'warn' | 'ok' | 'info'
export type MetadataField = 'title' | 'metaTitle' | 'description' | 'canonical' | 'robots'
export type MetadataCheck = { id: string; field: MetadataField; status: CheckStatus; title: string; detail: string; advice?: string }

type CheckInput = { url: string; title: string; metaTitle: string; description: string; canonical: string; robots: { name: string; content: string }[] }

const sameAddress = (a: string, b: string) => {
  try {
    const x = new URL(a), y = new URL(b, a)
    x.hash = y.hash = ''
    return x.href.replace(/\/$/, '') === y.href.replace(/\/$/, '')
  } catch { return a === b }
}

/**
 * The checks shown in the Metadata summary. Every check is derived from collected values only; nothing is
 * claimed about how a search engine will actually treat the page.
 */
export function metadataChecks(data: CheckInput): MetadataCheck[] {
  const checks: MetadataCheck[] = []
  const lengthCheck = (field: 'title' | 'description', name: string, value: string, guide: LengthGuide) => {
    const length = characters(value)
    const band = lengthBand(length, guide)
    const range = `${guide.min}–${guide.max} znaků`
    if (band === 'missing') checks.push({ id: field, field, status: 'bad', title: `${name} chybí`,
      detail: `Stránka nemá ${field === 'title' ? 'element <title>' : 'značku <meta name="description">'}.`,
      advice: field === 'title' ? 'Doplňte výstižný titulek, který odpovídá obsahu stránky.' : 'Doplňte shrnutí obsahu stránky, vyhledávač ho může použít jako popis výsledku.' })
    else if (band === 'short') checks.push({ id: field, field, status: 'warn', title: `${name} je krátký`,
      detail: `${length} znaků, orientačně ${range}.`, advice: 'Rozšiřte text o konkrétní informaci, kterou člověk ve výsledku hledá.' })
    else if (band === 'long') checks.push({ id: field, field, status: 'warn', title: `${name} je dlouhý`,
      detail: `${length} znaků, orientačně ${range}. Ve výsledku vyhledávání může být zkrácen.`, advice: 'Nejdůležitější slova dejte na začátek, konec může zmizet.' })
    else checks.push({ id: field, field, status: 'ok', title: `${name} má vhodnou délku`, detail: `${length} znaků, orientačně ${range}.` })
  }
  lengthCheck('title', 'Page Title', data.title, guides.title)
  lengthCheck('description', 'Meta Description', data.description, guides.description)
  if (data.metaTitle && data.metaTitle !== data.title) {
    const band = lengthBand(characters(data.metaTitle), guides.title)
    checks.push({ id: 'metaTitle', field: 'metaTitle', status: band === 'within' ? 'ok' : 'warn',
      title: band === 'within' ? 'Meta Title má vhodnou délku' : 'Meta Title je mimo orientační rozsah',
      detail: `${characters(data.metaTitle)} znaků. Liší se od Page Title.`,
      advice: band === 'within' ? undefined : 'Meta Title používají některé CMS; zkontrolujte, kde se zobrazuje.' })
  } else if (data.title) {
    checks.push({ id: 'metaTitle', field: 'metaTitle', status: 'info', title: 'Meta Title je shodný s Page Title',
      detail: 'Značka chybí, nebo má stejnou hodnotu. AXO je od sebe nerozliší.' })
  }
  if (isO2(data.url)) {
    const rule = o2Title(data.metaTitle)
    const o2: Record<O2TitleResult, [CheckStatus, string, string?]> = {
      ok: ['ok', 'Pravidlo O2 je splněno', undefined],
      missing: ['warn', 'Pravidlo O2 nelze ověřit', 'Meta Title chybí.'],
      unverified: ['warn', 'Pravidlo O2 nelze plně ověřit', 'Titulek mohl být při sběru zkrácen, jeho konec nelze zkontrolovat.'],
      'missing-prefix': ['bad', 'Chybí „O2 |“ na začátku Meta Title', 'Začněte titulek označením „O2 |“.'],
      'suffix-only': ['bad', 'Označení O2 je na konci Meta Title', 'Přesuňte označení na začátek jako „O2 |“.'],
      duplicate: ['bad', 'Duplicitní označení O2 v Meta Title', 'Ponechte „O2 |“ jen na začátku.'],
    }
    const [status, title, advice] = o2[rule]
    checks.push({ id: 'o2', field: 'metaTitle', status, title, detail: 'Na webech O2 začíná Meta Title „O2 |“ a nemá označení i na konci.',
      advice: status === 'ok' ? undefined : advice })
  }
  if (!data.canonical) checks.push({ id: 'canonical', field: 'canonical', status: 'warn', title: 'Canonical chybí',
    detail: 'Stránka neuvádí preferovanou adresu.', advice: 'Doplňte <link rel="canonical">, hlavně když je stránka dostupná na více adresách.' })
  else if (sameAddress(data.url, data.canonical)) checks.push({ id: 'canonical', field: 'canonical', status: 'ok',
    title: 'Canonical odkazuje na tuto stránku', detail: 'Preferovaná adresa je shodná s analyzovanou.' })
  else checks.push({ id: 'canonical', field: 'canonical', status: 'warn', title: 'Canonical odkazuje na jinou adresu',
    detail: data.canonical, advice: 'Ověřte, že je to záměr. Vyhledávač může místo této stránky zobrazit uvedenou adresu.' })
  const noindex = data.robots.some(r => /(^|[\s,])(noindex|none)([\s,]|$)/i.test(r.content))
  checks.push(noindex
    ? { id: 'robots', field: 'robots', status: 'warn', title: 'Stránka je vyloučena z indexace',
      detail: data.robots.map(r => r.name + ': ' + r.content).join(', '), advice: 'Pokud má být stránka ve vyhledávání, odstraňte noindex.' }
    : { id: 'robots', field: 'robots', status: 'ok', title: data.robots.length ? 'Robots indexaci neomezuje' : 'Robots není uvedeno',
      detail: data.robots.length ? data.robots.map(r => r.name + ': ' + r.content).join(', ') : 'Bez značky robots smí vyhledávač stránku indexovat.' })
  const rank = { bad: 0, warn: 1, info: 2, ok: 3 }
  return checks.sort((a, b) => rank[a.status] - rank[b.status])
}
