import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Camera, CodeXml, Crop, Download, FileText, GalleryHorizontalEnd, Image, ImagePlus, ListChecks, LoaderCircle, LockKeyhole,
  Monitor, MoreHorizontal, PanelsTopLeft, QrCode, Scan, Search, Settings2, Upload, ArrowUpRight,
} from 'lucide-react'
import { encodeQr, qrPayload, qrPreview, qrStyles, renderQr } from '@axo/tools/qr/qrGenerator'
import { captureError, pages, pdfs, preflight, xrayLayers } from './data'
import dayOffice from '@axo/modules/dashboard/office-day.svg'
import nightOffice from '@axo/modules/dashboard/office-night.svg'
import lastShot from './last-shot.jpg'

export type Size = 'XS' | 'S' | 'M' | 'L'
export const dims: Record<Size, [number, number, string]> = { XS: [201, 124, '1 × 1'], S: [417, 124, '2 × 1'], M: [417, 264, '2 × 2'], L: [634, 264, '3 × 2'] }
export type State = { key: string; label: string; hint: string; sample?: boolean }
export type Def = { id: Id; name: string; kind: 'Pevný widget' | 'Modul' | 'Quick Tool'; note: string; motion: string; sizes: Size[]; states: State[]; icon?: typeof Search }
export type Id = 'office' | 'clock' | 'date' | 'inspector' | 'preflight' | 'xray' | 'screenshot' | 'converter' | 'editor' | 'qr' | 'pdf'
export type Act = (label: string) => void

const tools: Size[] = ['XS', 'S', 'M']
export const defs: Def[] = [
  { id: 'office', name: 'Axolotl Office', kind: 'Pevný widget', sizes: ['M'], note: 'Axolotl u notebooku s výhledem na Brumlovku. Pevná pozice, nabídka ••• otevírá přizpůsobení Dashboardu.',
    motion: 'Den a noc se prolnou podle času. Tlačítko nabídky reaguje na najetí.',
    states: [{ key: 'day', label: 'Den', hint: '6:00–17:59' }, { key: 'night', label: 'Noc', hint: '18:00–5:59' }, { key: 'edit', label: 'Úpravy Dashboardu', hint: 'Pevný widget se zámkem místo nabídky' }] },
  { id: 'clock', name: 'Čas', kind: 'Pevný widget', sizes: ['XS'], note: 'Výrazné digitální hodiny. Večer a v noci se pozadí přepne do modré.',
    motion: 'Dvojtečka bliká v rytmu skutečných sekund. Nic dalšího se nehýbe.',
    states: [{ key: 'live', label: 'Podle hodin', hint: 'Aktuální čas tohoto počítače' }, { key: 'day', label: 'Den', hint: 'Ukázka 10:24' }, { key: 'night', label: 'Noc', hint: 'Ukázka 21:07' }] },
  { id: 'date', name: 'Datum', kind: 'Pevný widget', sizes: ['XS'], note: 'Trhací kalendář s velkým číslem dne, měsícem a dnem v týdnu.',
    motion: 'Při přehrání se list jednou otočí. Roh listu se při najetí nadzvedne.',
    states: [{ key: 'live', label: 'Dnes', hint: 'Datum tohoto počítače' }, { key: 'edit', label: 'Úpravy Dashboardu', hint: 'Pevný widget se zámkem' }] },
  { id: 'inspector', name: 'Page Inspector', icon: Search, kind: 'Modul', sizes: ['XS', 'S', 'M', 'L'], note: 'Rychlý vstup do analýzy a návrat k uloženým výsledkům. Výběr URL zůstává v záhlaví.',
    motion: 'Lupa na tlačítku analýzy krouží jen při najetí. Probíhající analýza má otáčivý indikátor bez procent. Statistiky naznačí přímý vstup do sekce.',
    states: [
      { key: 'history', label: '01 · Historie bez URL', hint: 'Není vybraná stránka, existují uložené analýzy' },
      { key: 'done', label: '02 · Dokončená analýza', hint: 'Aktuální výsledek vybrané stránky' },
      { key: 'first', label: '03 · První použití', hint: 'Bez historie a bez vybrané stránky' },
      { key: 'running', label: '04 · Probíhá', hint: 'Návrat na Dashboard během analýzy' },
      { key: 'failed', label: '05 · Neúspěšná', hint: 'Skutečná hláška rozšíření, opakovatelná chyba' },
      { key: 'saved', label: '06 · Uložená', hint: 'Poslední uložená analýza vybrané stránky' },
      { key: 'older', label: '06 · Starší záznam', hint: 'Záznam po novějším pokusu o sběr' },
      { key: 'target', label: '07 · URL bez analýzy', hint: 'Vybraná stránka zatím nemá vlastní analýzu' },
    ] },
  { id: 'preflight', name: 'Preflight', icon: ListChecks, kind: 'Modul', sizes: ['XS', 'S', 'M', 'L'], note: 'Kontrola na vyžádání. Verdikt jen u aktuálního výsledku vybrané stránky.',
    motion: 'Seznam na tlačítku kontroly se při najetí odškrtne. Probíhající kontrola má otáčivý indikátor. Počty se nepočítají „naživo“.',
    states: [
      { key: 'first', label: 'První použití', hint: 'Bez historie a bez vybrané stránky' },
      { key: 'target', label: 'Vybraná stránka', hint: 'Bez výsledku pro tuto stránku' },
      { key: 'history', label: 'Historie', hint: 'Návrat k dřívější kontrole, bez verdiktu' },
      { key: 'running', label: 'Probíhá', hint: 'Návrat na Dashboard během kontroly' },
      { key: 'warning', label: 'Varování', hint: 'HBO Max · skutečný výsledek' },
      { key: 'partial', label: 'Dílčí kontrola', hint: 'Ceníky · 2 z 8 oblastí' },
      { key: 'error', label: 'Chyba na stránce', hint: 'Ilustrativní počty', sample: true },
      { key: 'pending', label: 'Bez chyb · k ověření', hint: 'Ilustrativní počty', sample: true },
      { key: 'ready', label: 'Úspěšná kontrola', hint: 'Ilustrativní počty', sample: true },
      { key: 'failed', label: 'Technické selhání', hint: 'Skutečná hláška rozšíření' },
    ] },
  { id: 'xray', name: 'X-Ray', icon: Scan, kind: 'Modul', sizes: tools, note: 'Spuštění vrstvy přímo na živé stránce. Detail prvku zůstává v bočním panelu.',
    motion: 'Rámeček ikony se při najetí na spuštění rozevře. Aktivní režim má pulzující bod, protože X-Ray na stránce skutečně běží.',
    states: [
      { key: 'none', label: 'Bez stránky', hint: 'Otevřít X-Ray, stránka se vybírá v záhlaví' },
      { key: 'ready', label: 'Připraveno', hint: 'Vybraná stránka s povoleným přístupem' },
      { key: 'busy', label: 'Spouštím…', hint: 'Čeká na přístup a spuštění' },
      { key: 'active', label: 'Aktivní', hint: 'Vrstva běží na stránce' },
      { key: 'denied', label: 'Přístup zamítnut', hint: 'Uživatel odmítl přístup k webu' },
      { key: 'gone', label: 'Karta nedostupná', hint: 'Karta byla zavřena nebo změněna' },
    ] },
  { id: 'screenshot', name: 'Screenshot', icon: Camera, kind: 'Quick Tool', sizes: tools, note: 'XS snímá viditelnou část, S nabízí i celou stránku, M všechny čtyři režimy a nastavení.',
    motion: 'Skenovací linka projede přímo volbami snímání. V S jsou to dvě vyšší dlaždice vedle sebe. Poslední snímek a galerie zůstávají dostupné.',
    states: [
      { key: 'none', label: 'Bez stránky', hint: 'Vést k výběru stránky v záhlaví' },
      { key: 'live', label: 'Živá stránka', hint: 'Vybraná karta je připravená ke snímání' },
      { key: 'last', label: 'Poslední snímek', hint: 'Živá stránka a dříve pořízený snímek' },
      { key: 'lastNone', label: 'Snímek bez stránky', hint: 'Poslední snímek, ale žádná vybraná karta' },
    ] },
  { id: 'converter', name: 'WebP Konvertor', icon: Image, kind: 'Quick Tool', sizes: tools, note: 'Výběr nebo přetažení obrázků bez závislosti na URL. Převod spouští uživatel v plném konvertoru.',
    motion: 'Přerušovaný okraj plochy se rozběhne a šipka se zvedne při najetí i při skutečném přetažení souboru. Výběr souborů zůstává samostatným tlačítkem.',
    states: [
      { key: 'idle', label: 'Výchozí', hint: 'Plocha pro přetažení a výběr souborů' },
      { key: 'drag', label: 'Přetažení', hint: 'Soubory nad widgetem' },
      { key: 'limit', label: 'Překročený limit', hint: 'Soubor nad 40 MB' },
      { key: 'type', label: 'Nepodporovaný soubor', hint: 'Soubor není obrázek' },
      { key: 'busy', label: 'Převod probíhá', hint: 'Konvertor ještě zpracovává předchozí dávku' },
    ] },
  { id: 'editor', name: 'AXO Editor', icon: ImagePlus, kind: 'Quick Tool', sizes: tools, note: 'Jeden obrázek z počítače nebo poslední snímek ze Screenshotu otevře v plném Editoru.',
    motion: 'Stejná plocha pro přetažení jako u WebP. Náhled posledního snímku se při najetí mírně zvedne.',
    states: [
      { key: 'idle', label: 'Výchozí', hint: 'Bez posledního snímku' },
      { key: 'shot', label: 'Poslední snímek', hint: 'Snímek ze Screenshotu je k úpravě' },
      { key: 'drag', label: 'Přetažení', hint: 'Obrázek nad widgetem' },
      { key: 'many', label: 'Více souborů', hint: 'Editor otevírá jeden obrázek' },
      { key: 'type', label: 'Nepodporovaný soubor', hint: 'Soubor není obrázek' },
    ] },
  { id: 'qr', name: 'QR Generátor', icon: QrCode, kind: 'Quick Tool', sizes: tools, note: 'QR z adresy v liště, vlastní URL nebo textu. QR se v galerii skutečně vytvoří a jde načíst.',
    motion: 'Nový QR se odkryje shora dolů jednou. Rohové značky na tlačítku se při najetí přiblíží.',
    states: [
      { key: 'none', label: 'Bez stránky', hint: 'Vlastní URL nebo text' },
      { key: 'url', label: 'Adresa v liště', hint: 'Vybraná stránka' },
      { key: 'result', label: 'Výsledek', hint: 'QR vytvořený z adresy' },
      { key: 'error', label: 'Chyba', hint: 'Neplatná adresa' },
    ] },
  { id: 'pdf', name: 'PDF dokumenty', icon: FileText, kind: 'Quick Tool', sizes: tools, note: 'Vyhledání PDF na vybrané stránce, ZIP a první tři dokumenty v pořadí stránky.',
    motion: 'Šipka stažení se při najetí pohne dolů. Nalezené dokumenty se při přehrání jednou postupně objeví.',
    states: [
      { key: 'none', label: 'Bez stránky', hint: 'Vést k výběru stránky' },
      { key: 'before', label: 'Před načtením', hint: 'Stránka vybraná, PDF se zatím nehledala' },
      { key: 'loading', label: 'Vyhledávání', hint: 'Načítání stránky' },
      { key: 'result', label: 'Výsledek', hint: 'Ceníky a dokumenty · 51 PDF' },
      { key: 'empty', label: 'Bez PDF', hint: 'Stránka žádné PDF neobsahuje' },
    ] },
]
export const defOf = (id: Id) => defs.find(d => d.id === id)!

const Btn = ({ children, primary, onClick, className = '', ...rest }: { children: ReactNode; primary?: boolean; onClick?: () => void; className?: string; [k: string]: unknown }) =>
  <button type="button" className={'btn ' + (primary ? 'primary ' : '') + className} onClick={onClick} {...rest}>{children}</button>

function Head({ def, size, action }: { def: Def; size: Size; action?: ReactNode }) {
  const Icon = def.icon!
  return <header><h2><Icon className="ico" aria-hidden />{def.name}</h2>{size !== 'XS' && action}</header>
}

/** One tile at its real size. Local state covers only what the user does in the gallery (drag, files, QR, layer). */
export function Tile({ id, size, state, act, frame }: { id: Id; size: Size; state: string; act: Act; frame?: boolean }) {
  const [w, h] = dims[size]
  const [run, setRun] = useState(0)
  const style = frame ? undefined : { width: w, height: h }
  const play = (label: string) => { act(label); setRun(n => n + 1) }
  const props = { size, state, act: play, run }
  const body = id === 'office' ? <Office {...props} /> : id === 'clock' ? <Clock {...props} /> : id === 'date' ? <DateCard {...props} />
    : id === 'inspector' ? <Inspector {...props} /> : id === 'preflight' ? <Preflight {...props} /> : id === 'xray' ? <Xray {...props} />
    : id === 'screenshot' ? <Screenshot {...props} /> : id === 'converter' || id === 'editor' ? <Images editor={id === 'editor'} {...props} />
    : id === 'qr' ? <Qr {...props} /> : <Pdf {...props} />
  return <article className={'w w-' + id} data-size={size} data-state={state} data-run={run % 2 ? 'a' : run ? 'b' : undefined} style={style}
    aria-label={defOf(id).name + ' ' + size}>{body}</article>
}
type P = { size: Size; state: string; act: Act; run: number }

/* ---------- Pevné widgety ---------- */
function Office({ state, act }: P) {
  return <div className="office" data-night={state === 'night'}>
    <img src={dayOffice} alt="Axolotl u notebooku s výhledem na Brumlovku" />
    <img src={nightOffice} alt="" className="night" />
    {state === 'edit' ? <span className="corner" aria-label="Pevný widget"><LockKeyhole /></span>
      : <button type="button" className="corner" aria-label="Přizpůsobit Dashboard" onClick={() => act('Přizpůsobit Dashboard')}><MoreHorizontal /></button>}
  </div>
}
const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
const segments = ['4,2 22,2 19,6 7,6', '24,4 24,22 20,19 20,7', '24,26 24,44 20,41 20,29', '4,46 22,46 19,42 7,42', '2,26 2,44 6,41 6,29', '2,4 2,22 6,19 6,7', '5,24 8,22 18,22 21,24 18,26 8,26']
function useNow() {
  const [now, set] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => set(new Date()), 1000); return () => clearInterval(t) }, [])
  return now
}
function Clock({ state }: P) {
  const now = useNow()
  const time = state === 'day' ? '10:24' : state === 'night' ? '21:07' : now.toTimeString().slice(0, 5)
  const night = state === 'night' || (state === 'live' && (now.getHours() < 6 || now.getHours() >= 18))
  return <div className="clock" data-night={night} data-live={state === 'live'}>
    <time dateTime={time} aria-label={time}><svg viewBox="0 0 156 58" fill="currentColor" aria-hidden>
      {[...time].map((n, i) => n === ':' ? <g key={i} className="colon"><rect x="75" y="18" width="6" height="6" rx="1" /><rect x="75" y="34" width="6" height="6" rx="1" /></g>
        : <g key={i} transform={'translate(' + [4, 36, 0, 94, 126][i] + ',5)'}>{segments.map((p, j) =>
          <polygon key={j} points={p} opacity={digits[+n].includes('abcdefg'[j]) ? 1 : 0.07} />)}</g>)}
    </svg></time>
  </div>
}
function DateCard({ state }: P) {
  const now = useNow()
  return <div className="date">
    <strong>{now.toLocaleDateString('cs-CZ', { month: 'long' })}</strong>
    <b className="day">{now.getDate()}</b>
    <span>{now.toLocaleDateString('cs-CZ', { weekday: 'long' })}</span>
    {state === 'edit' && <span className="corner" aria-label="Pevný widget"><LockKeyhole /></span>}
  </div>
}

/* ---------- Moduly ---------- */
const def = (id: Id) => defOf(id)
function Spin({ text }: { text: string }) { return <p className="line status"><LoaderCircle className="spin" aria-hidden />{text}</p> }
const Url = ({ children }: { children: ReactNode }) => <b className="tech" title={String(children)}>{children}</b>

function Inspector({ size, state, act }: P) {
  const d = def('inspector'), xs = size === 'XS', big = size === 'M' || size === 'L'
  const launch = <Btn primary className="go go-search" onClick={() => act('Spustit analýzu')}><Search className="ico-go" aria-hidden />Spustit analýzu</Btn>
  const open = (t = 'Otevřít Inspector') => <Btn primary onClick={() => act(t)}>{t}</Btn>
  const row = (p: { url: string; short: string; at: string; date: string; headings: number; links: number }, date = true) => <button type="button" className="row" key={p.url} onClick={() => act('Otevřít uloženou analýzu · ' + p.short)}>
    <Url>{p.short}</Url>{size === 'L' && <span>{p.headings} nadp. · {p.links} odk.</span>}<span>{date ? p.date + ' · ' : ''}{p.at}</span></button>
  const card = (action: ReactNode, body: ReactNode) => <><Head def={d} size={size} action={action} /><div className="body">{body}</div>{xs && action}</>
  if (state === 'running') return card(open(), <><Spin text="Probíhá analýza…" />{!xs && <p className="tech muted">{pages.hbo.short}</p>}</>)
  if (state === 'failed') return card(<Btn primary onClick={() => act('Zkusit znovu')}>Zkusit znovu</Btn>, <>
    <p className="alert" role="status">{captureError}</p>{!xs && <p className="tech muted">{pages.hbo.short}</p>}
    {size === 'L' && <><b className="label">Poslední uložená analýza</b>{row(pages.hbo)}</>}</>)
  if (state === 'done') {
    const p = pages.hbo
    const stats: [string, string, number][] = [['Nadpisy', 'nadpisů', p.headings], ['Odkazy a CTA', 'odkazů', p.links], ['Obrázky', 'obrázků', p.images], ['Strukturovaná data', 'bloků dat', p.structured]]
    return card(open(), <>
      <div className="line"><Url>{p.short}</Url><span>{p.at}</span></div>
      {!xs && <div className="stats">{stats.slice(0, size === 'L' ? 4 : 3).map(([s, l, n]) =>
        <button type="button" key={s} onClick={() => act('Otevřít sekci ' + s)}><b className="num">{n}</b><span>{l}</span><ArrowUpRight className="hint-arrow" aria-hidden /></button>)}</div>}
      {big && <p className="muted ellipsis">Aktuální analýza · {p.title}</p>}</>)
  }
  if (state === 'saved' || state === 'older')
    return card(<Btn primary onClick={() => act('Spustit novou analýzu')}>Spustit novou analýzu</Btn>, <>
      {!xs && <p className="muted">{state === 'saved' ? 'Poslední uložená analýza' : 'Starší záznam'}</p>}{row(pages.hbo)}</>)
  if (state === 'target') return card(launch, big ? <>
    <div className="line"><Url>{pages.ceniky.short}</Url></div>
    <div><p className="muted">Co Inspector analyzuje</p><div className="areas">{['Metadata a OG', 'Nadpisy a struktura', 'Odkazy a CTA', 'Obrázky a assety', 'Ceny a nabídky', 'Strukturovaná data'].map(a => <span key={a}>{a}</span>)}</div></div>
    <p className="muted">Pro tuto stránku zatím nemáte analýzu.</p></> : <Url>{pages.ceniky.short}</Url>)
  if (state === 'history') return card(launch, !xs ? <div className="history">{[pages.ceniky, pages.hbo].slice(0, big ? 3 : 1).map(p => row(p))}</div> : <p className="muted">Prozkoumejte stránku</p>)
  return card(launch, big ? <div className="blank"><Search className="blank-ico" aria-hidden /><b>Zatím žádné analýzy</b><p className="muted">Spusťte první analýzu a prozkoumejte obsah stránky.</p></div>
    : <p className="muted">Prozkoumejte stránku</p>)
}

function Preflight({ size, state, act }: P) {
  const d = def('preflight'), xs = size === 'XS', big = size === 'M' || size === 'L'
  const launch = <Btn primary className="go go-check" onClick={() => act('Spustit kontrolu')}><ListChecks className="ico-go" aria-hidden />Spustit kontrolu</Btn>
  const card = (action: ReactNode, body: ReactNode) => <><Head def={d} size={size} action={action} /><div className="body">{body}</div>{xs && action}</>
  const areas = big && <div><p className="muted">Co Preflight kontroluje</p><div className="areas">{['Metadata a indexace', 'Ceny a nabídky', 'Strukturovaná data', 'Obrázky', 'Odkazy', 'Responzivita'].map(a => <span key={a}>{a}</span>)}</div></div>
  if (state === 'running') return card(<Btn primary onClick={() => act('Otevřít Preflight')}>Otevřít Preflight</Btn>, <><Spin text="Probíhá kontrola…" />{!xs && <p className="tech muted">{pages.hbo.short}</p>}</>)
  if (state === 'failed') return card(<Btn primary onClick={() => act('Zkusit znovu')}>Zkusit znovu</Btn>, <><p className="alert" role="status">{captureError}</p>{!xs && <p className="tech muted">{pages.hbo.short}</p>}</>)
  const result = ({ warning: preflight.warning, error: preflight.error, pending: preflight.pending, ready: preflight.ready, partial: preflight.partial } as Record<string, (typeof preflight)[keyof typeof preflight]>)[state]
  if (result) {
    const partial = 'areas' in result
    return card(<Btn primary onClick={() => act('Otevřít výsledek')}>Otevřít výsledek</Btn>, <>
      <div className="line verdict" data-state={result.state}><i className="dot" aria-hidden /><b>{partial ? `Dílčí kontrola · ${result.areas}/8 · ${result.state}` : xs ? result.state : result.title}</b>{!xs && <span>{result.at}</span>}</div>
      {big && <><div className="counts">{([['Chyby', result.errors, 'Chyba'], ['Varování', result.warnings, 'Varování'], ['K ověření', result.pending, 'Neověřeno'], ['V pořádku', result.ok, 'V pořádku']] as const).map(([l, n, s]) =>
        <div key={l} data-state={s} data-zero={n === 0}><span><i className="dot" aria-hidden />{l}</span><b className="num">{n}</b></div>)}</div>
        {size === 'L' && result.top.length > 0 && <p className="muted ellipsis">{result.top.join(' · ')}</p>}
        <p className="muted ellipsis">CMS Preview · <span className="tech">{result.page.short}</span></p></>}</>)
  }
  const target = state === 'target', history = state === 'history'
  return card(launch, <>
    {!xs && !history && <p className={target ? 'line' : 'line muted'}>{target ? <Url>{pages.ceniky.short}</Url> : 'Kontrola stránky před publikací'}</p>}
    {!xs && history && <button type="button" className="row" onClick={() => act('Otevřít dřívější kontrolu')}><Url>{pages.hbo.short}</Url><span>18. 12. · 17:45</span></button>}
    {areas}{xs && <p className="muted">Kontrola stránky</p>}</>)
}

function Xray({ size, state, act }: P) {
  const d = def('xray'), xs = size === 'XS', m = size === 'M'
  const [layer, choose] = useState<keyof typeof xrayLayers>('Universal')
  const tab = state !== 'none'
  const name = xrayLayers[m ? layer : 'Universal']
  const status = state === 'active' ? 'Aktivní · ' + name : state === 'busy' ? 'Spouštím…' : state === 'denied' ? 'Přístup zamítnut' : state === 'gone' ? 'Karta nedostupná' : name
  const action = state === 'active' ? <Btn primary onClick={() => act('Přejít na stránku')}>Přejít na stránku</Btn>
    : tab ? <Btn primary className="go go-scan" disabled={state === 'busy'} onClick={() => act('Spustit X-Ray · ' + name)}><Scan className="ico-go" aria-hidden />Spustit X-Ray</Btn>
    : <Btn primary onClick={() => act('Otevřít X-Ray')}>Otevřít X-Ray</Btn>
  return <><Head def={d} size={size} action={action} /><div className="body">
    {xs && tab && <p role="status" className={'muted ' + (state === 'denied' || state === 'gone' ? 'alert' : '')}>{state === 'active' && <i className="live" aria-hidden />}{status}</p>}
    {!xs && <div className="line">{state === 'active' ? <b className="live-label"><i className="live" aria-hidden />{status}</b> : tab ? <Url>{pages.hbo.short}</Url> : <span className="muted">Vyberte stránku v záhlaví.</span>}
      {state === 'active' ? <Btn onClick={() => act('Vypnout X-Ray')}>Vypnout</Btn> : tab && <span role="status" className={state === 'denied' || state === 'gone' ? 'alert' : ''}>{status}</span>}</div>}
    {m && state !== 'active' && <fieldset disabled={state === 'busy'}><legend className="muted">Vyberte vrstvu</legend><div className="layers">
      {(Object.keys(xrayLayers) as (keyof typeof xrayLayers)[]).map(k => <button type="button" key={k} aria-pressed={layer === k} onClick={() => choose(k)}>{xrayLayers[k]}</button>)}</div></fieldset>}
  </div>{xs && action}</>
}

/* ---------- Quick Tools ---------- */
function Screenshot({ size, state, act }: P) {
  const d = def('screenshot'), xs = size === 'XS', m = size === 'M'
  const ready = state === 'live' || state === 'last', last = state === 'last' || state === 'lastNone'
  const action = xs ? <Btn primary className={ready ? 'scan' : ''} onClick={() => act(ready ? 'Viditelná část' : 'Vybrat stránku')}>{ready && <Monitor aria-hidden />}{ready ? 'Viditelná část' : 'Vybrat stránku'}</Btn>
    : m ? <Btn onClick={() => act('Nastavení snímání')}><Settings2 aria-hidden />Nastavení</Btn>
    : ready ? <span className="pill">Živá stránka</span> : <Btn primary onClick={() => act('Vybrat stránku')}>Vybrat stránku</Btn>
  return <><Head def={d} size={size} action={action} /><div className={'body shot' + (last ? ' with-last' : '')}>
    {!xs && (ready ? <div className="modes" data-count={m ? 4 : 2}>
      <button type="button" className="mode primary scan" onClick={() => act('Viditelná část')}><Monitor aria-hidden />Viditelná část</button>
      <button type="button" className="mode scan" onClick={() => act('Celá stránka')}><PanelsTopLeft aria-hidden />Celá stránka</button>
      {m && <><button type="button" className="mode scan" onClick={() => act('HTML prvek')}><CodeXml aria-hidden />HTML prvek</button>
        <button type="button" className="mode scan" onClick={() => act('Vlastní výřez')}><Crop aria-hidden />Vlastní výřez</button></>}
    </div> : <button type="button" className="row" onClick={() => act('Vybrat stránku v záhlaví')}>Vyberte stránku v záhlaví.</button>)}
    {last && <div className="actions">
      <button type="button" className="link" onClick={() => act('Otevřít poslední snímek')}>Poslední snímek · 15:24</button>
      {m && <button type="button" className="link" onClick={() => act('Otevřít galerii')}><GalleryHorizontalEnd aria-hidden />Galerie (3)</button>}</div>}
  </div>{xs && action}</>
}

function Images({ size, state, act, editor }: P & { editor: boolean }) {
  const d = def(editor ? 'editor' : 'converter'), xs = size === 'XS'
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [picked, setPicked] = useState<string>()
  const preset = { limit: 'Soubor překračuje 40 MB.', type: 'Vyberte obrázek.', busy: 'Počkejte na dokončení převodu.', many: 'Vyberte jeden obrázek.' } as Record<string, string>
  const error = picked ?? preset[state]
  const dragging = drag || state === 'drag'
  const shot = editor && state === 'shot'
  function check(files: FileList | null) {
    setDrag(false)
    if (!files?.length) return
    const list = Array.from(files)
    const message = editor && list.length !== 1 ? 'Vyberte jeden obrázek.'
      : !editor && list.some(f => f.size > 40 * 1024 * 1024) ? 'Soubor překračuje 40 MB.'
      : list.some(f => !f.type.startsWith('image/') && !/\.(avif|ico|svg|jpe?g|png|gif|webp|bmp)$/i.test(f.name)) ? 'Vyberte obrázek.' : ''
    setPicked(message || undefined)
    act(message ? 'Kontrola souboru · ' + message : 'Ukázka přetažení · souborů: ' + list.length + ' · bez převodu a odesílání')
  }
  const choose = () => input.current?.click()
  const action = <Btn primary onClick={choose}>{error ? 'Vybrat znovu' : editor ? 'Vybrat obrázek' : 'Vybrat obrázky'}</Btn>
  return <div className="upload" data-drag={dragging}
    onDragOver={e => { e.preventDefault(); setDrag(true) }}
    onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDrag(false) }}
    onDrop={e => { e.preventDefault(); check(e.dataTransfer.files) }}>
    <input hidden ref={input} type="file" multiple={!editor} accept="image/*,.ico,.avif,.svg" onChange={e => { check(e.target.files); e.target.value = '' }} />
    <Head def={d} size={size} action={action} />
    <div className="body">{error ? <p className="alert" role="alert">{error}</p> : <>
      {(!shot || !xs) && <button type="button" className="drop" onClick={choose}><Upload aria-hidden />
        <span>{dragging ? (editor ? 'Pusťte obrázek sem' : 'Pusťte obrázky sem') : editor ? 'Přetáhněte sem obrázek' : 'Přetáhněte obrázky sem'}</span></button>}
      {shot && <button type="button" className="last" onClick={() => act('Upravit snímek v Editoru')}>
        {size === 'M' && <img src={lastShot} alt="Poslední snímek" />}<span>Upravit snímek{!xs && ' · 15:24'}{size === 'M' && ' · www.o2.cz'}</span></button>}
      {!editor && size === 'M' && <p className="muted center">JPG, PNG, GIF, SVG, WebP, AVIF, BMP, ICO · max. 40 MB na soubor</p>}
    </>}</div>
    {xs && action}
  </div>
}

function Qr({ size, state, act }: P) {
  const d = def('qr'), xs = size === 'XS', m = size === 'M'
  const url = state === 'none' ? '' : pages.hbo.url
  const [type, choose] = useState<'URL' | 'Text'>('URL')
  const [value, setValue] = useState(state === 'error' ? 'o2 cz/tarify' : '')
  const [svg, setSvg] = useState('')
  const [error, warn] = useState(state === 'error' ? 'Ověřte adresu URL.' : '')
  const input = value || (type === 'URL' ? url : '')
  function generate(text = input) {
    warn('')
    try {
      const payload = qrPayload(type, text, '', '')
      if (!payload.trim()) return warn('Zadejte obsah.')
      setSvg(renderQr(encodeQr(payload, false), { style: qrStyles[0], foreground: '#00001E', background: '#FFFFFF', transparent: false,
        margin: 4, whiteLogo: false, logoSize: 18, width: 1024, height: 1024 }))
    } catch { warn(type === 'URL' ? 'Ověřte adresu URL.' : 'Zkraťte text.') }
  }
  useEffect(() => { if (state === 'result') generate(pages.hbo.url) }, [])
  const action = <Btn primary className="go go-qr" onClick={() => act(xs && url ? 'QR z adresy v liště' : svg ? 'Upravit v generátoru' : 'Otevřít generátor')}>
    {xs && url ? 'QR z adresy v liště' : svg ? 'Upravit v generátoru' : 'Otevřít generátor'}</Btn>
  return <><Head def={d} size={size} action={action} /><div className="body">
    {xs ? <p className="muted">{url ? 'Aktuální stránka v liště' : 'Vlastní URL nebo text'}</p>
      : svg ? <div className="qr-result">{m && <img className="qr-img" alt="Náhled QR kódu" src={qrPreview(svg)} />}
        <Btn className="go-down" onClick={() => act('Stáhnout PNG · v galerii se nestahuje')}><Download aria-hidden />Stáhnout PNG</Btn>
        <Btn onClick={() => { setSvg(''); setValue(''); warn('') }}>Nový QR</Btn></div>
      : <form onSubmit={e => { e.preventDefault(); generate() }}>
        {m && <div className="layers two">{(['URL', 'Text'] as const).map(t => <button type="button" key={t} aria-pressed={t === type} onClick={() => { choose(t); setValue(''); warn('') }}>{t}</button>)}</div>}
        <div className="actions"><input className="field" aria-label={'QR ' + type} placeholder={type === 'Text' ? 'Vlastní text' : url ? pages.hbo.short : 'Vlastní URL'}
          value={value} onChange={e => { setValue(e.target.value); warn('') }} /><button className="btn">Vytvořit QR</button></div>
      </form>}
    {error && <span role="alert" className="alert">{error}</span>}
  </div>{xs && action}</>
}

function Pdf({ size, state, act }: P) {
  const d = def('pdf'), xs = size === 'XS'
  const targets = state === 'result' ? pdfs : state === 'empty' ? { total: 0, list: [] } : undefined
  const action = <Btn primary onClick={() => act(targets ? 'Otevřít seznam' : state === 'none' ? 'Vybrat stránku' : 'Najít PDF')} disabled={state === 'loading'}>
    {targets ? 'Otevřít seznam' : state === 'loading' ? 'Načítání…' : state === 'none' ? 'Vybrat stránku' : 'Najít PDF'}</Btn>
  return <><Head def={d} size={size} action={action} /><div className="body">
    {targets ? <>
      <div className="line"><span>{targets.total ? targets.total + ' PDF' : 'Žádné PDF na stránce'}</span>
        {!xs && targets.total > 0 && <Btn className="go-down" onClick={() => act('Stáhnout ZIP · v galerii se nestahuje')}><Download aria-hidden />Stáhnout ZIP</Btn>}</div>
      {size === 'M' && targets.list.map(([t, s], i) => <div className="line doc" key={t} style={{ ['--i' as string]: i }}><b className="ellipsis">{t}</b><span>{s}</span>
        <button type="button" className="icon go-down" aria-label={'Stáhnout PDF ' + (i + 1)} onClick={() => act('Stáhnout PDF · ' + t)}><Download aria-hidden /></button></div>)}
    </> : state === 'loading' ? <Spin text="Vyhledávám PDF…" /> : <p className="line muted">{state === 'none' ? 'Vyberte stránku v záhlaví.' : 'Vyhledat dokumenty na stránce'}</p>}
  </div>{xs && action}</>
}
