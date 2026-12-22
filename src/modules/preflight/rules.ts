import { pageAddress, protection } from '../../core/data/identity'
import { robotsState } from '../../core/collector/profile'
import { periods } from './periods'
import { priceCoverage, priceRows } from './prices'
import { schema } from './schema'
import { channelOf } from '../../core/collector/freshness'
import { isO2, o2Title } from '../inspector/metadataRules'
import { covered as hasCoverage, pageChecks, scopeRows, offerLimits, type Area } from '../../core/collector/coverage'
import type { StoredPage } from '../../core/data/database'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { Collection } from '../../core/collector/collector'

export const statuses = ['Chyba', 'Varování', 'V pořádku', 'Neověřeno', 'Nepoužije se'] as const
type Status = typeof statuses[number]
export type InspectorSection = 'Metadata' | 'Headings' | 'Structured Data' | 'Links' | 'Images' | 'Social'
/**
 * #86: why a result is not a verdict. Only meaningful with status `Neověřeno`.
 * - `notRun`: the check exists but was not started (e.g. responsive renders before capture).
 * - `manual`: AXO cannot decide it from markup; a person has to verify it.
 * - `noAccess`: evidence needs site access the user has not granted.
 * - `sourceLacks`: the selected evidence source does not carry the data (e.g. HTTP headers in a DOM snapshot).
 */
export type Basis = 'notRun' | 'manual' | 'noAccess' | 'sourceLacks'
/**
 * `subject` (#86) names the value or row the finding belongs to (`title`, `robots`, `render:768`, `og:image` …),
 * so a section can show it next to that value instead of in a separate list.
 */
export type Finding = { category: string; title: string; status: Status; evidence: string; reason: string; advice: string;
  section?: InspectorSection | 'offers' | 'responsive'; subject?: string; basis?: Basis
  /** #94 P3: the filter or occurrence Page Inspector opens for this finding (`#/inspector?…&item=`). */
  item?: string
  /** Affected items, independent of the localized evidence. null means no reliable count. */
  occurrences?: number | null }

/** #86: presented result. Manual checks and checks not started are counted apart from `Neověřeno`. */
export const outcomes = ['Chyba', 'Varování', 'Neověřeno', 'V pořádku', 'Nepoužije se', 'Ruční ověření', 'Nespuštěno'] as const
export type Outcome = typeof outcomes[number]
export function outcome(f: Pick<Finding, 'status' | 'basis'>): Outcome {
  if (f.status !== 'Neověřeno') return f.status
  return f.basis === 'manual' ? 'Ruční ověření' : f.basis === 'notRun' ? 'Nespuštěno' : 'Neověřeno'
}
export const plural = (n: number, one: string, few: string, many: string) => n + ' ' + (n === 1 ? one : n > 1 && n < 5 ? few : many)

/** #94 P1: one answer first. Ready only when nothing is left unverified or not run. */
export function verdict(findings: Finding[]) {
  const count = (o: Outcome) => findings.filter(f => outcome(f) === o).length
  const errors = count('Chyba'), warnings = count('Varování')
  const open = count('Neověřeno') + count('Ruční ověření') + count('Nespuštěno')
  const state = errors ? 'Chyba' : warnings ? 'Varování' : open || !findings.length ? 'Neověřeno' : 'V pořádku'
  const title = errors ? 'Před publikací opravte chyby' : warnings ? 'Před publikací projděte varování'
    : !findings.length ? 'Kontrola neproběhla' : open ? 'Zbývá ověřit' : 'Připraveno k publikaci'
  const parts = [errors && plural(errors, 'chyba', 'chyby', 'chyb'), warnings && warnings + ' varování', open && open + ' k ověření']
    .filter(Boolean).join(' · ')
  return { state, title, errors, warnings, pending:open, ok:count('V pořádku'), detail: !findings.length ? title : parts || 'Všechny provedené kontroly prošly a žádná nezůstala neověřená.' }
}

/** A positive finding wins even when other checks in this section were not run. */
export const rank: Outcome[] = ['Chyba', 'Varování', 'Neověřeno', 'V pořádku', 'Nepoužije se', 'Ruční ověření', 'Nespuštěno']
export function sectionOutcome(rows: Finding[]): Outcome {
  const renders = rows.filter(f => f.subject?.startsWith('render:'))
  if (renders.length && renders.every(f => outcome(f) === 'Nespuštěno') &&
      !rows.some(f => f.status === 'Chyba' || f.status === 'Varování')) return 'Nespuštěno'
  return rank.find(s => rows.some(f => outcome(f) === s)) ?? 'Neověřeno'
}

export type Profile = 'CMS Preview' | 'Live Web'
export type Purpose = 'unknown' | 'indexed' | 'private'
export type O2Rules = { avoid: string; required: string; urlPrefix: string }
type Evidence = Pick<Collection, 'url' | 'title' | 'metaTitle' | 'linkDetails' | 'otherLinks' | 'description' | 'canonical' | 'robots' | 'headings' | 'structured' | 'openGraph' | 'diagnostics' | 'controls' | 'robotsHeader' | 'offerCards'> &
  { images?: PageMetadata['images'] | number }

// The HTML index and collection are written together. Never use a page's indexed prose for a DOM or variant report.
export function indexedText(record?: Collection, page?: StoredPage) {
  if (!record || record.method !== 'served-html' || !page || record.channel !== channelOf(page.url) ||
      pageAddress(page.url)?.href !== record.url || page.finalUrl !== record.finalUrl || page.fetchedAt !== record.collectedAt ||
      page.protection !== protection || page.status !== 'ok' || page.source !== 'html' || !page.sections || page.layout === undefined) return undefined
  return [...page.sections.flatMap(s => [s.heading, s.text]), page.layout].join('\n')
}

export function checkPage(data: Evidence, complete: boolean, profile: Profile, purpose: Purpose, o2?: O2Rules, body?: string, report = schema(data.structured),
  timing = periods(data.offerCards,priceRows(data.offerCards,report,priceCoverage(complete, data.diagnostics)),data.url,profile,Date.now())): Finding[] {
  const findings: Finding[] = []
  let category = 'SEO'
  let section: Finding['section'] = 'Metadata'
  const ok = 'V pořádku', unknown = 'Neověřeno', warn = 'Varování', error = 'Chyba'
  const covered = (area: Area) => hasCoverage(data.diagnostics,area)
  const checks = pageChecks(data)
  function add(title: string, status: Status, evidence: string, reason: string, advice: string, more?: Pick<Finding, 'subject' | 'basis' | 'occurrences'>) {
    findings.push({ category, section, title, status, evidence, reason, advice, ...more })
  }
  function field(area: Area, title: string, value: string, missing: Status, reason: string, advice: string, subject?: string) {
    add(title, !covered(area) ? unknown : value ? ok : missing, value || 'Hodnota ve snímku není doložena.', reason, advice, subject ? { subject } : undefined)
  }
  // With incomplete evidence an observed defect still counts, but zero observed defects cannot clear a rule.
  function count(area: Area, title: string, n: number | undefined, severity: Status, reason: string, advice: string, more?: Pick<Finding, 'subject' | 'basis' | 'occurrences'>) {
    add(title, n === undefined ? unknown : n > 0 ? severity : covered(area) ? ok : unknown,
      n === undefined ? 'Zdroj tento údaj neposkytuje.' : 'Počet ve snímku · ' + n, reason, advice,
      { subject: more?.subject, occurrences: n ?? null,
        ...(n === undefined ? { basis: 'sourceLacks' } : n > 0 && severity === unknown ? more : {}) })
  }
  add('Title', checks.titleStatus, data.title || 'Titulek nedoložen.', 'Titulek identifikuje stránku.', 'Zkontrolujte název stránky v CMS.', { subject:'title' })
  add('Description', checks.descriptionStatus, data.description || 'Popis nedoložen.', 'Popis může sloužit jako úryvek ve vyhledávání.', 'Uveďte výstižný popis obsahu.', { subject:'description' })
  if (isO2(data.url)) {
    const title = o2Title(data.metaTitle ?? '')
    add('Meta Title O2', !covered('metaTitle') || title === 'unverified' || title === 'missing' ? unknown : title === 'ok' ? ok : warn,
      data.metaTitle || 'Nedoloženo', 'Titulek webu O2 má mít jednotné označení.', 'Použijte O2 | na začátku a neopakujte O2 na konci.', { subject: 'metaTitle' })
  }
  const canonical = pageAddress(data.canonical)
  const crossOrigin = canonical && canonical.origin !== new URL(data.url).origin
  if (data.diagnostics?.canonicalInvalid || (data.canonical && !canonical)) add('Canonical', error, 'Neplatná webová adresa.', 'Canonical má označit webovou stránku.', 'Opravte adresu v šabloně.', { subject: 'canonical' })
  else if (!data.canonical && data.diagnostics?.canonicalInvalid === undefined) add('Canonical', unknown,
    'Starší snímek nerozlišuje chybějící a neplatnou deklaraci.', 'Deklaraci nelze určit.', 'Zopakujte kontrolu.', { subject: 'canonical', basis: 'sourceLacks' })
  else if (crossOrigin && profile === 'Live Web') add('Canonical', warn, data.canonical, 'Canonical odkazuje na jiný web.', 'Potvrďte záměr konsolidace.', { subject: 'canonical' })
  else field('canonical', 'Canonical', data.canonical, warn, 'Canonical určuje preferovanou adresu. V preview může mířit na produkci.', 'Ověřte preferovanou veřejnou URL.', 'canonical')
  const directives = robotsState(data.robots,data.robotsHeader,covered('robots'))
  const blocked = directives.index === 'noindex'
  // #86 F1: without the X-Robots-Tag header (DOM snapshot) only a restriction is certain; an index result is not.
  const headerMissing = directives.header === 'unavailable' && !blocked
  let robots: Status = (covered('robots') && !headerMissing) || blocked ? ok : unknown
  if (profile === 'Live Web') {
    if (purpose === 'unknown') robots = unknown
    else if (blocked && purpose === 'indexed') robots = error
    else if (!blocked && covered('robots') && !headerMissing && purpose === 'private') robots = warn
  }
  if (directives.conflicts.length && robots !== error) robots = warn
  add('Robots', robots, [directives.index,directives.follow].join(' · ') + (directives.header === 'unavailable' ? ' · X-Robots-Tag není ve zdroji' : ''),
    directives.conflicts.length ? 'Konfliktní direktivy pro ' + directives.conflicts.join(', ') + '. Přednost má omezení.' :
      headerMissing && robots === unknown && covered('robots') ? 'Snímek DOM neobsahuje HTTP hlavičku X-Robots-Tag, která může indexaci omezit. Meta direktivy samy indexaci nedokládají.' :
      'Kontrola porovnává doložené direktivy s profilem a účelem stránky. Skutečnou indexaci neověřuje.',
    headerMissing ? 'Ověřte hlavičku X-Robots-Tag v odpovědi serveru.' : 'Potvrďte účel stránky a odpovídající direktivy v CMS.',
    { subject: 'robots', ...(headerMissing && robots === unknown && covered('robots') && !(profile === 'Live Web' && purpose === 'unknown') ? { basis: 'sourceLacks' as const } : {}) })

  category = 'Nadpisy'; section = 'Headings'
  const main = data.headings.filter(h => !h.global)
  add('H1', checks.h1Status, 'Počet H1 v obsahu · ' + checks.h1,
    'Hlavní nadpis pojmenovává obsah stránky.', 'Ověřte hlavní nadpis a účel případných dalších H1.')
  count('headings', 'Hierarchie H1–H6', main.filter((h,i) => i > 0 && h.level > main[i-1].level + 1).length,
    warn, 'Vzestup o více úrovní může narušit orientaci.', 'Projděte pořadí nadpisů v Inspectoru.')
  const hidden = main.filter(h => h.hidden && !h.srOnly)
  if (hidden.length) add('Skryté nadpisy', unknown, hidden.length + ' · ' + hidden.slice(0,3).map(h => h.text).join(' · '),
    'Skrytý nadpis může být součástí zavřeného panelu.', 'Ověřte jeho viditelnost ve správném stavu stránky.', { basis: 'manual', occurrences: hidden.length })
  const blank = main.filter(h => !h.text.trim() && (h.level !== 1 || checks.h1 > 1))
  const confirmed = blank.filter(h => !h.textUnavailable).length
  const unknownBlanks = blank.length > 0 && (!data.diagnostics?.coverage || confirmed === 0)
  count('headings', 'Prázdné nadpisy', unknownBlanks ? undefined : confirmed,
    warn, 'Nadpis potřebuje čitelný název. Chráněný text Collector nečte.', 'Zkontrolujte text nadpisů.')

  category = 'Strukturovaná data'; section = 'Structured Data'
  const invalid = (data.diagnostics?.invalidJson ?? 0) + report.invalid
  const types = report.counts
  const untyped = report.untyped
  if (data.diagnostics && covered('structured') && !invalid && !data.structured.length) {
    add('Syntaxe JSON-LD', unknown, 'Ve snímku není žádný blok JSON-LD.', 'Žádný blok k ověření syntaxe.', 'Ověřte, zda stránka potřebuje strukturovaná data.')
  } else count('structured', 'Syntaxe JSON-LD', invalid || (data.diagnostics && data.structured.length) ? invalid : undefined, error,
    'Neplatný JSON nelze zpracovat.', 'Opravte syntaxi označeného JSON-LD v šabloně.')
  add('Typy JSON-LD', untyped ? warn : types.size && covered('structured') ? ok : unknown,
    [...types.keys()].join(', ') || 'Žádný doložený typ.', 'Kontrola čte @type včetně uzlů @graph. Požadované schéma závisí na obsahu.',
    'Ověřte typ a povinné vlastnosti pro daný obsah.')

  if (report.repeated.length) add('Opakované definice @id', warn, report.repeated.slice(0,8).join(', '),
    report.conflicts.length ? 'Liší se název, cena nebo měna u ' + report.conflicts.slice(0,8).join(', ') + '.' : 'Stejnou entitu popisuje více uzlů.',
    'Ověřte, zda se popisy doplňují a označují stejnou variantu.')
  if (report.missing.length) add('Vlastnosti entit', covered('structured') ? warn : unknown,
    report.missing.slice(0,4).map(r => 'Blok ' + (r.block+1) + ' · ' + r.label).join(' / '),
    'Chybí doložený název produktu, cena s měnou, položky navigace nebo obsah FAQ.',
    'Zkontrolujte vlastnosti vyznačených entit, včetně odkazů na další uzly.')

  category = 'Ceny a platnost nabídek'; section = 'offers'
  const prices = timing.amounts
  for (const row of prices) {
    const { compared, product, price, currency, block, variant, card } = row
    if (!compared) continue
    const review = timing.reviews.get(row)
    const dom = !compared.struck && card && timing.results.get(card), offer = timing.results.get(row), priceTerm = timing.pricePeriods.get(row)
    const terms = [
      dom && 'Karta · ' + dom.evidence, offer && 'Nabídka · ' + offer.evidence, priceTerm && 'Cena · ' + priceTerm.evidence,
    ].filter(Boolean)
    add('Cena · ' + product, timing.priceStatus(row),
      [variant.plan,variant.role,compared.terms].filter(Boolean).join(' · ') + (compared.struck ? ' · přeškrtnutá ' : ' · karta ') + compared.web + ' · JSON-LD (blok ' + (block + 1) + ') ' + price + ' ' + currency +
        (terms.length ? ' · ' + terms.join(' / ') : ''),
      review ? 'Částky se liší. ' + review : compared.basis === 'částka' ? 'Balíček je odvozen ze shodné částky na kartě.' : 'Porovnání částek pro stejnou variantu.',
      review ? 'Porovnejte ceny této varianty pro stejné období.' : 'Ověřte cenu a platnost nabídky podle ceníku.', { subject: 'offers:price' })
    findings[findings.length - 1].item = 'offer:' + variant.plan + '/' + variant.role + '/' + product
  }
  const empty = covered('offers') && data.offerCards && priceCoverage(complete, data.diagnostics) && !report.invalid
  if (!prices.length && !data.offerCards?.length) add('Ceny', empty ? 'Nepoužije se' : unknown,
    empty ? 'Bez nabídek.' : 'Nabídky nejsou doložené.', 'Bez údajů nelze ověřit ceny.', 'Ověřte, zda stránka uvádí nabídku.', { occurrences: empty ? 0 : null })
  else if (prices.some(r => !r.compared) || data.offerCards?.some(c => c.visible && (!c.prices.length ||
      c.prices.some((p,i) => p.visible !== false && !prices.some(r => r.card === c && r.compared?.index === i && !r.compared.struck))))) {
    // #86: one shared finding; each card in the Ceny section names its own reason beside the price.
    const open = prices.filter(r => !r.compared)
    const names = [...new Set(open.map(r => r.card?.title || r.product || 'Nabídka bez produktu'))]
    add('Nespárované ceny', unknown, open.length ? open.length + ' ' + (open.length === 1 ? 'nabídka' : open.length < 5 ? 'nabídky' : 'nabídek') + ' · ' +
        names.slice(0,4).join(', ') + (names.length > 4 ? ' a další' : '') : 'Část cen na kartách nemá odpovídající nabídku v JSON-LD.',
      'Bez jisté vazby na produkt, variantu a podmínky AXO částky nepovažuje za ověřené. Konkrétní důvod je u každé ceny v kartě tarifu.',
      'Doplňte chybějící údaj na kartě nebo v JSON-LD.', { occurrences: open.length || null })
  }

  const d = data.diagnostics
  category = 'Odkazy'; section = 'Links'
  count('links', 'Prázdné cíle', d?.emptyLinks, warn, 'Prázdné href míří na stejnou stránku.', 'Ověřte zamýšlený cíl odkazu.')
  count('links', 'Neplatné cíle', d?.invalidLinks, error, 'Adresu nelze vyhodnotit vůči základní URL.', 'Opravte hodnotu href.')
  add('HTTP dostupnost odkazů', unknown, 'Collector neověřoval odpovědi cílů.', 'Zápis URL nedokládá dostupnost.', 'Vyzkoušejte cílový odkaz samostatně.', { basis: 'manual' })

  const links = [...(data.linkDetails ?? []), ...(data.otherLinks ?? [])]
  const placeholders = links.filter(l => l.url && l.emptyTarget)
  if (placeholders.length) add('Zástupné kotvy', unknown, 'Počet · ' + placeholders.length,
    'Kotva # bez doložené akce v ARIA nedokládá navigaci ani skriptovanou akci.', 'Ověřte účel prvku na stránce.', { basis: 'manual', occurrences: placeholders.length })
  const targets = links.filter(l => l.missingFragment)
  if (targets.length) add('Nenalezená kotva', warn, targets.length + ' · ' + targets.slice(0,3).map(l => l.display || l.anchor).join(' · '),
    'Cíl kotvy není v zachyceném dokumentu.', 'Ověřte ID a případné dynamické načtení obsahu.', { occurrences: targets.length })
  const names = links.filter(l => l.missingName)
  if (names.length) add('Odkazy bez doloženého názvu', warn, 'Počet · ' + names.length,
    'Účel odkazu nemusí být přístupný čtečkám.', 'Ověřte text nebo přístupný název.', { occurrences: names.length })
  const controls = data.controls
  if (controls === undefined) add('Ovládací prvky', unknown, 'Snímek neobsahuje údaje o tlačítkách.',
    'Bez nich nelze určit jejich funkci.', 'Spusťte kontrolu DOM.')
  else if (!controls.length) add('Ovládací prvky', covered('controls') ? 'Nepoužije se' : unknown, 'Žádná doložená tlačítka.',
    'Odkazy se hodnotí samostatně.', 'Ověřte případný dynamický obsah.')
  else {
    const unnamed = controls.filter(c => c.nameSource !== 'withheld' && !c.name && !c.disabled && c.visible)
    if (unnamed.length) add('Tlačítka bez doloženého názvu', warn, 'Počet · ' + unnamed.length,
      'Účel tlačítka nemusí být zřejmý.', 'Ověřte přístupný název ovládacího prvku.', { occurrences: unnamed.length })
    add('Funkce tlačítek', unknown, 'Tlačítka · ' + controls.length,
      'Role ani typ nedokládají úspěch akce.', 'Zkontrolujte zamýšlené chování v bezpečném testovacím prostředí.', { basis: 'manual', occurrences: controls.length })
  }

  category = 'Obrázky'; section = 'Images'
  count('images', 'Chybějící atribut ALT', d?.images?.missingAlt, warn, 'Čtečka nemá alternativu z atributu alt.', 'Doplňte popis nebo u dekorace prázdný alt.', { subject: 'images:Chybí ALT' })
  count('images', 'Prázdný alternativní text', d?.images?.emptyAlt, unknown, 'Prázdný alt může být správný u dekorace.', 'Posuďte význam těchto obrázků.', { basis: 'manual', subject: 'images:Prázdný ALT' })
  count('images', 'Chybějící zdroj', d?.images?.missingSource, warn, 'Prvek nemá doložený zdroj ani deklarovaný kandidát.', 'Zkontrolujte src, srcset a zdroje picture.')
  count('images', 'Nedoložený zdroj', d?.images?.noSource, unknown, 'Lazy obrázek ještě nemusí mít vybraný zdroj.', 'Načtěte obrázky a zopakujte kontrolu.')
  count('images', 'Nedoložené rozměry', d?.images?.noSize, unknown, 'Zdrojové rozměry jsou dostupné až po načtení.', 'Ověřte načtení a přirozené rozměry.', { subject: 'images:Bez zdrojových rozměrů' })

  const failed = Array.isArray(data.images) ? data.images.filter(i => i.failed).length : d?.images?.failed
  if (failed) add('Nenačtené obrázky', warn, 'Počet · ' + failed, 'Načítání skončilo bez obrazu.',
    'Ověřte zdroj přímo na stránce.', { subject: 'images:Nenačtené', occurrences: failed })

  category = 'Social'; section = 'Social'
  for (const key of ['og:title','og:description','og:image','og:url']) {
    const tag = data.openGraph.find(p => p.name.toLowerCase() === key)
    const value = tag?.content ?? ''
    // #94 B1: a relative or otherwise unusable og:image is present, only not usable; it is never reported as missing.
    if ((key === 'og:image' || key === 'og:url') && ((value && !pageAddress(value)) || tag?.invalid)) {
      add(key, warn, 'Hodnota není absolutní webová URL.', 'Sdílecí robot potřebuje úplnou adresu.', 'Zadejte úplnou HTTPS adresu.', { subject: key })
      continue
    }
    if (key !== 'og:image' && new Set(data.openGraph.filter(p => p.name.toLowerCase() === key).map(p => p.content)).size > 1) {
      add(key, warn, 'Více různých hodnot.', 'Platformy mohou vybrat odlišný obsah.', 'Sjednoťte duplicitní deklarace.', { subject: key })
      continue
    }
    if (key === 'og:url' && canonical && value && pageAddress(value)?.href !== pageAddress(data.canonical)?.href) {
      add(key, warn, pageAddress(value)?.href + ' · ' + data.canonical, 'Adresa sdílení se liší od canonical.', 'Ověřte veřejnou adresu.', { subject: key })
      continue
    }
    field('social', key, value, warn,
      'Sdílecí náhled používá tento údaj.', 'Zkontrolujte hodnotu v náhledu sdílení.', key)
  }

  category = 'Přístupnost'; section = 'Metadata'
  if (d) field('lang', 'Jazyk dokumentu', d.lang, error, 'Čtečky používají jazyk dokumentu pro výslovnost.', 'Nastavte lang odpovídající obsahu.')
  else add('Jazyk dokumentu', unknown, 'Jazyk není součástí evidence.', 'Starší sběr jazyk neukládal.', 'Spusťte novou kontrolu.', { basis: 'sourceLacks' })
  section = 'Links'
  add('Klávesnice a fokus', unknown, 'Interakce nebyly testovány.', 'Pořadí fokusu vyžaduje průchod stránkou.', 'Projděte interaktivní prvky klávesnicí.', { basis: 'manual' })

  category = 'Mobilní zobrazení'; section = 'responsive'
  add('Viewport', !d || !covered('viewport') ? unknown : /width\s*=\s*device-width/i.test(d.viewport) ? ok : warn,
    d?.viewport || 'Deklarace nedoložena.', 'Šířka viewportu ovlivňuje mobilní rozložení.', 'Zkontrolujte width=device-width.', { subject: 'viewport' })
  // #86 F3: a snapshot wider than a mobile viewport cannot decide mobile overflow. The responsive renders
  // (Responsive.tsx renderFindings) measure it at each width instead, so no permanent unverified row here.
  const layout = d?.layout
  if (layout?.width && layout.width <= 767) add('Vodorovný přesah', layout.content > layout.width ? warn : ok,
    'Obsah / viewport · ' + layout.content + ' / ' + layout.width + ' px',
    'Mobilní kontrola hodnotí zachycený viewport do 767 CSS px.', 'Ověřte také rozložení na mobilním zařízení.', { subject: 'snapshot' })

  if (o2) {
    category = 'O2 Rules'; section = 'Metadata'
    const corpus = [data.title, data.description, ...data.headings.map(h => h.text), body ?? ''].join('\n').toLocaleLowerCase('cs')
    const scope = body === undefined ? 'title, description a nadpisy' : 'title, description, nadpisy a indexovaný text HTML'
    const fullScope = body !== undefined && covered('title') && covered('description') && covered('headings') &&
      !data.headings.some(h => h.textUnavailable)
    const lines = (v: string) => [...new Set(v.split('\n').map(s => s.trim()).filter(Boolean))]
    for (const [required, terms] of [[false, lines(o2.avoid)], [true, lines(o2.required)]] as const) {
      for (const term of terms) {
        const found = corpus.includes(term.toLocaleLowerCase('cs'))
        add(required ? 'Povinný text' : 'Terminologie', !found && !fullScope ? unknown : required === found ? ok : warn,
          term + (found ? ' · nalezeno' : ' · nenalezeno') + ' · rozsah: ' + scope, body === undefined ? 'Další text těla není tímto snímkem doložen.' : 'Výsledek platí pro indexovaný obsah tohoto HTML snímku.',
          'Zkontrolujte text podle zadaného pravidla.')
      }
    }
    if (o2.urlPrefix.trim()) {
      let match: boolean | undefined
      try {
        const prefix = new URL(o2.urlPrefix.trim()), url = new URL(data.url)
        if (/^https?:$/.test(prefix.protocol) && !prefix.search && !prefix.hash && !prefix.username && !prefix.password)
          match = url.origin === prefix.origin && (url.pathname === prefix.pathname || url.pathname.startsWith(prefix.pathname.replace(/\/$/,'') + '/'))
      } catch { /* Invalid configuration remains unverified. */ }
      add('Rozsah URL', match === undefined ? unknown : match ? ok : warn, data.url,
        'Pravidlo porovnává origin a prefix cesty.', 'Ověřte očekávanou adresu a zadaný prefix.')
    }
  }
  // Keep the scope warning next to the affected section, including when a positive finding survives.
  const sections: Partial<Record<Area, Finding['section']>> = {
    headings:'Headings', structured:'Structured Data', markup:'Structured Data', offers:'offers',
    links:'Links', controls:'Links', images:'Images', backgrounds:'Images', elements:'Images',
    social:'Social', viewport:'responsive',
  }
  category = 'Rozsah sběru'
  for (const row of scopeRows(d)) {
    if (row.state !== 'partial' && !(row.area === 'backgrounds' && row.state !== 'complete')) continue
    section = sections[row.area] ?? 'Metadata'
    add('Rozsah · ' + row.label, unknown, row.text, 'Výsledek platí jen pro prověřenou část.',
      'Ověřte zbývající část na stránce.', { occurrences:null, basis:'sourceLacks' })
  }
  section = 'offers'
  for (const [i,card] of (data.offerCards ?? []).entries()) {
    if (!card.coverage) continue
    const limits = offerLimits(card.coverage)
    if (limits.length) add('Neúplná karta · ' + (i+1), unknown, [card.title,...limits].join(' · '),
      'Část údajů na kartě není doložena.', 'Ověřte ji přímo v nabídce.', { occurrences:null })
  }
  // #94 P3: the first affected occurrence, or the filter of all affected ones, for the link into Page Inspector.
  const at = (h?: (typeof data.headings)[number]) => h && 'heading:' + data.headings.indexOf(h)
  const items: Record<string, string | undefined> = {
    'H1': 'level:1',
    'Hierarchie H1–H6': at(main.find((h,i) => i > 0 && h.level > main[i-1].level + 1)),
    'Skryté nadpisy': 'visibility:hidden',
    'Prázdné nadpisy': at(blank[0]),
    'Prázdné cíle': 'issue:empty', 'Zástupné kotvy': 'issue:placeholder', 'Nenalezená kotva': 'issue:fragment',
    'Odkazy bez doloženého názvu': 'issue:name', 'Tlačítka bez doloženého názvu': 'control:unnamed',
    'Chybějící atribut ALT': 'filter:noAlt', 'Prázdný alternativní text': 'filter:emptyAlt',
    'Nenačtené obrázky': 'filter:failed', 'Nedoložené rozměry': 'filter:noSize',
    'Chybějící zdroj': 'filter:noSource', 'Nedoložený zdroj': 'filter:noSource',
  }
  for (const f of findings) if (!f.item && items[f.title]) f.item = items[f.title]
  return findings
}
