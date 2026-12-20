import type { ReactNode } from 'react'
import { ChevronRight, Code2, FileText, Heading, Image as ImageIcon, Link2, Monitor, Package, Share2, Smartphone, Tablet, Tag } from 'lucide-react'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { Collection } from '../../core/collector/collector'
import type { RobotsState } from '../../core/collector/profile'
import { isPageContent } from '../../core/collector/relevance'
import { pageAddress } from '../../core/data/identity'
import type { ResponsiveRender } from '../../core/bridge/responsive'
import type { LinkRow } from './linkAnalysis'
import { characters, guides, type LengthGuide } from './metadataRules'
import { labels, type Section } from './sections'

/** #94 I3/I4: robots in the words of the detail: explicit directives, the default of the DOM and an unverified header. */
export function robotsSummary(robots: RobotsState) {
  const value = [robots.index, robots.follow].map(d => d === 'unknown' ? 'nezjištěno' : d).join(', ')
  const parts = [value + (robots.explicitIndex || robots.explicitFollow ? '' : robots.index === 'unknown' ? '' : ' (výchozí v DOM)')]
  if (robots.header === 'unavailable') parts.push('HTTP hlavička neověřena')
  return parts.join(' · ')
}

/** The types of the JSON-LD blocks themselves (or of their @graph items), in order, without nested types. */
export function topTypes(blocks: string[]) {
  const types = new Set<string>()
  const add = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(add)
    const value = (node as Record<string, unknown>)
    if (value['@graph']) return add(value['@graph'])
    for (const type of [value['@type']].flat()) if (typeof type === 'string' && type.trim()) types.add(type.replace(/^https?:\/\/schema\.org\//i, ''))
  }
  for (const block of blocks) { try { add(JSON.parse(block)) } catch { /* Invalid JSON-LD has no type. */ } }
  return [...types]
}

type Images = { unit: string; unique?: number; occurrences?: number; noAlt?: number; thumbnails: { url: string; alt: string }[] }

export type OverviewProps = {
  collected: Collection | PageMetadata
  robots: RobotsState
  pageId?: string
  headingsComplete: boolean
  links: LinkRow[]
  images: Images
  cards?: PageMetadata['offerCards']
  structuredOffers: number
  types: string[]
  frames: ResponsiveRender[]
  busy: boolean
  assets?: { images: number; components: number }
  select: (section: Section) => void
}

/** A card of the overview opens its section; the main fact is large, the rest aligned below it (#94 I3, Adaptive Bento). */
function Card({ section, icon, title, aside, wide, children }: { section: Section; icon: ReactNode; title?: string; aside?: ReactNode; wide?: string; children: ReactNode }) {
  return <li className={'bento-card ' + (wide ?? '')} data-card={section}>
    <button type="button" className="bento-button" aria-label={labels[section] + ' · otevřít sekci'} data-open={section}>
      <span className="bento-head">
        <span className="bento-title">{icon}<span>{title ?? labels[section]}</span></span>
        <span className="bento-aside">{aside}<ChevronRight className="size-4" aria-hidden /></span>
      </span>
      {children}
    </button>
  </li>
}

function Meter({ label, value, guide }: { label: string; value: string; guide: LengthGuide }) {
  const length = characters(value)
  const scale = Math.max(guide.scale, length)
  return <span className="block min-w-0">
    <span className="flex justify-between gap-2 text-xs text-muted-foreground"><span>{label}</span>
      <span className="tabular-nums whitespace-nowrap">{length} znaků ({guide.min}–{guide.max})</span></span>
    <span className="bento-meter" aria-hidden><span style={{ left: guide.min / scale * 100 + '%', width: (guide.max - guide.min) / scale * 100 + '%' }} className="bento-range" />
      <span className="bento-value" style={{ width: Math.min(100, length / scale * 100) + '%' }} /></span>
  </span>
}

const stat = (value: ReactNode, label: string) => <span className="bento-stat"><span className="bento-number">{value ?? '—'}</span><span>{label}</span></span>

export function InspectorOverview(props: OverviewProps) {
  const { collected, robots, links, images, cards, frames } = props
  const canonical = pageAddress(collected.canonical)
  const h1 = collected.headings.filter(h => h.level === 1 && isPageContent(h))
  const level = (n: number) => collected.headings.filter(h => h.level === n).length
  const content = links.filter(r => isPageContent(r.detail)).length
  const kinds = { internal: links.filter(r => r.kind === 'internal').length, external: links.filter(r => r.kind === 'external').length,
    other: links.filter(r => r.kind === 'other').length }
  const og = (name: string) => collected.openGraph.find(p => p.name.trim().toLowerCase() === name)
  const ogImage = og('og:image')
  const host = (() => { try { return new URL(collected.url).hostname.replace(/^www\./, '').toUpperCase() } catch { return '' } })()
  const visibleCards = cards?.filter(c => c.visible) ?? []
  const devices = [['Desktop', 1440, Monitor], ['Tablet', 768, Tablet], ['Mobil', 390, Smartphone]] as const
  const total = links.length || 1
  return <ul className="bento" data-overview="" onClick={event => {
    const section = (event.target as Element).closest<HTMLElement>('[data-open]')?.dataset.open as Section | undefined
    if (section) props.select(section)
  }}>
    <Card section="Metadata" title="Metadata a náhled vyhledávání" icon={<FileText className="size-4" aria-hidden />} wide="bento-7">
      <span className="bento-serp">
        <span className="block truncate font-mono text-xs text-muted-foreground">{pageAddress(collected.url)?.href ?? collected.url}</span>
        <span className="bento-serp-title">{collected.title || 'Title neuveden'}</span>
        <span className="block text-sm text-muted-foreground">{collected.description || 'Description neuvedena'}</span>
      </span>
      <span className="grid gap-4 sm:grid-cols-2">
        <Meter label="Délka Title" value={collected.title} guide={guides.title} />
        <Meter label="Délka Description" value={collected.description} guide={guides.description} />
      </span>
      <span className="bento-foot">
        <span>Canonical: <b>{!collected.canonical ? 'neuveden' : !canonical ? 'neplatná adresa' : canonical.href === pageAddress(collected.url)?.href ? 'tato adresa' : 'jiná adresa'}</b></span>
        <span>Robots: <b>{robotsSummary(robots)}</b></span>
        <span>CMS ID: <b className="font-mono">{props.pageId ?? 've sběru nedostupné'}</b></span>
      </span>
    </Card>
    <Card section="Headings" icon={<Heading className="size-4" aria-hidden />} wide="bento-5"
      aside={<span className="bento-total">{collected.headings.length} celkem</span>}>
      <span className="bento-panel">
        <span className="block text-xs text-muted-foreground">{h1.length > 1 ? `Hlavní nadpis H1 · ${h1.length}× H1 v obsahu` : 'Hlavní nadpis H1'}</span>
        <span className="bento-h1">{h1.length ? '„' + (h1[0].text || 'text nedostupný') + '“' : props.headingsComplete ? 'Chybí H1' : 'Nezjištěno (částečná data)'}</span>
      </span>
      <span className="grid grid-cols-6 gap-1.5 text-center">
        {[1, 2, 3, 4, 5, 6].map(n => <span key={n} className="bento-level"><span>H{n}</span><b>{level(n)}</b></span>)}
      </span>
    </Card>
    <Card section="Links" icon={<Link2 className="size-4" aria-hidden />} wide="bento-4">
      <span className="grid grid-cols-3 gap-2">{stat(links.length, 'Celkem')}{stat(content, 'V obsahu')}{stat(links.filter(r => r.detail?.cta).length, 'CTA')}</span>
      <span className="bento-split" aria-hidden>
        <span style={{ width: kinds.internal / total * 100 + '%' }} /><span style={{ width: kinds.external / total * 100 + '%' }} />
      </span>
      <span className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
        <span>{kinds.internal} interních</span><span>{kinds.external} externích</span><span>{kinds.other} ostatních</span></span>
    </Card>
    <Card section="Images" icon={<ImageIcon className="size-4" aria-hidden />} wide="bento-4">
      <span className="grid grid-cols-3 gap-2">{stat(images.unique, images.unit)}{stat(images.occurrences, 'Výskytů')}{stat(images.noAlt, 'Bez ALT')}</span>
      <span className="text-xs text-muted-foreground">V obsahu stránky · Bez ALT podle skupin</span>
      {images.thumbnails.length > 0 && <span className="bento-thumbs">
        {images.thumbnails.slice(0, 3).map(t => <img key={t.url} src={t.url} alt="" loading="lazy" referrerPolicy="no-referrer" />)}
        {(images.unique ?? 0) > 3 && <span className="bento-more">+{(images.unique ?? 0) - 3}</span>}
      </span>}
    </Card>
    <Card section="Offers" icon={<Tag className="size-4" aria-hidden />} wide="bento-4"
      aside={<span className="text-xs text-muted-foreground">{cards ? `${visibleCards.length} ${visibleCards.length === 1 ? 'karta' : visibleCards.length < 5 && visibleCards.length ? 'karty' : 'karet'} · ` : ''}{props.structuredOffers} v JSON-LD</span>}>
      {!cards ? <span className="text-sm text-muted-foreground">Tento zdroj karty nabídek nesbírá.</span>
        : !visibleCards.length ? <span className="text-sm text-muted-foreground">Bez rozpoznaných karet nabídek.</span>
        : <span className="bento-rows">{visibleCards.slice(0, 4).map((card, i) => {
          const price = card.prices.find(p => p.visible && p.current) ?? card.prices[0]
          return <span key={i} className="bento-row"><span className="truncate">{card.title || 'Karta bez názvu'}</span>
            <span className="text-right"><b className="whitespace-nowrap">{price?.current || '—'}</b>
              {price?.label && <span className="block text-xs text-muted-foreground">{price.label}</span>}</span></span>
        })}{visibleCards.length > 4 && <span className="text-xs text-muted-foreground">a {visibleCards.length - 4} další</span>}</span>}
    </Card>
    <Card section="Social" title={`Social (OG) · ${collected.openGraph.length} ${collected.openGraph.length === 1 ? 'značka' : collected.openGraph.length > 1 && collected.openGraph.length < 5 ? 'značky' : 'značek'}`}
      icon={<Share2 className="size-4" aria-hidden />} wide="bento-5">
      <span className="bento-share">
        {ogImage?.content && !ogImage.invalid ? <img src={ogImage.content} alt="" loading="lazy" referrerPolicy="no-referrer" />
          : <span className="bento-noimage">{ogImage ? 'og:image není absolutní webová adresa' : 'og:image neuveden'}</span>}
        <span className="block p-2">
          <span className="block text-xs text-muted-foreground">{host}</span>
          <span className="block font-medium">{og('og:title')?.content || 'og:title neuveden'}</span>
          <span className="line-clamp-2 block text-xs text-muted-foreground">{og('og:description')?.content || 'og:description neuveden'}</span>
        </span>
      </span>
    </Card>
    <Card section="Display" icon={<Monitor className="size-4" aria-hidden />} wide="bento-4">
      <span className="grid grid-cols-3 gap-2 text-center">
        {devices.map(([name, width, Icon]) => {
          const frame = frames.find(f => f.requested === width)
          return <span key={name} className="bento-level"><Icon className="mx-auto size-5" aria-hidden /><b>{name}</b>
            <span>{frame ? 'nasnímáno' : props.busy ? 'probíhá' : 'zatím nenasnímáno'}</span></span>
        })}
      </span>
      <span className="text-xs text-muted-foreground">Meta viewport: {collected.diagnostics?.viewport || 'neuveden'}</span>
    </Card>
    <Card section="Structured Data" title="Strukturovaná data" icon={<Code2 className="size-4" aria-hidden />} wide="bento-3"
      aside={<span className="bento-total">{collected.structured.length}</span>}>
      <span className="text-xs text-muted-foreground">{collected.structured.length} {collected.structured.length === 1 ? 'blok' : collected.structured.length > 1 && collected.structured.length < 5 ? 'bloky' : 'bloků'} JSON-LD</span>
      <span className="flex flex-wrap gap-1">{props.types.length ? props.types.map(t => <span key={t} className="bento-chip">{t}</span>)
        : <span className="text-sm text-muted-foreground">Žádné typy</span>}</span>
    </Card>
    <Card section="Assets" icon={<Package className="size-4" aria-hidden />} wide="bento-12"
      aside={props.assets && <span className="bento-total">{props.assets.images + props.assets.components} celkem</span>}>
      {props.assets ? <span className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span>Obrázky <b>{props.assets.images}</b></span><span>Komponenty a sekce <b>{props.assets.components}</b></span></span>
        : <span className="text-sm text-muted-foreground">Výskyty assetů pro tento sběr nejsou dostupné.</span>}
    </Card>
  </ul>
}
