import type { Collection } from '../../core/collector/collector'

export const statuses = ['Chyba', 'Varování', 'V pořádku', 'Neověřeno'] as const
type Status = typeof statuses[number]
export type InspectorSection = 'SEO' | 'Headings' | 'Structured Data' | 'Links' | 'Images' | 'Social' | 'Overview'
export type Finding = { category: string; title: string; status: Status; evidence: string; reason: string; advice: string; section: InspectorSection }
export type Profile = 'CMS Preview' | 'Live Web'
export type Purpose = 'unknown' | 'indexed' | 'private'
export type O2Rules = { avoid: string; required: string; urlPrefix: string }
type Evidence = Pick<Collection, 'url' | 'title' | 'description' | 'canonical' | 'robots' | 'headings' | 'structured' | 'openGraph' | 'diagnostics'>

export function checkPage(data: Evidence, complete: boolean, profile: Profile, purpose: Purpose, o2?: O2Rules): Finding[] {
  const findings: Finding[] = []
  let category = 'SEO'
  let section: InspectorSection = 'SEO'
  const ok = 'V pořádku', unknown = 'Neověřeno', warn = 'Varování', error = 'Chyba'
  function add(title: string, status: Status, evidence: string, reason: string, advice: string) {
    findings.push({ category, section, title, status, evidence, reason, advice })
  }
  function field(title: string, value: string, missing: Status, reason: string, advice: string) {
    add(title, value ? ok : complete ? missing : unknown, value || 'Hodnota ve snímku chybí.', reason, advice)
  }
  // With incomplete evidence an observed defect still counts, but zero observed defects cannot clear a rule.
  function count(title: string, n: number | undefined, severity: Status, reason: string, advice: string) {
    add(title, n === undefined ? unknown : n > 0 ? severity : complete ? ok : unknown,
      n === undefined ? 'Zdroj tento údaj neposkytuje.' : 'Počet ve snímku · ' + n, reason, advice)
  }
  field('Title', data.title, error, 'Titulek identifikuje stránku.', 'Zkontrolujte název stránky v CMS.')
  field('Description', data.description, warn, 'Popis může sloužit jako úryvek ve vyhledávání.', 'Uveďte výstižný popis obsahu.')
  const canonical = URL.canParse(data.canonical) ? new URL(data.canonical) : undefined
  const crossOrigin = canonical && canonical.origin !== new URL(data.url).origin
  if (data.canonical && (!canonical || !/^https?:$/.test(canonical.protocol))) add('Canonical', error, 'Neplatná webová adresa.', 'Canonical má označit webovou stránku.', 'Opravte adresu v šabloně.')
  else if (crossOrigin && profile === 'Live Web') add('Canonical', warn, data.canonical, 'Canonical odkazuje na jiný web.', 'Potvrďte záměr konsolidace.')
  else field('Canonical', data.canonical, warn, 'Canonical určuje preferovanou adresu. V preview může mířit na produkci.', 'Ověřte preferovanou veřejnou URL.')
  const directives = data.robots.filter(r => /^(robots|googlebot)$/i.test(r.name))
  const blocked = directives.some(r => /(?:^|[\s,])(noindex|none)(?:$|[\s,])/i.test(r.content))
  let robots: Status = complete || blocked ? ok : unknown
  if (profile === 'Live Web') {
    if (purpose === 'unknown') robots = unknown
    else if (blocked && purpose === 'indexed') robots = error
    else if (!blocked && complete && purpose === 'private') robots = warn
  }
  add('Robots', robots, directives.map(r => r.name + ' · ' + r.content).join(', ') || 'Žádná direktiva robots/googlebot ve snímku.',
    'Kontrola porovnává meta direktivy s profilem a účelem stránky. HTTP hlavičky nejsou součástí důkazu.',
    'Potvrďte účel stránky a odpovídající direktivy v CMS.')

  category = 'Nadpisy'; section = 'Headings'
  const h1 = data.headings.filter(h => h.level === 1).length
  add('H1', h1 > 1 ? warn : !complete ? unknown : h1 ? ok : error, 'Počet H1 · ' + h1,
    'Hlavní nadpis pojmenovává obsah stránky.', 'Ověřte hlavní nadpis a účel případných dalších H1.')
  count('Hierarchie H1–H6', data.headings.filter((h,i) => h.level > (i ? data.headings[i-1].level : 0) + 1).length,
    warn, 'Vzestup o více úrovní může narušit orientaci.', 'Projděte pořadí nadpisů v Inspectoru.')
  const blank = data.headings.filter(h => !h.text.trim())
  const confirmed = blank.filter(h => !h.textUnavailable).length
  const unknownBlanks = blank.length > 0 && (!data.diagnostics || confirmed === 0)
  count('Prázdné nadpisy', unknownBlanks ? undefined : confirmed,
    warn, 'Nadpis potřebuje čitelný název. Chráněný text Collector nečte.', 'Zkontrolujte text nadpisů.')

  category = 'Strukturovaná data'; section = 'Structured Data'
  let invalid = data.diagnostics?.invalidJson ?? 0
  let untyped = 0
  const types = new Set<string>()
  for (const block of data.structured) {
    let json: unknown
    try { json = JSON.parse(block) } catch { invalid++; continue }
    const nodes: unknown[] = [json]
    while (nodes.length) {
      const node = nodes.pop()
      if (Array.isArray(node)) { for (const item of node) nodes.push(item); continue }
      if (!node || typeof node !== 'object') { untyped++; continue }
      const obj = node as Record<string, unknown>
      const names = [obj['@type']].flat().filter((t): t is string => typeof t === 'string' && !!t.trim())
      for (const name of names) types.add(name)
      if ('@graph' in obj) nodes.push(obj['@graph'])
      else if (!names.length) untyped++
    }
  }
  count('Syntaxe JSON-LD', invalid || (data.diagnostics && data.structured.length) ? invalid : undefined, error,
    'Neplatný JSON nelze zpracovat.', 'Opravte syntaxi označeného JSON-LD v šabloně.')
  add('Typy JSON-LD', untyped ? warn : types.size && complete ? ok : unknown,
    [...types].join(', ') || 'Žádný doložený typ.', 'Kontrola čte @type včetně uzlů @graph. Požadované schéma závisí na obsahu.',
    'Ověřte typ a povinné vlastnosti pro daný obsah.')

  const d = data.diagnostics
  category = 'Odkazy'; section = 'Links'
  count('Prázdné cíle', d?.emptyLinks, warn, 'Prázdné href míří na stejnou stránku.', 'Ověřte zamýšlený cíl odkazu.')
  count('Neplatné cíle', d?.invalidLinks, error, 'Adresu nelze vyhodnotit vůči základní URL.', 'Opravte hodnotu href.')
  add('HTTP dostupnost odkazů', unknown, 'Collector neověřoval odpovědi cílů.', 'Zápis URL nedokládá dostupnost.', 'Vyzkoušejte cílový odkaz samostatně.')

  category = 'Obrázky'; section = 'Images'
  count('Chybějící atribut ALT', d?.images?.missingAlt, warn, 'Čtečka nemá alternativu z atributu alt.', 'Doplňte popis nebo u dekorace prázdný alt.')
  count('Prázdný alternativní text', d?.images?.emptyAlt, unknown, 'Prázdný alt může být správný u dekorace.', 'Posuďte význam těchto obrázků.')
  count('Chybějící zdroj', d?.images?.missingSource, warn, 'Prvek nemá doložený zdroj ani deklarovaný kandidát.', 'Zkontrolujte src, srcset a zdroje picture.')
  count('Nedoložený zdroj', d?.images?.noSource, unknown, 'Lazy obrázek ještě nemusí mít vybraný zdroj.', 'Načtěte obrázky a zopakujte kontrolu.')
  count('Nedoložené rozměry', d?.images?.noSize, unknown, 'Zdrojové rozměry jsou dostupné až po načtení.', 'Ověřte načtení a přirozené rozměry.')

  category = 'Social'; section = 'Social'
  for (const key of ['og:title','og:description','og:image']) {
    const value = data.openGraph.find(p => p.name.toLowerCase() === key)?.content ?? ''
    if (key === 'og:image' && value && !/^https?:\/\//i.test(value)) {
      add(key, warn, 'Hodnota není absolutní webová URL.', 'Sdílecí robot potřebuje adresu obrázku.', 'Zadejte úplnou HTTPS adresu obrázku.')
      continue
    }
    field(key, value, warn,
      'Sdílecí náhled používá tento údaj.', 'Zkontrolujte hodnotu v náhledu sdílení.')
  }

  category = 'Přístupnost'; section = 'Overview'
  if (d) field('Jazyk dokumentu', d.lang, error, 'Čtečky používají jazyk dokumentu pro výslovnost.', 'Nastavte lang odpovídající obsahu.')
  else add('Jazyk dokumentu', unknown, 'Jazyk není součástí evidence.', 'Starší sběr jazyk neukládal.', 'Spusťte novou kontrolu.')
  add('Klávesnice a fokus', unknown, 'Interakce nebyly testovány.', 'Pořadí fokusu vyžaduje průchod stránkou.', 'Projděte interaktivní prvky klávesnicí.')

  category = 'Mobilní zobrazení'
  add('Viewport', !d ? unknown : /width\s*=\s*device-width/i.test(d.viewport) ? ok : complete ? warn : unknown,
    d?.viewport || 'Deklarace nedoložena.', 'Šířka viewportu ovlivňuje mobilní rozložení.', 'Zkontrolujte width=device-width.')
  const layout = d?.layout
  add('Vodorovný přesah', !layout?.width ? unknown : layout.content > layout.width ? warn : ok,
    layout ? 'Obsah / viewport · ' + layout.content + ' / ' + layout.width + ' px' : 'Rozměry nejsou dostupné.',
    'Měření platí jen pro zachycenou šířku.', 'Ověřte také rozložení na mobilním zařízení.')

  if (o2) {
    category = 'O2 Rules'
    const corpus = [data.title, data.description, ...data.headings.map(h => h.text)].join('\n').toLocaleLowerCase('cs')
    const lines = (v: string) => [...new Set(v.split('\n').map(s => s.trim()).filter(Boolean))]
    for (const [required, terms] of [[false, lines(o2.avoid)], [true, lines(o2.required)]] as const) {
      for (const term of terms) {
        const found = corpus.includes(term.toLocaleLowerCase('cs'))
        const known = found || (complete && !data.headings.some(h => h.textUnavailable))
        add(required ? 'Povinný text' : 'Terminologie', !known ? unknown : found === required ? ok : warn,
          term + (found ? ' · nalezeno' : ' · nenalezeno'), 'Rozsah kontroly tvoří title, description a nadpisy.',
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
  return findings
}
