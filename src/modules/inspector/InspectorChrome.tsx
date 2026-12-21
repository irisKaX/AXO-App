import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { PanelsTopLeft, Boxes, Braces, CodeXml, FileSearch, Globe2, Heading, Image, Layers3, LayoutGrid, Link2, LoaderCircle, MonitorSmartphone, ScanSearch, Search, Share2, Tags } from 'lucide-react'
import type { SiteAction } from '../../core/bridge/useSiteAction'
import type { PageCaptureProps } from '../../components/PageCapture'
import { labels, sections, type Section } from './sections'
import { Glide } from '../../design/Motion'

/** AXO Aurora: the ten sections in three named groups, so the list reads as a map of the page. */
const groupStart: Partial<Record<Section, string>> = { Metadata: 'Obsah stránky', 'Structured Data': 'Technické' }

export const icons = {
  Overview: LayoutGrid, Metadata: FileSearch, Headings: Heading, Links: Link2, Images: Image, Offers: Tags,
  'Structured Data': Braces, Social: Share2, Display: MonitorSmartphone, Assets: Boxes,
}
const units = { Headings: 'Nadpisy na celé stránce', Links: 'Výskyty na celé stránce', Offers: 'Částky v JSON-LD',
  'Structured Data': 'Bloky JSON-LD', Social: 'Značky Open Graph', Display: 'Pořízené náhledy', Assets: 'Obrázky a komponenty' }
export function InspectorNav({ counts, section, select, imageUnit }: {
  counts: Partial<Record<Section, number | undefined>>; section: Section; select: (next: Section) => void; imageUnit: string
}) {
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const button = active.current
    if (!button?.parentElement) return
    const list = button.parentElement
    const r = button.getBoundingClientRect(), box = list.getBoundingClientRect()
    if (r.left < box.left || r.right > box.right) list.scrollLeft += r.left - box.left - 10
    if (r.top < box.top || r.bottom > box.bottom) list.scrollTop += r.top - box.top - 10
  }, [section])
  return <nav aria-label="Sekce Page Inspectoru" className="panel inspector-nav flex min-w-0">
    {sections.map(name => {
      const Icon = icons[name]
      const group = groupStart[name]
      const unit = name === 'Images' ? imageUnit + ' v obsahu' : name === 'Metadata' || name === 'Overview' ? undefined : units[name]
      return <Fragment key={name}>
      {group && <span className="ax-nav-group" aria-hidden="true">{group}</span>}
      <button data-section={name} className="nav-item" ref={name === section ? active : undefined}
        title={unit} aria-current={section === name ? 'page' : undefined} onClick={() => select(name)}>
        <Icon size={18} strokeWidth={1.85} aria-hidden/>{labels[name]}{counts[name] !== undefined && <span>{counts[name]}</span>}
        {/* Last child: the count stays the button's first span. */}
        {section === name && <Glide id="pi-nav-glide" className="ax-glide" />}
      </button>
      </Fragment>
    })}
  </nav>
}

const areas = [
  [Search, 'Vyhledávání a sdílení', 'Metadata, indexace a náhledy na sociálních sítích'],
  [Layers3, 'Obsah stránky', 'Nadpisy, odkazy, obrázky, ceny a nabídky'],
  [CodeXml, 'Technické detaily', 'JSON-LD, assety a zobrazení na zařízeních'],
] as const

export function InspectorStart({ page, url, allowed, site, launch, context, notice, loading }: {
  page: PageCaptureProps; url: string; allowed: boolean; site: SiteAction; launch: () => void
  context: ReactNode; notice: ReactNode; loading: boolean
}) {
  const reading = page.reading, waiting = site.status === 'asking'
  const disconnected = page.connection.label !== 'Connected'
  const failure = page.capture && 'error' in page.capture
  const choose = () => document.querySelector<HTMLButtonElement>('.app-header .url-trigger')?.click()
  const status = reading ? 'Probíhá analýza' : loading ? 'Načítání uložené evidence' : disconnected ? 'Bez připojení'
    : failure ? 'Čtení se nezdařilo' : !url ? 'Výběr stránky' : waiting ? 'Čekám na souhlas' : !allowed ? 'Je potřeba přístup' : 'Připraveno k analýze'
  return <div className="pi-start" data-inspector-single="" data-inspector-state={reading ? 'reading' : loading ? 'loading' : failure ? 'error' : 'empty'}>
    <div className="pi-hero">
      <div className="pi-copy">
        <div className="pi-status" role="status">{reading || loading || waiting ? <LoaderCircle size={16} className="spin"/> : <Globe2 size={16}/>}{status}</div>
        <h2>{reading ? <>Analyzuji <em>stránku</em></> : !url ? <>Vyberte <em>stránku</em></> : <>Prozkoumejte <em>stránku</em></>}</h2>
        {context}{notice}
        {!context && <p className="pi-lead">{!url ? 'Vyberte otevřenou kartu nebo zadejte adresu webu. Potom spusťte kompletní analýzu.'
          : reading ? 'Načítám obsah stránky a připravuji přehled pro všechny oblasti.'
          : waiting ? 'Potvrďte přístup k vybrané stránce v okně prohlížeče.'
          : !allowed ? 'Při spuštění povolte přístup k vybranému webu. AXO pak analyzuje celou stránku.'
          : 'Získejte přehled o obsahu, struktuře i technických detailech stránky v jedné analýze.'}</p>}
        <div className="pi-start-actions">
          {url ? <button className="ui-button ui-button-primary" data-inspect="" disabled={reading || waiting || disconnected}
            onClick={launch}><ScanSearch size={20}/>{reading ? 'Probíhá analýza…' : 'Analyzovat'}</button>
            : <button className="ui-button ui-button-primary" onClick={choose}><PanelsTopLeft size={17}/>Vybrat stránku</button>}
          {url && !context && !reading && !loading && allowed && <span>Stránka zatím nebyla analyzována</span>}
        </div>
      </div>
      <PageLayers/>
    </div>
    <div className="pi-areas">{areas.map(([Icon, name, text]) => <div key={name}>
      <Icon aria-hidden size={24}/><div><h3>{name}</h3><p>{text}</p></div>
    </div>)}</div>
  </div>
}

/** The planes represent rendered content, its structure and the underlying markup.
 * The scanning plane moves only while the bridge is reading. */
function PageLayers() {
  return <div className="pi-art" aria-hidden>
    <svg viewBox="0 0 540 385" fill="none">
      <defs>
        <linearGradient id="pi-depth"><stop stopColor="#0d143e"/><stop offset="1" stopColor="#251176"/></linearGradient>
        <linearGradient id="pi-structure" x2="1" y2=".6"><stop stopColor="#913cff"/><stop offset="1" stopColor="#4900dc"/></linearGradient>
        <linearGradient id="pi-cover" x2="1" y2=".8"><stop stopColor="#008bff"/><stop offset=".58" stopColor="#0050ff"/><stop offset="1" stopColor="#0038cd"/></linearGradient>
        <linearGradient id="pi-glass" x2="0" y2="1"><stop stopColor="white"/><stop offset="1" stopColor="#edf4ff"/></linearGradient>
        <linearGradient id="pi-beam" x2="0" y2="1"><stop stopColor="#00eaff" stopOpacity="0"/><stop offset="1" stopColor="#00eaff" stopOpacity=".7"/></linearGradient>
        <rect id="pi-plane" width="300" height="222" rx="19"/>
        <pattern id="pi-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" stroke="white" opacity=".22" strokeWidth="1.5"/></pattern>
      </defs>
      <g stroke="currentColor" opacity=".26" strokeDasharray="3 5">
        <path d="m3 160 382-148M129 352l392-151M52 72l458 305M244 7l290 195"/>
      </g>
      <g className="pi-leaf" transform="translate(0 131)">
        <g transform="matrix(.90 -.35 .72 .49 55 130)">
          <use href="#pi-plane" fill="url(#pi-depth)" stroke="#100961" strokeWidth="3"/>
          <path d="M24 144h110m-89 16h65m14 0h47m-126 16h40m17 0h25M24 193h122" stroke="#61ddff" strokeWidth="6" strokeLinecap="round"/>
          <path d="M132 160h33m-69 16h39M106 193h58" stroke="#ff80ca" strokeWidth="6" strokeLinecap="round"/>
          <path d="m217 157-18 17 18 17m40-34 18 17-18 17m-11-45-18 56" stroke="white" strokeWidth="7" strokeLinejoin="round"/>
        </g>
      </g>
      <g className="pi-leaf" transform="translate(0 73)">
        <g transform="matrix(.90 -.35 .72 .49 55 130)">
          <use href="#pi-plane" y="5" fill="#3601ac"/>
          <use href="#pi-plane" fill="url(#pi-structure)" stroke="#a864ff" strokeWidth="2"/>
          <use href="#pi-plane" fill="url(#pi-grid)"/>
          <g stroke="white" strokeWidth="3"><path d="M150 76v78M49 172v-18h202v18M150 154v18"/>
            {[21,122,223].map(x=><rect key={x} x={x} y="172" width="56" height="28" rx="6"/>)}</g>
        </g>
      </g>
      <g className="pi-leaf">
        <g transform="matrix(.90 -.35 .72 .49 55 130)">
          <use href="#pi-plane" y="7" fill="#89adff" stroke="#0050ff" strokeWidth="2"/>
          <use href="#pi-plane" fill="url(#pi-glass)" stroke="#0050ff" strokeWidth="2"/>
          <path d="M0 38h300" stroke="#92b6ff" strokeWidth="2"/>
          {[22,36,50].map(x=><circle key={x} cx={x} cy="20" r="4" fill="#0050ff"/>)}
          <rect x="76" y="14" width="152" height="12" rx="6" fill="#dae6ff"/>
          <rect x="17" y="52" width="266" height="106" rx="10" fill="url(#pi-cover)"/>
          <path d="M152 158l43-52 27 24 33-37 28 27v28q0 10-10 10Z" fill="#11e3fe"/>
          <path d="m191 158 54-49 38 26v13q0 10-10 10Z" fill="#0124a7"/>
          <circle cx="221" cy="85" r="13" fill="#ffb400"/>
          <path d="M36 80h102m-102 18h73" stroke="white" strokeWidth="10" strokeLinecap="round"/>
          <rect x="31" y="121" width="58" height="17" rx="8.5" fill="white"/>
          {[18,110,202].map(x=><g key={x} transform={'translate('+x+' 173)'}>
            <rect width="25" height="26" rx="5" fill="#0050ff"/>
            <path d="M35 6h44m-44 12h26" stroke="#466295" strokeWidth="5" strokeLinecap="round"/>
          </g>)}
          <g className="pi-scan"><path d="M-15 -57h330V0H-15z" fill="url(#pi-beam)"/><path d="M-15 0h330" stroke="#01efff" strokeWidth="4"/></g>
        </g>
      </g>
      <g fill="currentColor">
        <circle cx="92" cy="77" r="4"/><circle cx="444" cy="291" r="4"/>
        <path d="M395 36q1 14 15 15-14 1-15 15-1-14-15-15 14-1 15-15M124 268q1 10 11 11-10 1-11 11-1-10-11-11 10-1 11-11"/>
      </g>
    </svg>
  </div>
}
